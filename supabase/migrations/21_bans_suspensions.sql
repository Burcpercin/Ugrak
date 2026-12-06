-- =====================================================================
--  UĞRAK — 21_bans_suspensions: kullanıcı yasaklama / askıya alma (2026-12-04)
--
--  Ne yapar?
--   - Admin bir öğrenciye veya mekan sahibine 4 işlem uygulayabilir, her biri
--     ZORUNLU bir gerekçeyle ve kayıt altında (moderation_actions):
--       uyari   : hesap etkilenmez, kullanıcı bir sonraki girişte uyarıyı görür
--       aski    : 7 ya da 30 gün askı
--       kalici  : kalıcı yasak
--       kaldir  : askıyı / yasağı erken kaldırır
--   - Askı ve yasak "salt okunur" demektir; giriş engellenmez, kullanıcı
--     gerekçeyi ve bitiş tarihini profilinde görür.
--       Öğrenci  : yorum yazamaz/düzenleyemez, faydalı oyu veremez, şikayet
--                  edemez, kampanya kodu alamaz (is_verified → false).
--       Mekan    : kampanya açamaz/değiştiremez, cevap yazamaz, foto/saat
--                  değiştiremez (owns_venue → false). Kasada kod onayı AÇIK
--                  kalır; öğrenciler mağdur olmaz.
--   - Kalıcı yasakta ayrıca: kullanıcının yorumları gizlenir (hidden_reason =
--     'ban', yasak kalkarsa geri açılır), mekan sahibiyse cevapları kaldırılır
--     (metinler kayıtta saklanır) ve aktif kampanyaları durdurulur.
--   - Aynı e-postayla yeniden kayıt: askı/yasak süresince engellenir. E-posta
--     açık hâliyle değil, SHA-256 özetiyle saklanır (hesap silinse bile).
--   - Kimse kendine işlem yapamaz; admin başka bir admini yasaklayamaz.
--   - Bütün kontrol veritabanında; uygulama atlatılsa bile geçerli.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  20_profanity_filter dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists banned_until timestamptz;
alter table public.profiles add column if not exists ban_reason   text;

create table if not exists public.moderation_actions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  admin_id   uuid references public.profiles (id) on delete set null,
  action     text not null check (action in ('uyari', 'aski', 'kalici', 'kaldir')),
  reason     text not null check (char_length(reason) between 5 and 300),
  until      timestamptz,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists moderation_actions_user_idx on public.moderation_actions (user_id, created_at desc);
alter table public.moderation_actions enable row level security;
-- Politika yok + yetki yok: sadece aşağıdaki fonksiyonlar erişir.
revoke all on public.moderation_actions from anon, authenticated;

create table if not exists public.banned_emails (
  hash       text primary key check (hash ~ '^[0-9a-f]{64}$'),
  until      timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.banned_emails enable row level security;
revoke all on public.banned_emails from anon, authenticated;

alter table public.reviews drop constraint if exists reviews_hidden_reason_check;
alter table public.reviews add constraint reviews_hidden_reason_check
  check (hidden_reason is null or hidden_reason in ('admin', 'sikayet', 'ban'));

-- Kullanıcı ban sütunlarını değiştiremez (zaten sadece display_name, avatar
-- güncellenebilir; burada tekrar garanti altına alınır).
revoke update (banned_until, ban_reason) on public.profiles from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Yardımcılar
-- ---------------------------------------------------------------------
create or replace function public.email_hash(p_email text)
returns text
language sql
immutable
set search_path = public
as $$
  select encode(extensions.digest(lower(btrim(coalesce(p_email, ''))), 'sha256'), 'hex');
$$;

create or replace function public.is_banned(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select banned_until > now() from public.profiles where id = p_uid), false);
$$;

-- Merkezi kilit: yazma yetkisi veren iki kontrol yasaklıda false döner.
create or replace function public.is_verified(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select verified_at > now() - interval '1 year' and role = 'student'
            and (banned_until is null or banned_until <= now())
     from public.profiles where id = p_uid),
    false
  );
$$;

create or replace function public.owns_venue(p_venue uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.venues v
    join public.profiles p on p.id = v.owner_id
    where v.id = p_venue and v.owner_id = auth.uid()
      and (p.banned_until is null or p.banned_until <= now())
  );
$$;

