-- =====================================================================
--  UĞRAK — 15_admin_role_team_notes: admin rolünün ayrılması ve "Uğrak ekibi" notu (2026-12-01)
--
--  1) "Doğrulanmış öğrenci" artık SADECE rolü öğrenci olan hesaptır.
--     Önceden e-postası doğrulanmış admin de öğrenci sayılıyordu; puan
--     verebiliyor, yorum yazabiliyor, kampanya kodu alabiliyordu.
--     Bundan sonra admin bunların hiçbirini yapamaz (mekan sahibi zaten yapamıyordu).
--
--  2) Admin hesabı okul adresi olmadan (ör. Gmail) açılabilir:
--     admin daveti SADECE bu SQL Editor'den verilir (tabloya uygulamadan erişim yok).
--     Davetli adres Supabase → Authentication → Add user ile eklenince admin olur.
--     Adımlar README'de ("Admin hesabı açma").
--
--  3) Admin her yoruma "Uğrak ekibi" notu yazabilir (mekanın cevabından ayrı).
--     Mekan sahibi ve öğrenci bu notu yazamaz/silemez. Yorum gizlenince not da görünmez.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 14_owner_replies dosyasından sonra. Tekrar çalıştırılabilir.
--  Sonra function_grants.sql'i de çalıştır (bu dosya da en sonda kilitliyor ama
--  alışkanlık olsun).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Doğrulanmış öğrenci = rolü öğrenci + son 1 yıl içinde doğrulanmış
-- ---------------------------------------------------------------------
create or replace function public.is_verified(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select verified_at > now() - interval '1 year' and role = 'student'
     from public.profiles where id = p_uid),
    false
  );
$$;

-- ---------------------------------------------------------------------
-- 2) Admin davetleri (sadece SQL Editor'den; uygulamadan erişim yok)
-- ---------------------------------------------------------------------
create table if not exists public.admin_invites (
  email         text primary key check (email = lower(email) and email like '%@%.%'),
  display_name  text not null check (char_length(display_name) between 1 and 24),
  expires_at    timestamptz not null default now() + interval '1 day',
  used_at       timestamptz
);
alter table public.admin_invites enable row level security;
revoke all on public.admin_invites from public, anon, authenticated;

create or replace function public.has_admin_invite(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_invites
    where email = lower(btrim(p_email)) and used_at is null and expires_at > now()
  );
$$;

-- Kayıt öncesi: okul adresi değilse sadece davetliler (mekan sahibi ya da admin)
create or replace function public.check_edu_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.university_for_email(new.email) is null
     and not public.has_owner_invite(new.email)
     and not public.has_admin_invite(new.email) then
    raise exception 'UGRAK_DOMAIN: Bu e-posta adresi desteklenen bir İstanbul üniversitesine ait değil.';
  end if;
  return new;
end;
$$;

-- Kayıt sonrası profil: mekan daveti → mekan sahibi, admin daveti → admin, değilse öğrenci
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 24);
  v_invite public.owner_invites;
  v_admin public.admin_invites;
begin
  select * into v_invite from public.owner_invites
  where email = lower(new.email) and used_at is null and expires_at > now()
  for update;
  if found then
    insert into public.profiles (id, email, display_name, university_id, role, verified_at, kvkk_accepted_at)
    values (new.id, lower(new.email), v_invite.display_name, null, 'venue_owner', null, null)
    on conflict (id) do nothing;
    update public.owner_invites set used_at = now() where email = v_invite.email;
    return new;
  end if;

  select * into v_admin from public.admin_invites
  where email = lower(new.email) and used_at is null and expires_at > now()
  for update;
  if found then
    insert into public.profiles (id, email, display_name, university_id, role, verified_at, kvkk_accepted_at)
    values (new.id, lower(new.email), v_admin.display_name, null, 'admin', null, null)
    on conflict (id) do nothing;
    update public.admin_invites set used_at = now() where email = v_admin.email;
    return new;
  end if;

  insert into public.profiles (id, email, display_name, university_id, verified_at, kvkk_accepted_at)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(v_name, ''), 'Uğrakçı'),
    public.university_for_email(new.email),
    new.email_confirmed_at,
    case when (new.raw_user_meta_data ->> 'kvkk_accepted') = 'true' then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3) "Uğrak ekibi" notu
