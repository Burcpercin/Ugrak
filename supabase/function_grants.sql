-- =====================================================================
--  UĞRAK — Fonksiyon yetkileri (function grants)
--
--  PostgreSQL'de yeni bir fonksiyon varsayılan olarak HERKESE açıktır. Bu dosya
--  önce bütün fonksiyonların çalıştırma yetkisini kapatır, sonra sadece
--  uygulamanın gerçekten çağırdıklarını giriş yapmış kullanıcılara açar.
--  Her migration dosyasının sonunda da aynı liste vardır ("FONKSİYON
--  YETKİLERİ" bölümü); bu dosya o listenin tek başına çalıştırılabilen hâlidir.
--  (Eskiden adı "son-kilit.sql" idi.)
--
--  Ne zaman çalıştırılır?
--   - Eski bir SQL dosyasını (ör. 13_venue_photos) SONRADAN tekrar çalıştırdıysan.
--     Her dosya en sonda yetkileri kendi bildiği listeyle sıfırlar; eski bir
--     dosya, kendinden sonra eklenen fonksiyonların (ör. reply_to_review)
--     yetkisini kaldırır ve uygulamada "Bu işlem için yetkin yok" hatası çıkar.
--   - Emin olmadığın her durumda: zararı yok, tekrar çalıştırılabilir.
--
--  Ne yapar? Sadece yetki verir/kaldırır. Tablo, veri ya da fonksiyon
--  değiştirmez. Misafir (anon) hiçbir fonksiyonu çalıştıramaz; giriş yapmış
--  kullanıcılar sadece aşağıdaki listedekileri çalıştırabilir.
--
--  Yeni bir SQL dosyası yeni bir fonksiyon eklerse bu liste de güncellenir.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. Her zaman EN SON çalıştırılır.
-- =====================================================================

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
grant execute on function public.set_review_vote(uuid, int)              to authenticated;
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
grant execute on function public.admin_universities()                   to authenticated;
grant execute on function public.admin_save_university(int, text, text, text[], boolean) to authenticated;
grant execute on function public.admin_stats(int)                       to authenticated;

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