-- Yeniden kayıt engeli (15_admin_role_team_notes'deki kontrol + yasak listesi)
create or replace function public.check_edu_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.banned_emails
             where hash = public.email_hash(new.email) and until > now()) then
    raise exception 'UGRAK_BANNED: Bu e-posta adresiyle şu an hesap açılamaz.';
  end if;
  if public.university_for_email(new.email) is null
     and not public.has_owner_invite(new.email)
     and not public.has_admin_invite(new.email) then
    raise exception 'UGRAK_DOMAIN: Bu e-posta adresi desteklenen bir İstanbul üniversitesine ait değil.';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Admin: kullanıcı listesi
--    p_query boşsa: dikkat gerektirenler önce (yasaklı, son 30 günde
--    otomatik gizlenen yorumu olan, hakkında açık şikayet olan).
--    p_review verilirse: o yorumun yazarı (Şikayetler/Yorumlar kısayolu).
-- ---------------------------------------------------------------------
drop function if exists public.admin_users(text, uuid);
create or replace function public.admin_users(p_query text default '', p_review uuid default null)
returns table (
  id uuid, display_name text, email text, role text, university text,
  created_at timestamptz, verified_at timestamptz,
  banned_until timestamptz, ban_reason text,
  review_count int, hidden_count int, auto_hidden_30d int, open_reports int,
  warning_count int, venues text[]
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_q text := left(btrim(coalesce(p_query, '')), 60);
  v_like text;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Bu işlem için yetkin yok.';
  end if;
  v_like := '%' || replace(replace(replace(lower(v_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  with base as (
    select p.* from public.profiles p
    where (p_review is not null and p.id = (select r.user_id from public.reviews r where r.id = p_review))
       or (p_review is null and (v_q = '' or lower(p.display_name) like v_like or p.email like v_like))
  ), stats as (
    select b.id,
      (select count(*) from public.reviews r where r.user_id = b.id)::int as review_count,
      (select count(*) from public.reviews r where r.user_id = b.id and r.hidden_at is not null)::int as hidden_count,
      (select count(*) from public.reviews r where r.user_id = b.id and r.hidden_reason = 'sikayet'
         and r.hidden_at > now() - interval '30 days')::int as auto_hidden_30d,
      (select count(*) from public.reports rp join public.reviews r on r.id = rp.review_id
         where r.user_id = b.id and rp.status = 'acik')::int as open_reports,
      (select count(*) from public.moderation_actions m where m.user_id = b.id and m.action = 'uyari')::int as warning_count
    from base b
  )
  select b.id, b.display_name, b.email, b.role, u.name, b.created_at, b.verified_at,
         case when b.banned_until > now() then b.banned_until end,
         case when b.banned_until > now() then b.ban_reason end,
         s.review_count, s.hidden_count, s.auto_hidden_30d, s.open_reports, s.warning_count,
         coalesce((select array_agg(v.name order by v.name) from public.venues v where v.owner_id = b.id), '{}')
  from base b
  join stats s on s.id = b.id
  left join public.universities u on u.id = b.university_id
  order by
    (b.banned_until > now()) is true desc,
    (s.auto_hidden_30d >= 3) desc,
    s.open_reports desc,
    b.created_at desc
  limit 50;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Admin: işlem uygula
-- ---------------------------------------------------------------------
create or replace function public.admin_moderate(p_user uuid, p_action text, p_reason text, p_days int default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_target public.profiles;
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]+', ' ', 'g'));
  v_until timestamptz;
  v_details jsonb := '{}'::jsonb;
  v_n int;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Bu işlem için yetkin yok.';
  end if;
  if p_user = v_admin then
    raise exception 'UGRAK_FORBIDDEN: Kendi hesabına işlem yapamazsın.';
  end if;
  select * into v_target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Kullanıcı bulunamadı.';
  end if;
  if v_target.role = 'admin' then
    raise exception 'UGRAK_FORBIDDEN: Bir admin yasaklanamaz.';
  end if;
  if p_action not in ('uyari', 'aski', 'kalici', 'kaldir') then
    raise exception 'UGRAK_INPUT: Geçersiz işlem.';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 300 then
    raise exception 'UGRAK_INPUT: Gerekçe 5-300 karakter olmalı.';
  end if;

  if p_action = 'uyari' then
    null;

  elsif p_action = 'aski' then
    if p_days is null or p_days not in (7, 30) then
      raise exception 'UGRAK_INPUT: Askı süresi 7 ya da 30 gün olmalı.';
    end if;
    if v_target.banned_until = 'infinity' then
      raise exception 'UGRAK_INPUT: Kullanıcı zaten kalıcı yasaklı. Önce yasağı kaldır.';
    end if;
    v_until := now() + make_interval(days => p_days);

  elsif p_action = 'kalici' then
    v_until := 'infinity';
    -- Yorumları gizle (yasak kalkarsa geri açılır)
    update public.reviews set hidden_at = now(), hidden_reason = 'ban'
    where user_id = p_user and hidden_at is null;
    get diagnostics v_n = row_count;
    -- Mekan sahibiyse: cevapları kaldır (metinler kayıtta), kampanyaları durdur
    v_details := jsonb_build_object('hidden_reviews', v_n);
    v_details := v_details || jsonb_build_object('removed_replies', coalesce((
      select jsonb_agg(jsonb_build_object('review_id', r.id, 'text', r.owner_reply, 'at', r.owner_reply_at))
      from public.reviews r join public.venues v on v.id = r.venue_id
      where v.owner_id = p_user and r.owner_reply is not null), '[]'::jsonb));
    update public.reviews r set owner_reply = null, owner_reply_at = null
    from public.venues v
    where v.id = r.venue_id and v.owner_id = p_user and r.owner_reply is not null;
    update public.campaigns c set is_active = false
    from public.venues v
    where v.id = c.venue_id and v.owner_id = p_user and c.is_active;
    get diagnostics v_n = row_count;
    v_details := v_details || jsonb_build_object('stopped_campaigns', v_n);

  else -- kaldir
    if v_target.banned_until is null or v_target.banned_until <= now() then
      raise exception 'UGRAK_INPUT: Bu kullanıcının aktif bir askısı ya da yasağı yok.';
    end if;
    update public.reviews set hidden_at = null, hidden_reason = null
    where user_id = p_user and hidden_reason = 'ban';
    get diagnostics v_n = row_count;
    v_details := jsonb_build_object('restored_reviews', v_n);
  end if;

  if p_action in ('aski', 'kalici') then
    update public.profiles set banned_until = v_until, ban_reason = v_reason where id = p_user;
    insert into public.banned_emails (hash, until) values (public.email_hash(v_target.email), v_until)
    on conflict (hash) do update set until = excluded.until;
  elsif p_action = 'kaldir' then
    update public.profiles set banned_until = null, ban_reason = null where id = p_user;
    delete from public.banned_emails where hash = public.email_hash(v_target.email);
  end if;

  insert into public.moderation_actions (user_id, admin_id, action, reason, until, details)
  values (p_user, v_admin, p_action, v_reason, v_until, v_details);
  return v_until;
end;
$$;

-- Admin: bir kullanıcının işlem geçmişi
create or replace function public.admin_moderation_log(p_user uuid)
returns table (id uuid, action text, reason text, until timestamptz, created_at timestamptz,
               admin_name text, seen_at timestamptz, details jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Bu işlem için yetkin yok.';
  end if;
  return query
  select m.id, m.action, m.reason, m.until, m.created_at, a.display_name, m.seen_at, m.details
  from public.moderation_actions m
  left join public.profiles a on a.id = m.admin_id
  where m.user_id = p_user
  order by m.created_at desc
  limit 50;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Kullanıcı: görülmemiş uyarılar / bildirimler
-- ---------------------------------------------------------------------
create or replace function public.my_moderation_notices()
returns table (id uuid, action text, reason text, until timestamptz, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.action, m.reason, m.until, m.created_at
  from public.moderation_actions m
  where m.user_id = auth.uid() and m.seen_at is null
  order by m.created_at desc
  limit 10;
$$;

create or replace function public.ack_moderation_notices()
returns void
language sql
security definer
set search_path = public
as $$
  update public.moderation_actions set seen_at = now()
  where user_id = auth.uid() and seen_at is null;
$$;

-- ---------------------------------------------------------------------
-- FONKSİYON YETKİLERİ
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
grant execute on function public.set_notify_campaigns(boolean)           to authenticated;
grant execute on function public.mark_notifications_read(uuid[])        to authenticated;
grant execute on function public.track_screen(text, text)              to authenticated;
grant execute on function public.admin_usage(int)                       to authenticated;
grant execute on function public.my_badge_stats()                       to authenticated;
grant execute on function public.admin_blocked_terms()                  to authenticated;
grant execute on function public.admin_set_blocked_term(text, text, boolean) to authenticated;
grant execute on function public.admin_users(text, uuid)               to authenticated;
grant execute on function public.admin_moderate(uuid, text, text, int)  to authenticated;
grant execute on function public.admin_moderation_log(uuid)             to authenticated;
grant execute on function public.my_moderation_notices()                to authenticated;
grant execute on function public.ack_moderation_notices()               to authenticated;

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
