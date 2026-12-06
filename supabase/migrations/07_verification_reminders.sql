-- =====================================================================
--  UĞRAK — 07_verification_reminders: doğrulama hatırlatması (2026-11-28)
--  Öğrenci doğrulaması 1 yıl geçerli. Bitmesine 14 gün kala öğrencinin okul
--  adresine bir kez hatırlatma maili gider (dogrulama-hatirlatma fonksiyonu).
--  - Her doğrulama dönemi için en fazla 1 mail: öğrenci yeniden doğrulayınca
--    bir sonraki dönem için tekrar hak doğar.
--  - Listeyi sadece sunucu (service_role) alabilir; öğrenci, mekan ve misafir
--    bu fonksiyonları çalıştıramaz (başkalarının e-postası dışarı çıkmasın).
--  - Mekan hesapları ve adminler hatırlatma almaz.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → New query → bu dosyanın
--  tamamını yapıştır → Run. 06_reports dosyasından sonra çalıştır.
--  Zamanlayıcı ayrı dosyada: 08_reminder_schedule.sql (README'deki
--  sırayla, fonksiyon kurulduktan sonra).
-- =====================================================================

alter table public.profiles add column if not exists verify_reminder_sent_at timestamptz;

-- Hatırlatma zamanı gelen öğrencileri "alır": aynı anda iki çalıştırma olsa
-- bile bir öğrenci iki kez alınmaz (skip locked) ve alınan işaretlenir.
create or replace function public.claim_verification_reminders(p_limit int default 50)
returns table (id uuid, email text, display_name text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with due as (
    select p.id
    from public.profiles p
    where p.role = 'student'
      and p.verified_at is not null
      and p.verified_at + interval '1 year' > now()
      and p.verified_at + interval '1 year' <= now() + interval '14 days'
      and (p.verify_reminder_sent_at is null or p.verify_reminder_sent_at < p.verified_at)
    order by p.verified_at
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    for update skip locked
  )
  update public.profiles p
  set verify_reminder_sent_at = now()
  from due
  where p.id = due.id
  returning p.id, p.email, p.display_name, p.verified_at + interval '1 year';
end;
$$;

-- Mail gönderilemezse işaret geri alınır; ertesi gün tekrar denenir.
create or replace function public.release_verification_reminder(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set verify_reminder_sent_at = null where id = p_id;
$$;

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
