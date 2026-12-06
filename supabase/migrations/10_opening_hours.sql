-- =====================================================================
--  UĞRAK — 10_opening_hours: mekan çalışma saatleri (2026-11-30)
--  - venues.hours: { "pzt": ["09:00","23:00"], "sal": ["18:00","02:00"], "paz": null, ... }
--    Gün yok/null = kapalı. Kapanış açılıştan küçükse gece yarısını geçer.
--    "00:00"-"24:00" = 24 saat açık. Sütun null = saat bilgisi yok.
--  - Saatleri mekan sahibi (SADECE kendi mekanı) ve admin değiştirebilir;
--    sahip mekanın başka bilgisine dokunamaz (ayrı fonksiyon).
--  - Biçim veritabanında da doğrulanır (bozuk veri yazılamaz).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 09_campus_location_fix dosyasından sonra. Tekrar çalıştırılabilir.
-- =====================================================================

alter table public.venues add column if not exists hours jsonb;

alter table public.venues drop constraint if exists venues_hours_valid;
alter table public.venues add constraint venues_hours_valid check (
  hours is null
  or (
    jsonb_typeof(hours) = 'object'
    and (hours - array['pzt', 'sal', 'car', 'per', 'cum', 'cmt', 'paz']) = '{}'::jsonb
    and pg_column_size(hours) <= 1000
    -- her gün: null ya da ["SS:DD","SS:DD"] (açılış 00:00-23:59, kapanış 00:00-24:00, ikisi farklı)
    and not jsonb_path_exists(hours, 'strict $.* ? (@.type() != "null" && !(
          @.type() == "array" && @.size() == 2
          && @[0].type() == "string" && @[1].type() == "string"
          && @[0] like_regex "^([01][0-9]|2[0-3]):[0-5][0-9]$"
          && @[1] like_regex "^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$"
          && @[0] != @[1]))')
  )
);

-- Okuma: herkes (misafir dahil) görebilir. Yazma: admin (mevcut admin kuralıyla).
grant select (hours) on public.venues to anon, authenticated;
grant update (hours) on public.venues to authenticated;

-- Mekan sahibi / admin: sadece saatleri değiştirir
create or replace function public.set_venue_hours(p_venue uuid, p_hours jsonb)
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
    raise exception 'UGRAK_FORBIDDEN: Sadece bu mekanın sahibi saatleri değiştirebilir.';
  end if;
  update public.venues set hours = p_hours where id = p_venue;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Mekan bulunamadı.';
  end if;
exception
  when check_violation then
    raise exception 'UGRAK_HOURS: Saatler geçersiz. Her gün için SS:DD biçiminde açılış ve kapanış gir.';
end;
$$;

