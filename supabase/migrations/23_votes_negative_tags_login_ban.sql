-- =====================================================================
--  UĞRAK — 23_votes_negative_tags_login_ban: "faydalı değil" oyu, olumsuz etiketler, kalıcı yasakta
--  giriş engeli (2026-12-06)
--
--  1) Yorum oyları: bir kişinin bir yoruma tek oyu olur: faydalı (+1) ya da
--     faydalı değil (-1). Eski oylar faydalı sayılır. İki sayı da herkese
--     görünür; yorumlar (faydalı - faydalı değil) puanına göre sıralanır.
--     "Faydalı değil" yorumu gizlemez (gizleme 3 şikayetle olur).
--     Eski vote_review fonksiyonu güncellenmemiş uygulamalar için çalışmaya
--     devam eder; yenisi set_review_vote.
--  2) Olumsuz etiketler: gurultulu, pahali, kalabalik, yavas, prizyok,
--     wifizayif, kucukporsiyon. Zıt etiketler aynı yorumda seçilemez
--     (sessiz/gurultulu, priz/prizyok, wifi/wifizayif, hizli/yavas).
--     Bir yorumda en fazla 5 etiket kuralı aynen geçerli.
--     Uygulamadaki eşi: src/lib/tags.ts (aynı olduğunu birim testi denetler).
--  3) Kalıcı yasak artık Supabase Auth'ta da giriş engeli koyar ve açık
--     oturumları kapatır. Askıda giriş açık kalır (salt okunur). Yasak
--     kaldırılınca engel de kalkar.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  22_avatar_v3 dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Oylar
-- ---------------------------------------------------------------------
alter table public.review_votes add column if not exists value smallint not null default 1;
alter table public.review_votes drop constraint if exists review_votes_value_valid;
alter table public.review_votes add constraint review_votes_value_valid check (value in (-1, 1));

-- Eski fonksiyon: p_on = true → faydalı, false → oyu geri al. Faydalı sayısını döner.
create or replace function public.vote_review(p_review uuid, p_on boolean)
returns int
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.set_review_vote(p_review, case when coalesce(p_on, false) then 1 else 0 end);
  return (select count(*)::int from public.review_votes where review_id = p_review and value = 1);
end;
$$;

-- Yeni: p_vote = 1 faydalı, -1 faydalı değil, 0 oyu geri al. Güncel sayıları döner.
create or replace function public.set_review_vote(p_review uuid, p_vote int)
returns table (helpful int, unhelpful int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_author uuid;
begin
  if v_uid is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if p_vote is null or p_vote not in (-1, 0, 1) then
    raise exception 'UGRAK_INPUT: Geçersiz oy.';
  end if;
  if not public.is_verified(v_uid) then
    raise exception 'UGRAK_VERIFY: Oy vermek için öğrenci doğrulaman güncel olmalı.';
  end if;
  select r.user_id into v_author
  from public.reviews r
  join public.venues v on v.id = r.venue_id and v.is_active
  where r.id = p_review and r.hidden_at is null;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  if v_author = v_uid then
    raise exception 'UGRAK_VOTE: Kendi yorumuna oy veremezsin.';
  end if;

  if p_vote = 0 then
    delete from public.review_votes where review_id = p_review and user_id = v_uid;
  else
    insert into public.review_votes (review_id, user_id, value) values (p_review, v_uid, p_vote)
    on conflict (review_id, user_id) do update set value = excluded.value, created_at = now();
  end if;

  return query
  select count(*) filter (where rv.value = 1)::int, count(*) filter (where rv.value = -1)::int
  from public.review_votes rv where rv.review_id = p_review;
end;
$$;

-- Yorum akışı: faydalı sayısı sadece +1 oyları sayar; yeni sütunlar sona eklenir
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
  (select count(*)::int from public.review_votes rv where rv.review_id = r.id and rv.value = 1) as helpful_count,
  exists (
    select 1 from public.review_votes rv
    where rv.review_id = r.id and rv.user_id = auth.uid() and rv.value = 1
  ) as voted_by_me,
  r.owner_reply,
  r.owner_reply_at,
  r.team_note,
  r.team_note_at,
  (select count(*)::int from public.review_votes rv where rv.review_id = r.id and rv.value = -1) as unhelpful_count,
  coalesce((select rv.value::int from public.review_votes rv
            where rv.review_id = r.id and rv.user_id = auth.uid()), 0) as my_vote,
  coalesce((select sum(rv.value)::int from public.review_votes rv where rv.review_id = r.id), 0) as vote_score
from public.reviews r
join public.profiles p on p.id = r.user_id
left join public.universities u on u.id = p.university_id
where r.hidden_at is null;

-- Rozet: sadece "faydalı" oyları sayılır
create or replace function public.my_badge_stats()
returns table (reviews int, venues int, codes_used int, helpful_received int, tagged_reviews int)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.reviews r where r.user_id = auth.uid() and r.hidden_at is null)::int,
    (select count(distinct r.venue_id) from public.reviews r where r.user_id = auth.uid() and r.hidden_at is null)::int,
    (select count(*) from public.redemptions d where d.user_id = auth.uid() and d.used_at is not null)::int,
    (select count(*) from public.review_votes v join public.reviews r on r.id = v.review_id
      where r.user_id = auth.uid() and r.hidden_at is null and v.value = 1)::int,
    (select count(*) from public.reviews r
      where r.user_id = auth.uid() and r.hidden_at is null and coalesce(array_length(r.tags, 1), 0) > 0)::int
  where auth.uid() is not null;
$$;

