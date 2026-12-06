-- =====================================================================
--  UĞRAK — 22_avatar_v3: karakter V3 (2026-12-05)
--
--  Karakter daha ayrıntılı çizildi ve renk seçenekleri genişledi:
--   - Yeni alanlar: göz rengi (eyeColor), bere/kep rengi (hatColor), atkı rengi
--     (scarfColor), gözlük çerçevesi rengi (glassesColor), kulaklık rengi
--     (headphoneColor), allık (blush).
--   - Renkler artık hazır listedeki sıra numarası YA DA serbest "#RRGGBB" olabilir.
--   - Yeni seçenekler: saç "dalgali", "kel"; göz "uykulu"; ağız "dil"; üst "ceket".
--   - Renk listeleri büyüdü (sadece sona eklendi; eski kayıtlar aynı görünür).
--  Kural yine sadece bilinen alanları ve geçerli değerleri kabul eder; boyut sınırı
--  (1 KB, 02_security_guest_campuses) aynen geçerli. Uygulamadaki eşi: src/lib/avatar.ts (normalizeAvatar).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  21_bans_suspensions dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

alter table public.profiles drop constraint if exists profiles_avatar_valid;
alter table public.profiles add constraint profiles_avatar_valid check (
  jsonb_typeof(avatar) = 'object'
  -- bilinmeyen alan yok
  and (avatar - array[
        'skin', 'hairColor', 'shirt', 'bg', 'eyeColor', 'hatColor', 'scarfColor', 'glassesColor', 'headphoneColor', 'hairStyle', 'glassesType', 'eyes', 'mouth', 'beard', 'top', 'glasses', 'freckles', 'blush', 'headphones', 'earring', 'scarf'
      ]) = '{}'::jsonb
  -- renkler: listedeki sıra numarası (tam sayı) ya da #RRGGBB
  and (not avatar ? 'skin' or case jsonb_typeof(avatar -> 'skin')
         when 'number' then case when (avatar ->> 'skin') ~ '^[0-9]{1,2}$' then (avatar ->> 'skin')::int < 10 else false end
         when 'string' then (avatar ->> 'skin') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'hairColor' or case jsonb_typeof(avatar -> 'hairColor')
         when 'number' then case when (avatar ->> 'hairColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'hairColor')::int < 13 else false end
         when 'string' then (avatar ->> 'hairColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'shirt' or case jsonb_typeof(avatar -> 'shirt')
         when 'number' then case when (avatar ->> 'shirt') ~ '^[0-9]{1,2}$' then (avatar ->> 'shirt')::int < 18 else false end
         when 'string' then (avatar ->> 'shirt') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'bg' or case jsonb_typeof(avatar -> 'bg')
         when 'number' then case when (avatar ->> 'bg') ~ '^[0-9]{1,2}$' then (avatar ->> 'bg')::int < 12 else false end
         when 'string' then (avatar ->> 'bg') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'eyeColor' or case jsonb_typeof(avatar -> 'eyeColor')
         when 'number' then case when (avatar ->> 'eyeColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'eyeColor')::int < 8 else false end
         when 'string' then (avatar ->> 'eyeColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'hatColor' or case jsonb_typeof(avatar -> 'hatColor')
         when 'number' then case when (avatar ->> 'hatColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'hatColor')::int < 18 else false end
         when 'string' then (avatar ->> 'hatColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'scarfColor' or case jsonb_typeof(avatar -> 'scarfColor')
         when 'number' then case when (avatar ->> 'scarfColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'scarfColor')::int < 18 else false end
         when 'string' then (avatar ->> 'scarfColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'glassesColor' or case jsonb_typeof(avatar -> 'glassesColor')
         when 'number' then case when (avatar ->> 'glassesColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'glassesColor')::int < 8 else false end
         when 'string' then (avatar ->> 'glassesColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  and (not avatar ? 'headphoneColor' or case jsonb_typeof(avatar -> 'headphoneColor')
         when 'number' then case when (avatar ->> 'headphoneColor') ~ '^[0-9]{1,2}$' then (avatar ->> 'headphoneColor')::int < 18 else false end
         when 'string' then (avatar ->> 'headphoneColor') ~ '^#[0-9A-Fa-f]{6}$'
         else false end)
  -- seçenekler
  and (not avatar ? 'hairStyle' or (jsonb_typeof(avatar -> 'hairStyle') = 'string' and avatar ->> 'hairStyle' in ('kisa', 'uzun', 'bere', 'kivircik', 'atkuyrugu', 'topuz', 'yanayrik', 'kep', 'cokkisa', 'dalgali', 'kel')))
  and (not avatar ? 'glassesType' or (jsonb_typeof(avatar -> 'glassesType') = 'string' and avatar ->> 'glassesType' in ('yok', 'kare', 'yuvarlak', 'gunes')))
  and (not avatar ? 'eyes' or (jsonb_typeof(avatar -> 'eyes') = 'string' and avatar ->> 'eyes' in ('normal', 'mutlu', 'kirpma', 'uykulu')))
  and (not avatar ? 'mouth' or (jsonb_typeof(avatar -> 'mouth') = 'string' and avatar ->> 'mouth' in ('gulumseme', 'genis', 'duz', 'saskin', 'dil')))
  and (not avatar ? 'beard' or (jsonb_typeof(avatar -> 'beard') = 'string' and avatar ->> 'beard' in ('yok', 'biyik', 'sakal', 'keci')))
  and (not avatar ? 'top' or (jsonb_typeof(avatar -> 'top') = 'string' and avatar ->> 'top' in ('tisort', 'kapusonlu', 'gomlek', 'kazak', 'cizgili', 'ceket')))
  -- açık / kapalı
  and (not avatar ? 'glasses' or jsonb_typeof(avatar -> 'glasses') = 'boolean')
  and (not avatar ? 'freckles' or jsonb_typeof(avatar -> 'freckles') = 'boolean')
  and (not avatar ? 'blush' or jsonb_typeof(avatar -> 'blush') = 'boolean')
  and (not avatar ? 'headphones' or jsonb_typeof(avatar -> 'headphones') = 'boolean')
  and (not avatar ? 'earring' or jsonb_typeof(avatar -> 'earring') = 'boolean')
  and (not avatar ? 'scarf' or jsonb_typeof(avatar -> 'scarf') = 'boolean')
) not valid;

-- Kontrol (isteğe bağlı): alter table public.profiles validate constraint profiles_avatar_valid;
-- hata vermezse bütün satırlar uygundur.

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
