-- =====================================================================
--  UĞRAK — 04_hardening veritabanı güncellemesi: sağlamlaştırma (2026-11-26)
--   1) Kampanya kodu kriptografik olarak güvenli rastgele sayıyla üretilir
--   2) Hesap silinince kod kayıtları silinmez, kimliksiz hâle gelir
--      (mekanın "alınan / kullanılan kod" istatistikleri bozulmaz);
--      silinen hesabın kullanılmamış kodları hemen geçersiz olur
--   3) Kapalı mekanın ve süresi bitmiş kampanyalar listelerde görünmez
--   4) universities tablosundaki eski tek-kampüs alanları kaldırılır
--      (kampüsler 2026-11-04'ten beri campuses tablosunda)
--   5) Fonksiyon yetkileri: fonksiyon yetkileri
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → New query → bu dosyanın
--  tamamını yapıştır → Run. Önce 00_base_schema.sql, 01_arel_domain_fix, 02_security_guest_campuses ve
--  2026-11-05 dosyaları çalışmış olmalı. Dosya tekrar çalıştırılabilir.
--  Erişim kuralları supabase/tests/access-rules.test.mjs ile test edilir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. GÜVENLİ KOD ÜRETİMİ
--    random() tahmin edilebilir bir sayı üretecidir. gen_random_bytes()
--    (pgcrypto) işletim sisteminin güvenli kaynağını kullanır.
--    Alfabe 32 karakter; bir bayt (0–255) 32'ye tam bölündüğü için
--    "bayt % 32" her karakteri eşit olasılıkla seçer.
--    Supabase'de pgcrypto "extensions" şemasında hazır gelir.
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

create or replace function public.create_redemption(p_campaign uuid)
returns public.redemptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.redemptions;
  v_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 0/O, 1/I yok; 32 karakter
  v_try int := 0;
  i int;
begin
  if auth.uid() is null or not public.is_verified(auth.uid()) then
    raise exception 'UGRAK_VERIFY: Kampanya kodu için doğrulanmış öğrenci olmalısın.';
  end if;

  if not exists (
    select 1 from public.campaigns c
    join public.venues v on v.id = c.venue_id
    where c.id = p_campaign and c.is_active and v.is_active
      and now() between c.starts_at and c.ends_at
  ) then
    raise exception 'UGRAK_CAMPAIGN: Kampanya aktif değil.';
  end if;

  -- Süresi dolmamış, kullanılmamış kod varsa yenisini üretme
  select * into v_row from public.redemptions
  where user_id = auth.uid() and campaign_id = p_campaign
    and used_at is null and expires_at > now()
  order by created_at desc limit 1;
  if found then
    return v_row;
  end if;

  loop
    v_try := v_try + 1;
    if v_try > 20 then
      raise exception 'UGRAK_CODE_GEN: Kod üretilemedi, tekrar dene.';
    end if;
    v_bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.redemptions where code = v_code);
  end loop;

  insert into public.redemptions (campaign_id, user_id, code, expires_at)
  values (p_campaign, auth.uid(), v_code, now() + interval '10 minutes')
  returning * into v_row;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. HESAP SİLİNİNCE KOD KAYITLARI KİMLİKSİZ KALIR
--    Önce: profil silinince kodlar da siliniyordu (on delete cascade) ve
--    mekanın panelindeki sayılar geriye dönük azalıyordu.
--    Şimdi: user_id boşaltılır (on delete set null). Kayıtta yalnızca
--    kampanya, kod ve zamanlar kalır; kimseye bağlanamadığı için kişisel
--    veri değildir. RLS "user_id = auth.uid()" olduğu için kimliksiz
--    kaydı hiçbir öğrenci göremez.
-- ---------------------------------------------------------------------
alter table public.redemptions alter column user_id drop not null;
alter table public.redemptions drop constraint if exists redemptions_user_id_fkey;
alter table public.redemptions
  add constraint redemptions_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete set null;

-- Silinen hesabın kullanılmamış kodları kasada artık kabul edilmesin
create or replace function public.expire_codes_of_deleted_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.redemptions
  set expires_at = least(expires_at, now())
  where user_id = old.id and used_at is null;
  return old;
end;
$$;

drop trigger if exists profiles_expire_codes on public.profiles;
create trigger profiles_expire_codes
  before delete on public.profiles
  for each row execute function public.expire_codes_of_deleted_profile();

-- ---------------------------------------------------------------------
-- 3. KAMPANYA GÖRÜNÜRLÜĞÜ
--    Önce: admin bir mekanı kapatsa da o mekanın kampanyaları listede
--    kalıyordu; giriş yapmış kullanıcı süresi bitmiş ya da henüz başlamamış
--    kampanyaları da okuyabiliyordu. Şimdi herkes yalnızca açık bir mekanın
--    yürürlükteki kampanyasını görür; mekan sahibi ve admin hepsini görür.
-- ---------------------------------------------------------------------
drop policy if exists "campaigns_read_anon" on public.campaigns;
create policy "campaigns_read_anon" on public.campaigns
  for select to anon
  using (
    is_active and now() between starts_at and ends_at
    and exists (select 1 from public.venues v where v.id = venue_id and v.is_active)
  );

drop policy if exists "campaigns_read" on public.campaigns;
create policy "campaigns_read" on public.campaigns
  for select to authenticated
  using (
    (is_active and now() between starts_at and ends_at
     and exists (select 1 from public.venues v where v.id = venue_id and v.is_active))
    or public.owns_venue(venue_id)
    or public.is_admin()
  );

-- ---------------------------------------------------------------------
-- 4. ESKİ KAMPÜS ALANLARI
--    universities.campus_name / lat / lng, campuses tablosuyla aynı bilgiyi
--    tekrar ediyordu. Silmeden önce, hiç kampüsü olmayan bir üniversite
--    kalmışsa onun kampüsü campuses tablosuna kopyalanır (admin panelinden
--    adı değiştirilmiş kampüsler eski adla geri gelmez).
-- ---------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'universities' and column_name = 'campus_name'
  ) then
    execute $sql$
      insert into public.campuses (university_id, name, lat, lng)
      select u.id, u.campus_name, u.lat, u.lng from public.universities u
      where not exists (select 1 from public.campuses c where c.university_id = u.id)
      on conflict (university_id, name) do nothing
    $sql$;
  end if;
end;
$$;

alter table public.universities
  drop column if exists campus_name,
  drop column if exists lat,
  drop column if exists lng;

-- ---------------------------------------------------------------------
-- 5. FONKSİYON YETKİLERİ: fonksiyon yetkileri (02_security_guest_campuses ve 2'deki gibi en sonda)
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

revoke execute on function public.admin_prepare_owner(uuid, text, text)            from service_role;
revoke execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) from service_role;
grant execute on function public.admin_prepare_owner(uuid, text, text)            to service_role;
grant execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) to service_role;

-- Kontrol: misafirin çalıştırabildiği fonksiyon olmamalı (boş dönmeli)
--   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE');