-- ---------------------------------------------------------------------
alter table public.reviews add column if not exists team_note text;
alter table public.reviews add column if not exists team_note_at timestamptz;
alter table public.reviews drop constraint if exists reviews_team_note_len;
alter table public.reviews add constraint reviews_team_note_len
  check (team_note is null or char_length(team_note) between 2 and 300);
-- (Öğrencinin reviews için yazabildiği sütun listesi değişmedi; bu sütunlara yazamaz.)

-- p_text null ya da boş → notu sil
create or replace function public.team_note_review(p_review uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_text text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Uğrak ekibi notunu sadece admin yazabilir.';
  end if;
  if not exists (select 1 from public.reviews where id = p_review and hidden_at is null) then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  if v_text is not null and char_length(v_text) not between 2 and 300 then
    raise exception 'UGRAK_REPLY: Not 2-300 karakter olmalı.';
  end if;
  update public.reviews
  set team_note = v_text,
      team_note_at = case when v_text is null then null else now() end
  where id = p_review;
end;
$$;

-- Yorum akışı: not sona eklenir (önceki sütunların sırası değişmez)
create or replace view public.review_feed as
select
  r.id, r.venue_id,
  r.price, r.study, r.portion, r.vibe, r.comment,
  r.created_at, r.updated_at,
  coalesce(r.user_id = auth.uid(), false) as is_mine,
  p.display_name, p.avatar,
  u.short_name as university_short,
  exists (
    select 1 from public.reports x
    where x.review_id = r.id and x.reporter_id = auth.uid()
  ) as reported_by_me,
  r.tags,
  (select count(*)::int from public.review_votes rv where rv.review_id = r.id) as helpful_count,
  exists (
    select 1 from public.review_votes rv
    where rv.review_id = r.id and rv.user_id = auth.uid()
  ) as voted_by_me,
  r.owner_reply,
  r.owner_reply_at,
  r.team_note,
  r.team_note_at
from public.reviews r
join public.profiles p on p.id = r.user_id
left join public.universities u on u.id = p.university_id
where r.hidden_at is null;

-- ---------------------------------------------------------------------
-- FONKSİYON YETKİLERİ: fonksiyon yetkileri (önceki dosyalardaki gibi en sonda)
-- ---------------------------------------------------------------------
alter default privileges revoke execute on functions from public;
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.am_i_verified()                         to authenticated;
grant execute on function public.is_admin()                              to authenticated;
grant execute on function public.owns_venue(uuid)                        to authenticated;
grant execute on function public.photo_folder_venue(text)                to authenticated;
grant execute on function public.create_redemption(uuid)                 to authenticated;
grant execute on function public.refresh_verification()                  to authenticated;
grant execute on function public.redeem_code(text)                       to authenticated;
grant execute on function public.my_venues()                             to authenticated;
grant execute on function public.venue_favorite_count(uuid)              to authenticated;
grant execute on function public.admin_venues()                          to authenticated;
grant execute on function public.admin_detach_owner(uuid)                to authenticated;
grant execute on function public.admin_reviews(boolean, int)             to authenticated;
grant execute on function public.admin_set_review_hidden(uuid, boolean)  to authenticated;
grant execute on function public.report_review(uuid, text, text)         to authenticated;
grant execute on function public.report_venue(uuid, text, text)          to authenticated;
grant execute on function public.admin_reports(boolean)                  to authenticated;
grant execute on function public.admin_resolve_reports(text, uuid, text) to authenticated;
grant execute on function public.set_venue_hours(uuid, jsonb)            to authenticated;
grant execute on function public.vote_review(uuid, boolean)              to authenticated;
grant execute on function public.add_venue_photo(uuid, text)             to authenticated;
grant execute on function public.delete_venue_photo(uuid)                to authenticated;
grant execute on function public.set_venue_cover(uuid)                   to authenticated;
grant execute on function public.reply_to_review(uuid, text)             to authenticated;
grant execute on function public.team_note_review(uuid, text)            to authenticated;

revoke execute on function public.admin_prepare_owner(uuid, text, text)            from service_role;
revoke execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) from service_role;
revoke execute on function public.claim_verification_reminders(int)                from service_role;
revoke execute on function public.release_verification_reminder(uuid)              from service_role;
grant execute on function public.admin_prepare_owner(uuid, text, text)            to service_role;
grant execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.claim_verification_reminders(int)                to service_role;
grant execute on function public.release_verification_reminder(uuid)              to service_role;

-- Kontrol: misafirin çalıştırabildiği fonksiyon olmamalı (boş dönmeli)
--   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE');