-- ---------------------------------------------------------------------
-- 2. Etiketler
-- ---------------------------------------------------------------------
alter table public.reviews drop constraint if exists reviews_tags_valid;
alter table public.reviews add constraint reviews_tags_valid check (
  tags <@ array['priz', 'wifi', 'sessiz', 'grup', 'gece', 'vejetaryen', 'hizli', 'bahce', 'manzara', 'gurultulu', 'pahali', 'kalabalik', 'yavas', 'prizyok', 'wifizayif', 'kucukporsiyon']::text[]
  and cardinality(tags) <= 5
  and not (tags @> array['sessiz', 'gurultulu']::text[])
  and not (tags @> array['priz', 'prizyok']::text[])
  and not (tags @> array['wifi', 'wifizayif']::text[])
  and not (tags @> array['hizli', 'yavas']::text[])
);

-- ---------------------------------------------------------------------
-- 3. Kalıcı yasakta giriş engeli
-- ---------------------------------------------------------------------
create or replace function public.admin_moderate(p_user uuid, p_action text, p_reason text, p_days int default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_target public.profiles;
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]+', ' ', 'g'));
  v_until timestamptz;
  v_details jsonb := '{}'::jsonb;
  v_n int;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Bu işlem için yetkin yok.';
  end if;
  if p_user = v_admin then
    raise exception 'UGRAK_FORBIDDEN: Kendi hesabına işlem yapamazsın.';
  end if;
  select * into v_target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Kullanıcı bulunamadı.';
  end if;
  if v_target.role = 'admin' then
    raise exception 'UGRAK_FORBIDDEN: Bir admin yasaklanamaz.';
  end if;
  if p_action not in ('uyari', 'aski', 'kalici', 'kaldir') then
    raise exception 'UGRAK_INPUT: Geçersiz işlem.';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 300 then
    raise exception 'UGRAK_INPUT: Gerekçe 5-300 karakter olmalı.';
  end if;

  if p_action = 'uyari' then
    null;

  elsif p_action = 'aski' then
    if p_days is null or p_days not in (7, 30) then
      raise exception 'UGRAK_INPUT: Askı süresi 7 ya da 30 gün olmalı.';
    end if;
    if v_target.banned_until = 'infinity' then
      raise exception 'UGRAK_INPUT: Kullanıcı zaten kalıcı yasaklı. Önce yasağı kaldır.';
    end if;
    v_until := now() + make_interval(days => p_days);

  elsif p_action = 'kalici' then
    v_until := 'infinity';
    -- Yorumları gizle (yasak kalkarsa geri açılır)
    update public.reviews set hidden_at = now(), hidden_reason = 'ban'
    where user_id = p_user and hidden_at is null;
    get diagnostics v_n = row_count;
    -- Mekan sahibiyse: cevapları kaldır (metinler kayıtta), kampanyaları durdur
    v_details := jsonb_build_object('hidden_reviews', v_n);
    v_details := v_details || jsonb_build_object('removed_replies', coalesce((
      select jsonb_agg(jsonb_build_object('review_id', r.id, 'text', r.owner_reply, 'at', r.owner_reply_at))
      from public.reviews r join public.venues v on v.id = r.venue_id
      where v.owner_id = p_user and r.owner_reply is not null), '[]'::jsonb));
    update public.reviews r set owner_reply = null, owner_reply_at = null
    from public.venues v
    where v.id = r.venue_id and v.owner_id = p_user and r.owner_reply is not null;
    update public.campaigns c set is_active = false
    from public.venues v
    where v.id = c.venue_id and v.owner_id = p_user and c.is_active;
    get diagnostics v_n = row_count;
    v_details := v_details || jsonb_build_object('stopped_campaigns', v_n);

  else -- kaldir
    if v_target.banned_until is null or v_target.banned_until <= now() then
      raise exception 'UGRAK_INPUT: Bu kullanıcının aktif bir askısı ya da yasağı yok.';
    end if;
    update public.reviews set hidden_at = null, hidden_reason = null
    where user_id = p_user and hidden_reason = 'ban';
    get diagnostics v_n = row_count;
    v_details := jsonb_build_object('restored_reviews', v_n);
  end if;

  if p_action in ('aski', 'kalici') then
    update public.profiles set banned_until = v_until, ban_reason = v_reason where id = p_user;
    insert into public.banned_emails (hash, until) values (public.email_hash(v_target.email), v_until)
    on conflict (hash) do update set until = excluded.until;
  elsif p_action = 'kaldir' then
    update public.profiles set banned_until = null, ban_reason = null where id = p_user;
    delete from public.banned_emails where hash = public.email_hash(v_target.email);
  end if;

  -- Giriş engeli (Supabase Auth): kalıcı yasaklı kişi giriş yapamaz, açık oturumları
  -- kapatılır. Askıda giriş açık kalır (salt okunur). Yasak kalkınca engel de kalkar.
  -- Auth tablolarına yazılamazsa (yetki) işlem yine uygulanır, sonuç kayda yazılır.
  if p_action in ('kalici', 'kaldir', 'aski') then
    begin
      update auth.users
      set banned_until = case when p_action = 'kalici' then now() + interval '100 years' else null end
      where id = p_user;
      if p_action = 'kalici' then
        delete from auth.sessions where user_id = p_user;
      end if;
      v_details := v_details || jsonb_build_object('login_blocked', p_action = 'kalici');
    exception when others then
      v_details := v_details || jsonb_build_object('login_blocked', false, 'auth_error', sqlerrm);
    end;
  end if;

  insert into public.moderation_actions (user_id, admin_id, action, reason, until, details)
  values (p_user, v_admin, p_action, v_reason, v_until, v_details);
  return v_until;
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
grant execute on function public.set_review_vote(uuid, int)              to authenticated;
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
