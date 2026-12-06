-- =====================================================================
--  UĞRAK — 13_venue_photos: mekan fotoğrafları (2026-11-30)
--  - Fotoğraflar Supabase Storage'da "venue-photos" klasöründe durur
--    (herkes görebilir; ör. .../venue-photos/<mekan-id>/<foto-id>.jpg).
--  - Yükleme ve silme SADECE o mekanın sahibine ve admine açık.
--  - Mekan başına en fazla 6 fotoğraf; dosya en fazla 2 MB; sadece
--    JPEG / PNG / WEBP. Uygulama fotoğrafı yüklemeden önce küçültür ve
--    yeniden kaydeder (konum gibi EXIF bilgileri silinir).
--  - Hangi fotoğrafın hangi mekana ait olduğu ve sırası venue_photos
--    tablosunda tutulur; ilk sıradaki fotoğraf kapak olur.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 12_helpful_votes dosyasından sonra. Tekrar çalıştırılabilir.
--  Ayrıca Storage menüsünde bir şey yapmana gerek yok: klasörü bu dosya açar.
-- =====================================================================

-- 1. Depolama klasörü (bucket)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venue-photos', 'venue-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Klasör adı bir mekan kimliği mi? (geçersiz metinde hata yerine false)
create or replace function public.photo_folder_venue(p_name text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := split_part(p_name, '/', 1);
begin
  if v !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  return v::uuid;
end;
$$;

-- 2. Depolama kuralları: yükle / sil sadece sahibi ya da admin. Dosya adı:
--    <mekan-id>/<rastgele-id>.jpg|png|webp (alt klasör yok)
drop policy if exists "venue_photos_upload" on storage.objects;
create policy "venue_photos_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'venue-photos'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    and (public.owns_venue(public.photo_folder_venue(name)) or public.is_admin())
  );

-- Yükleme sırasında Storage eklenen kaydı geri okur; sahibi/admin kendi klasörünü görebilsin.
-- (Herkesin fotoğrafı görmesi bu kurala bağlı değil: klasör herkese açık bağlantıyla okunur.)
drop policy if exists "venue_photos_owner_read" on storage.objects;
create policy "venue_photos_owner_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'venue-photos'
    and (public.owns_venue(public.photo_folder_venue(name)) or public.is_admin())
  );

drop policy if exists "venue_photos_delete" on storage.objects;
create policy "venue_photos_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'venue-photos'
    and (public.owns_venue(public.photo_folder_venue(name)) or public.is_admin())
  );

-- 3. Fotoğraf listesi
create table if not exists public.venue_photos (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues (id) on delete cascade,
  path       text not null unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  position   int not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index if not exists venue_photos_venue_idx on public.venue_photos (venue_id, position);

alter table public.venue_photos enable row level security;
revoke all on public.venue_photos from public, anon, authenticated;
grant select (id, venue_id, path, position) on public.venue_photos to anon, authenticated;

-- Açık mekanların fotoğraflarını herkes görür; kapalı mekanınkini sahibi ve admin.
-- (Misafir kuralı ayrı: misafire hiçbir fonksiyon yetkisi verilmez.)
drop policy if exists "venue_photos_read" on public.venue_photos;
drop policy if exists "venue_photos_read_anon" on public.venue_photos;
create policy "venue_photos_read_anon" on public.venue_photos
  for select to anon
  using (exists (select 1 from public.venues v where v.id = venue_id and v.is_active));
drop policy if exists "venue_photos_read_auth" on public.venue_photos;
create policy "venue_photos_read_auth" on public.venue_photos
  for select to authenticated
  using (
    exists (select 1 from public.venues v where v.id = venue_id and v.is_active)
    or public.owns_venue(venue_id)
    or public.is_admin()
  );

-- 4. Fotoğraf ekle / sil / kapak yap (sadece sahibi ya da admin)
create or replace function public.photo_guard(p_venue uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if not (public.owns_venue(p_venue) or public.is_admin()) then
    raise exception 'UGRAK_FORBIDDEN: Sadece bu mekanın sahibi fotoğraf ekleyip silebilir.';
  end if;
end;
$$;

create or replace function public.add_venue_photo(p_venue uuid, p_path text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform public.photo_guard(p_venue);
  if p_path is null or split_part(p_path, '/', 1) <> p_venue::text then
    raise exception 'UGRAK_PHOTO: Fotoğraf bu mekanın klasöründe değil.';
  end if;
  -- Dosya gerçekten yüklenmiş olmalı (başkasının dosyasını ya da olmayan dosyayı bağlayamaz)
  if not exists (select 1 from storage.objects o where o.bucket_id = 'venue-photos' and o.name = p_path) then
    raise exception 'UGRAK_PHOTO: Fotoğraf yüklenemedi, tekrar dene.';
  end if;
  perform 1 from public.venues where id = p_venue for update;
  if (select count(*) from public.venue_photos where venue_id = p_venue) >= 6 then
    raise exception 'UGRAK_PHOTO: Bir mekana en fazla 6 fotoğraf eklenebilir.';
  end if;
  insert into public.venue_photos (venue_id, path, position, created_by)
  values (p_venue, p_path,
          coalesce((select max(position) + 1 from public.venue_photos where venue_id = p_venue), 0),
          auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Satırı siler ve dosya yolunu döndürür; dosyayı uygulama Storage'dan siler
-- (Storage kuralı da sadece sahibine/admine izin verir).
create or replace function public.delete_venue_photo(p_photo uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_photo public.venue_photos;
begin
  select * into v_photo from public.venue_photos where id = p_photo;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Fotoğraf bulunamadı.';
  end if;
  perform public.photo_guard(v_photo.venue_id);
  delete from public.venue_photos where id = p_photo;
  return v_photo.path;
end;
$$;

create or replace function public.set_venue_cover(p_photo uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_photo public.venue_photos;
begin
  select * into v_photo from public.venue_photos where id = p_photo;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Fotoğraf bulunamadı.';
  end if;
  perform public.photo_guard(v_photo.venue_id);
  update public.venue_photos
  set position = (select min(position) - 1 from public.venue_photos where venue_id = v_photo.venue_id)
  where id = p_photo;
end;
$$;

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
