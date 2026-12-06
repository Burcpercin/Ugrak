-- =====================================================================
--  UĞRAK — 09_campus_location_fix: kampüs konumlarının düzeltilmesi (2026-11-29)
--  Kaynaklarla (Wikipedia, üniversitelerin kendi sayfaları) karşılaştırıldı:
--   - Arel Tepekent yaklaşık 8 km kaymıştı (gölün doğusunu gösteriyordu).
--   - Marmara Göztepe, Galatasaray Ortaköy, Özyeğin Çekmeköy 200-300 m kaymıştı.
--  Admin bir kampüsün konumunu panelden değiştirdiyse ona DOKUNULMAZ:
--  sadece hâlâ eski (yanlış) değerde duranlar güncellenir.
--  Tepekent'teki iki örnek mekan da gerçek kampüsün yanına taşınır (yine
--  sadece hâlâ eski örnek konumdalarsa).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. Tekrar çalıştırılabilir. Fonksiyon eklemez/değiştirmez.
-- =====================================================================

update public.campuses c
set lat = x.new_lat, lng = x.new_lng
from (values
  (1,  'Tepekent Yerleşkesi', 41.0627, 28.5937, 41.0547, 28.5003),
  (5,  'Göztepe Kampüsü',     40.9874, 29.0570, 40.9868, 29.0540),
  (10, 'Ortaköy Kampüsü',     41.0466, 29.0226, 41.0458, 29.0205),
  (11, 'Çekmeköy Kampüsü',    41.0306, 29.2589, 41.0327, 29.2583)
) as x(uid, name, old_lat, old_lng, new_lat, new_lng)
where c.university_id = x.uid
  and c.name = x.name
  and abs(c.lat - x.old_lat) < 0.00001
  and abs(c.lng - x.old_lng) < 0.00001;

update public.venues v
set lat = x.new_lat, lng = x.new_lng
from (values
  ('00000000-0000-4000-8000-000000000101'::uuid, 41.0641, 28.5952, 41.0561, 28.5016),
  ('00000000-0000-4000-8000-000000000102'::uuid, 41.0612, 28.5911, 41.0533, 28.4975)
) as x(id, old_lat, old_lng, new_lat, new_lng)
where v.id = x.id
  and abs(v.lat - x.old_lat) < 0.00001
  and abs(v.lng - x.old_lng) < 0.00001;

-- Kontrol (Tepekent 41.0547, 28.5003 görünmeli):
--   select u.short_name, c.name, c.lat, c.lng from campuses c join universities u on u.id = c.university_id order by u.id, c.name;
