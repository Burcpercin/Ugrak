-- =====================================================================
--  UĞRAK — 18_usage_stats: kişisel veri tutmayan kullanım istatistiği (2026-12-04)
--
--  Amaç: hangi ekranın ne kadar kullanıldığını görmek (rapor ve iyileştirme için).
--   - Sadece giriş yapmış kullanıcılar sayılır; misafir sayılmaz.
--   - Bir kişi bir ekranı gün içinde kaç kez açarsa açsın 1 sayılır.
--   - Tutulan: gün + ekran adı + platform (web/android/ios) + kişi SAYISI.
--     Kimin hangi ekranı açtığı tutulmaz. Çift saymayı önlemek için gereken
--     geçici kayıt (usage_seen) en geç ertesi gün silinir.
--   - Ekran adı sabit bir listeden olmalı (rastgele veri yazılamaz).
--   - Sonuçları sadece admin görür.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  17_weekly_top_venues dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

create table if not exists public.usage_daily (
  day       date not null,
  screen    text not null,
  platform  text not null check (platform in ('web', 'android', 'ios')),
  users     int  not null default 0,
  primary key (day, screen, platform)
);
create table if not exists public.usage_seen (
  day      date not null,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  screen   text not null,
  primary key (day, user_id, screen)
);
alter table public.usage_daily enable row level security;
alter table public.usage_seen enable row level security;
revoke all on public.usage_daily from public, anon, authenticated;
revoke all on public.usage_seen from public, anon, authenticated;

create or replace function public.track_screen(p_screen text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Europe/Istanbul')::date;
  n int;
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if p_screen is null or p_screen not in (
       'kesfet', 'kampanyalar', 'profil', 'mekan', 'harita', 'bildirimler', 'avatar',
       'panel', 'admin', 'dogrulama', 'kvkk') then
    raise exception 'UGRAK_INPUT: Bilinmeyen ekran.';
  end if;
  if p_platform is null or p_platform not in ('web', 'android', 'ios') then
    raise exception 'UGRAK_INPUT: Bilinmeyen platform.';
  end if;

  delete from public.usage_seen where day < v_day;   -- dünden kalan geçici kayıtlar
  insert into public.usage_seen (day, user_id, screen) values (v_day, auth.uid(), p_screen)
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.usage_daily (day, screen, platform, users) values (v_day, p_screen, p_platform, 1)
    on conflict (day, screen, platform) do update set users = public.usage_daily.users + 1;
  end if;
end;
$$;

create or replace function public.admin_usage(p_days int)
returns table (day date, screen text, platform text, users int)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin görebilir.';
  end if;
  return query
    select u.day, u.screen, u.platform, u.users
    from public.usage_daily u
    where u.day > (now() at time zone 'Europe/Istanbul')::date - least(greatest(coalesce(p_days, 7), 1), 90)
    order by u.day desc, u.users desc;
end;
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
