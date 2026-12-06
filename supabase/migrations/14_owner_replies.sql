-- =====================================================================
--  UĞRAK — 14_owner_replies: yoruma mekan sahibi cevabı (2026-11-30)
--  - Mekan sahibi kendi mekanındaki her yoruma TEK bir cevap yazabilir,
--    sonra düzenleyebilir ya da silebilir (2-300 karakter).
--  - Cevap yorumun altında "Mekanın cevabı" olarak herkese görünür.
--  - Başka mekanın yorumuna cevap yazılamaz; öğrenci cevap yazamaz.
--  - Admin uygunsuz bir cevabı silebilir. Yorum gizlenince cevabı da görünmez.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 13_venue_photos dosyasından sonra. Tekrar çalıştırılabilir.
-- =====================================================================

alter table public.reviews add column if not exists owner_reply text;
alter table public.reviews add column if not exists owner_reply_at timestamptz;
alter table public.reviews drop constraint if exists reviews_owner_reply_len;
alter table public.reviews add constraint reviews_owner_reply_len
  check (owner_reply is null or char_length(owner_reply) between 2 and 300);
-- (Bu sütunlara öğrencinin yazma yetkisi yok: reviews için verilen sütun listesi değişmedi.)

-- p_text null ya da boş → cevabı sil
create or replace function public.reply_to_review(p_review uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_venue uuid;
  v_text text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if auth.uid() is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  select r.venue_id into v_venue from public.reviews r where r.id = p_review and r.hidden_at is null;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  if public.is_admin() then
    -- Admin sadece silebilir (cevabı mekan adına yazamaz)
    if v_text is not null then
      raise exception 'UGRAK_FORBIDDEN: Admin cevap yazamaz, sadece silebilir.';
    end if;
  elsif not public.owns_venue(v_venue) then
    raise exception 'UGRAK_FORBIDDEN: Sadece bu mekanın sahibi cevap yazabilir.';
  end if;
  if v_text is not null and char_length(v_text) not between 2 and 300 then
    raise exception 'UGRAK_REPLY: Cevap 2-300 karakter olmalı.';
  end if;
  update public.reviews
  set owner_reply = v_text,
      owner_reply_at = case when v_text is null then null else now() end
  where id = p_review;
end;
$$;

-- Yorum akışı: cevap sona eklenir
create or replace view public.review_feed as
select
  r.id, r.venue_id,
  r.price, r.study, r.portion, r.vibe, r.comment,
  r.created_at, r.updated_at,
  coalesce(r.user_id = auth.uid(), false) as is_mine,
  p.display_name, p.avatar,
  u.short_name as university_short,
  exists (
    select 1 from public.reports x
    where x.review_id = r.id and x.reporter_id = auth.uid()
  ) as reported_by_me,
  r.tags,
  (select count(*)::int from public.review_votes rv where rv.review_id = r.id) as helpful_count,
  exists (
    select 1 from public.review_votes rv
    where rv.review_id = r.id and rv.user_id = auth.uid()
  ) as voted_by_me,
  r.owner_reply,
  r.owner_reply_at
from public.reviews r
join public.profiles p on p.id = r.user_id
left join public.universities u on u.id = p.university_id
where r.hidden_at is null;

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
grant execute on function public.reply_to_review(uuid, text)             to authenticated;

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