-- Panel listeleri saatleri de döndürsün (dönüş tipi değiştiği için yeniden oluşturulur)
drop function if exists public.my_venues();
create function public.my_venues()
returns table (
  id uuid, name text, category text, description text, district text, address text,
  lat double precision, lng double precision, price_level smallint, is_active boolean, hours jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select v.id, v.name, v.category, v.description, v.district, v.address, v.lat, v.lng, v.price_level, v.is_active, v.hours
  from public.venues v
  where v.owner_id = auth.uid()
  order by v.name;
$$;

drop function if exists public.admin_venues();
create function public.admin_venues()
returns table (
  id uuid, name text, category text, description text, district text, address text,
  lat double precision, lng double precision, price_level smallint, is_active boolean,
  owner_email text, owner_name text, owner_joined boolean, live_campaigns int, review_count int, hours jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin.';
  end if;
  return query
  select v.id, v.name, v.category, v.description, v.district, v.address, v.lat, v.lng, v.price_level, v.is_active,
         p.email, p.display_name, (u.last_sign_in_at is not null),
         (select count(*)::int from public.campaigns c where c.venue_id = v.id and c.is_active and c.ends_at > now()),
         (select count(*)::int from public.reviews r where r.venue_id = v.id and r.hidden_at is null),
         v.hours
  from public.venues v
  left join public.profiles p on p.id = v.owner_id
  left join auth.users u on u.id = v.owner_id
  order by v.is_active desc, v.name;
end;
$$;

-- Örnek mekanlara temsili saatler (sadece saat girilmemişse)
update public.venues v set hours = x.h::jsonb
from (values
  ('00000000-0000-4000-8000-000000000101'::uuid, '{"pzt":["07:30","23:00"],"sal":["07:30","23:00"],"car":["07:30","23:00"],"per":["07:30","23:00"],"cum":["07:30","23:00"],"cmt":["09:00","23:00"],"paz":["09:00","22:00"]}'),
  ('00000000-0000-4000-8000-000000000102'::uuid, '{"pzt":["10:00","02:00"],"sal":["10:00","02:00"],"car":["10:00","02:00"],"per":["10:00","02:00"],"cum":["10:00","03:00"],"cmt":["11:00","03:00"],"paz":["11:00","00:00"]}'),
  ('00000000-0000-4000-8000-000000000103'::uuid, '{"pzt":null,"sal":["09:00","21:00"],"car":["09:00","21:00"],"per":["09:00","21:00"],"cum":["09:00","22:00"],"cmt":["08:00","23:00"],"paz":["08:00","23:00"]}'),
  ('00000000-0000-4000-8000-000000000104'::uuid, '{"pzt":["11:00","20:00"],"sal":["11:00","20:00"],"car":["11:00","20:00"],"per":["11:00","20:00"],"cum":["11:00","20:00"],"cmt":["11:00","17:00"],"paz":null}'),
  ('00000000-0000-4000-8000-000000000201'::uuid, '{"pzt":["08:00","00:00"],"sal":["08:00","00:00"],"car":["08:00","00:00"],"per":["08:00","00:00"],"cum":["08:00","00:00"],"cmt":["10:00","00:00"],"paz":["10:00","22:00"]}'),
  ('00000000-0000-4000-8000-000000000202'::uuid, '{"pzt":["11:00","01:00"],"sal":["11:00","01:00"],"car":["11:00","01:00"],"per":["11:00","01:00"],"cum":["11:00","01:00"],"cmt":["12:00","02:00"],"paz":["12:00","01:00"]}'),
  ('00000000-0000-4000-8000-000000000301'::uuid, '{"pzt":["06:30","20:00"],"sal":["06:30","20:00"],"car":["06:30","20:00"],"per":["06:30","20:00"],"cum":["06:30","20:00"],"cmt":["07:00","20:00"],"paz":["07:00","18:00"]}'),
  ('00000000-0000-4000-8000-000000000302'::uuid, '{"pzt":["10:00","23:30"],"sal":["10:00","23:30"],"car":["10:00","23:30"],"per":["10:00","23:30"],"cum":["10:00","23:30"],"cmt":["10:00","00:30"],"paz":["10:00","23:30"]}'),
  ('00000000-0000-4000-8000-000000000401'::uuid, '{"pzt":["11:00","22:00"],"sal":["11:00","22:00"],"car":["11:00","22:00"],"per":["11:00","22:00"],"cum":["11:00","22:00"],"cmt":["11:00","22:00"],"paz":null}'),
  ('00000000-0000-4000-8000-000000000402'::uuid, '{"pzt":["00:00","24:00"],"sal":["00:00","24:00"],"car":["00:00","24:00"],"per":["00:00","24:00"],"cum":["00:00","24:00"],"cmt":["00:00","24:00"],"paz":["00:00","24:00"]}'),
  ('00000000-0000-4000-8000-000000000601'::uuid, '{"pzt":["06:00","15:00"],"sal":["06:00","15:00"],"car":["06:00","15:00"],"per":["06:00","15:00"],"cum":["06:00","15:00"],"cmt":["07:00","15:00"],"paz":null}'),
  ('00000000-0000-4000-8000-000000000701'::uuid, '{"pzt":["11:00","03:00"],"sal":["11:00","03:00"],"car":["11:00","03:00"],"per":["11:00","03:00"],"cum":["11:00","03:00"],"cmt":["11:00","04:00"],"paz":["11:00","03:00"]}')
) as x(id, h)
where v.id = x.id and v.hours is null;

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
