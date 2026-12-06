-- =====================================================================
--  UĞRAK — 12_helpful_votes: yorumlara "faydalı" oyu (2026-11-30)
--  - Doğrulanmış öğrenci başkasının yorumunu "faydalı" bulabilir; tekrar
--    basınca geri alır. Bir öğrenci bir yoruma tek oy verir.
--  - Yorumlar mekan sayfasında en faydalıdan başlayarak sıralanır.
--  - Kimin oy verdiği hiçbir yerde görünmez; herkes sadece toplamı ve
--    kendi oyunu görür. Hesap silinince oyları da silinir.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 11_review_tags dosyasından sonra. Tekrar çalıştırılabilir.
-- =====================================================================

create table if not exists public.review_votes (
  review_id  uuid not null references public.reviews (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
alter table public.review_votes enable row level security;
revoke all on public.review_votes from public, anon, authenticated;

-- Oy ver (p_on = true) ya da geri al (false). Sonuçta yorumun yeni toplamı döner.
create or replace function public.vote_review(p_review uuid, p_on boolean)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_author uuid;
begin
  if v_uid is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if not public.is_verified(v_uid) then
    raise exception 'UGRAK_VERIFY: Oy vermek için öğrenci doğrulaman güncel olmalı.';
  end if;
  select r.user_id into v_author
  from public.reviews r
  join public.venues v on v.id = r.venue_id and v.is_active
  where r.id = p_review and r.hidden_at is null;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  if v_author = v_uid then
    raise exception 'UGRAK_VOTE: Kendi yorumuna oy veremezsin.';
  end if;

  if coalesce(p_on, false) then
    insert into public.review_votes (review_id, user_id) values (p_review, v_uid) on conflict do nothing;
  else
    delete from public.review_votes where review_id = p_review and user_id = v_uid;
  end if;
  return (select count(*)::int from public.review_votes where review_id = p_review);
end;
$$;

-- Yorum akışı: oy sayısı ve "ben oy verdim mi" sona eklenir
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
  ) as voted_by_me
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
