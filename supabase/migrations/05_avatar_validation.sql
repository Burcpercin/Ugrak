-- =====================================================================
--  UĞRAK — 05_avatar_validation: karakter (avatar) verisinin doğrulanması (2026-11-26)
--  Karakter ekranı genişledi (saç, yüz, kıyafet, aksesuar, arka plan).
--  Uygulama karakteri kaydetmeden önce düzeltir; bu kural, API'yi doğrudan
--  çağıran birinin profiline rastgele veri yazmasını da engeller:
--  yalnızca bilinen alanlar ve geçerli değerler kabul edilir.
--  Eski (V1) karakterler bu kurala zaten uyar; yine de mevcut satırlar
--  kontrol edilmeden ("not valid") eklenir, yeni yazılanlar kontrol edilir.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → New query → bu dosyanın
--  tamamını yapıştır → Run. 04_hardening dosyasından sonra çalıştır.
--  Dosya tekrar çalıştırılabilir. Fonksiyon kullanılmadığı için yetki
--  kilidine dokunmaz.
-- =====================================================================

alter table public.profiles drop constraint if exists profiles_avatar_valid;
alter table public.profiles add constraint profiles_avatar_valid check (
  jsonb_typeof(avatar) = 'object'
  -- bilinmeyen alan yok
  and (avatar - array[
        'skin', 'hairStyle', 'hairColor', 'shirt', 'glasses', 'glassesType', 'eyes', 'mouth',
        'freckles', 'beard', 'top', 'headphones', 'earring', 'scarf', 'bg'
      ]) = '{}'::jsonb
  -- renkler: listedeki sıra numarası (tam sayı)
  and (not avatar ? 'skin'      or (jsonb_typeof(avatar -> 'skin') = 'number'      and (avatar ->> 'skin')::numeric      in (0, 1, 2, 3, 4, 5)))
  and (not avatar ? 'hairColor' or (jsonb_typeof(avatar -> 'hairColor') = 'number' and (avatar ->> 'hairColor')::numeric in (0, 1, 2, 3, 4, 5, 6, 7)))
  and (not avatar ? 'shirt'     or (jsonb_typeof(avatar -> 'shirt') = 'number'     and (avatar ->> 'shirt')::numeric     in (0, 1, 2, 3, 4, 5, 6, 7, 8, 9)))
  and (not avatar ? 'bg'        or (jsonb_typeof(avatar -> 'bg') = 'number'        and (avatar ->> 'bg')::numeric        in (0, 1, 2, 3, 4, 5, 6, 7)))
  -- seçenekler
  and (not avatar ? 'hairStyle'   or (jsonb_typeof(avatar -> 'hairStyle') = 'string'
       and avatar ->> 'hairStyle' in ('kisa', 'uzun', 'bere', 'kivircik', 'atkuyrugu', 'topuz', 'yanayrik', 'kep', 'cokkisa')))
  and (not avatar ? 'glassesType' or (jsonb_typeof(avatar -> 'glassesType') = 'string'
       and avatar ->> 'glassesType' in ('yok', 'kare', 'yuvarlak', 'gunes')))
  and (not avatar ? 'eyes'  or (jsonb_typeof(avatar -> 'eyes') = 'string'  and avatar ->> 'eyes'  in ('normal', 'mutlu', 'kirpma')))
  and (not avatar ? 'mouth' or (jsonb_typeof(avatar -> 'mouth') = 'string' and avatar ->> 'mouth' in ('gulumseme', 'genis', 'duz', 'saskin')))
  and (not avatar ? 'beard' or (jsonb_typeof(avatar -> 'beard') = 'string' and avatar ->> 'beard' in ('yok', 'biyik', 'sakal', 'keci')))
  and (not avatar ? 'top'   or (jsonb_typeof(avatar -> 'top') = 'string'   and avatar ->> 'top'   in ('tisort', 'kapusonlu', 'gomlek', 'kazak', 'cizgili')))
  -- açık / kapalı
  and (not avatar ? 'glasses'    or jsonb_typeof(avatar -> 'glasses') = 'boolean')
  and (not avatar ? 'freckles'   or jsonb_typeof(avatar -> 'freckles') = 'boolean')
  and (not avatar ? 'headphones' or jsonb_typeof(avatar -> 'headphones') = 'boolean')
  and (not avatar ? 'earring'    or jsonb_typeof(avatar -> 'earring') = 'boolean')
  and (not avatar ? 'scarf'      or jsonb_typeof(avatar -> 'scarf') = 'boolean')
) not valid;

-- Kontrol: kurala uymayan eski satır var mı? (boş dönmeli)
--   select id, avatar from public.profiles where not (
--     jsonb_typeof(avatar) = 'object'  -- ... kuralın tamamı için:
--   );
--   Daha kolayı: alter table public.profiles validate constraint profiles_avatar_valid;
--   hata vermezse bütün satırlar uygun demektir.
