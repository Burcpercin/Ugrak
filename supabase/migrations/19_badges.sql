-- =====================================================================
--  UĞRAK — 19_badges: rozetler (2026-12-04)
--
--  Rozetler kişinin kendi hareketlerinden hesaplanır: yorum sayısı, farklı
--  mekan sayısı, kasada kullanılan kod, yorumlarına gelen "faydalı" oyu,
--  etiketli yorum. Bu sayıları sadece kişinin kendisi görür; başkasının
--  rozetleri listelenmez. Rozet kuralları uygulamada (src/lib/badges.ts).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  18_usage_stats dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

create or replace function public.my_badge_stats()
returns table (reviews int, venues int, codes_used int, helpful_received int, tagged_reviews int)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.reviews r where r.user_id = auth.uid() and r.hidden_at is null)::int,
    (select count(distinct r.venue_id) from public.reviews r where r.user_id = auth.uid() and r.hidden_at is null)::int,
    (select count(*) from public.redemptions d where d.user_id = auth.uid() and d.used_at is not null)::int,
    (select count(*) from public.review_votes v join public.reviews r on r.id = v.review_id
      where r.user_id = auth.uid() and r.hidden_at is null)::int,
    (select count(*) from public.reviews r
      where r.user_id = auth.uid() and r.hidden_at is null and coalesce(array_length(r.tags, 1), 0) > 0)::int
  where auth.uid() is not null;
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
