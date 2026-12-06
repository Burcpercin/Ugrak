-- =====================================================================
--  UĞRAK — 16_campaign_notifications: kampanya bildirimleri (uygulama içi) (2026-12-04)
--
--  Ne yapar?
--   - Öğrenci Profil'den "Kampanya bildirimleri"ni açar (varsayılan KAPALI, KVKK).
--   - Bir mekan yeni kampanya açınca (ya da durdurduğu kampanyayı yeniden
--     başlatınca) o mekanı FAVORİLEYEN ve bildirimi AÇIK öğrencilere bir
--     bildirim kaydı düşer. Uygulamada üst menüdeki zilde görünür.
--   - Spam olmasın: bir öğrenciye 24 saatte en fazla 5 bildirim; aynı
--     kampanya için tek bildirim.
--   - Bildirimi sadece sunucu (tetikleyici) oluşturur. Kullanıcı sadece
--     kendi bildirimlerini görür ve "okundu" yapabilir; yazamaz, başkasınınkini göremez.
--   - Hesap silinince bildirimleri de silinir; 90 günden eski bildirimler temizlenir.
--   (Telefona anlık bildirim (push) sonraki adımda: APK testi + Firebase ayarı gerekir.)
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  15_admin_role_team_notes dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tercih: varsayılan kapalı. Sadece set_notify_campaigns ile değişir.
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists notify_campaigns boolean not null default false;

create or replace function public.set_notify_campaigns(p_on boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'student') then
    raise exception 'UGRAK_FORBIDDEN: Kampanya bildirimleri öğrencilere özel.';
  end if;
  update public.profiles set notify_campaigns = coalesce(p_on, false) where id = auth.uid();
  return coalesce(p_on, false);
end;
$$;

-- ---------------------------------------------------------------------
-- 2) Bildirimler
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null default 'campaign' check (kind in ('campaign')),
  venue_id     uuid references public.venues (id) on delete cascade,
  campaign_id  uuid references public.campaigns (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  body         text check (body is null or char_length(body) <= 240),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  unique (user_id, campaign_id)
);
create index if not exists notifications_user_created on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;   -- yazma yok: sadece tetikleyici ve fonksiyonlar

drop policy if exists "notifications_own_read" on public.notifications;
create policy "notifications_own_read" on public.notifications
  for select to authenticated using (user_id = auth.uid());

-- Okundu yap: p_ids null → hepsi. Kendi bildirimleri dışında hiçbir şeye dokunmaz.
create or replace function public.mark_notifications_read(p_ids uuid[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null
    and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  -- Eski kayıtları temizle (sadece kendi)
  delete from public.notifications where user_id = auth.uid() and created_at < now() - interval '90 days';
  return n;
end;
$$;

-- Tetikleyici: yeni (ya da yeniden başlatılan) kampanya → favorileyen öğrencilere bildirim
create or replace function public.notify_campaign_favoriters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if not new.is_active or new.ends_at <= now() then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_active then
    return new;  -- sadece kapalıdan açığa geçişte (yeniden başlatma)
  end if;
  select name into v_name from public.venues where id = new.venue_id and is_active;
  if v_name is null then
    return new;  -- kapalı mekanın kampanyası duyurulmaz
  end if;

  insert into public.notifications (user_id, kind, venue_id, campaign_id, title, body)
  select f.user_id, 'campaign', new.venue_id, new.id,
         left(v_name || ': ' || new.discount_text, 120),
         left(new.title, 240)
  from public.favorites f
  join public.profiles p on p.id = f.user_id
  where f.venue_id = new.venue_id
    and p.role = 'student'
    and p.notify_campaigns
    and (select count(*) from public.notifications n
         where n.user_id = f.user_id and n.created_at > now() - interval '24 hours') < 5
  on conflict (user_id, campaign_id) do nothing;
  return new;
end;
$$;

drop trigger if exists campaigns_notify on public.campaigns;
create trigger campaigns_notify
  after insert or update of is_active on public.campaigns
  for each row execute function public.notify_campaign_favoriters();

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
