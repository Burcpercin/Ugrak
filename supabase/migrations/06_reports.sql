-- =====================================================================
--  UĞRAK — 06_reports: şikayet / bildirim (2026-11-26)
--  - Doğrulanmış öğrenci bir yorumu şikayet edebilir (hakaret, spam ...).
--  - Doğrulanmış öğrenci bir mekan için "bilgi yanlış / kapandı" bildirebilir.
--  - Aynı yoruma 3 farklı öğrenci şikayet ederse yorum, admin bakana kadar
--    otomatik gizlenir. Admin "sorun yok" derse geri açılır ve yazar yorumu
--    değiştirene kadar bir daha otomatik gizlenmez.
--  - Şikayetleri sadece admin görür; şikayet edenin kimliği yorum yazarına
--    ya da mekana hiçbir zaman gösterilmez.
--  - Hesap silinince şikayet kaydı kalır, şikayet edenin kimliği silinir.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → New query → bu dosyanın
--  tamamını yapıştır → Run. 05_avatar_validation dosyasından sonra çalıştır.
--  Dosya tekrar çalıştırılabilir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Yorumlarda gizleme nedeni ve "admin baktı" işareti
-- ---------------------------------------------------------------------
alter table public.reviews add column if not exists hidden_reason text;
alter table public.reviews drop constraint if exists reviews_hidden_reason_check;
alter table public.reviews add constraint reviews_hidden_reason_check
  check (hidden_reason is null or hidden_reason in ('admin', 'sikayet'));
-- Admin "sorun yok" dediğinde dolar; yazar yorumu değiştirince boşalır.
alter table public.reviews add column if not exists reports_cleared_at timestamptz;

-- Eski gizlemeler admin kararıdır
update public.reviews set hidden_reason = 'admin' where hidden_at is not null and hidden_reason is null;

-- Yazar yorum metnini değiştirirse admin onayı geçersiz olur (onaydan sonra
-- metni değiştirip otomatik gizlemeden kaçamasın).
create or replace function public.reviews_reset_cleared()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.comment is distinct from old.comment then
    new.reports_cleared_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_reset_cleared on public.reviews;
create trigger reviews_reset_cleared
  before update on public.reviews
  for each row execute function public.reviews_reset_cleared();

-- ---------------------------------------------------------------------
-- 2. Şikayet tablosu (doğrudan erişim yok; sadece aşağıdaki fonksiyonlar)
-- ---------------------------------------------------------------------
create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid references public.profiles (id) on delete set null,
  kind         text not null check (kind in ('review', 'venue')),
  review_id    uuid references public.reviews (id) on delete cascade,
  venue_id     uuid references public.venues (id) on delete cascade,
  reason       text not null,
  note         text check (char_length(note) <= 300),
  status       text not null default 'acik' check (status in ('acik', 'kabul', 'red')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolved_by  uuid references public.profiles (id) on delete set null,
  constraint reports_target check (
    (kind = 'review' and review_id is not null and venue_id is null
      and reason in ('hakaret', 'spam', 'alakasiz', 'kisisel', 'yaniltici', 'diger'))
    or
    (kind = 'venue' and venue_id is not null and review_id is null
      and reason in ('kapandi', 'konum', 'bilgi', 'kampanya', 'diger'))
  )
);

-- Bir öğrenci aynı yorumu bir kez şikayet eder; bir mekan için aynı anda tek açık bildirimi olur.
create unique index if not exists reports_one_per_review on public.reports (reporter_id, review_id) where review_id is not null;
create unique index if not exists reports_one_open_per_venue on public.reports (reporter_id, venue_id) where venue_id is not null and status = 'acik';
create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_reporter_time_idx on public.reports (reporter_id, created_at desc);

alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Yorum akışı: "bunu ben şikayet ettim mi?" (şikayet butonunu gizlemek için)
--    Sütun sona eklenir; mevcut sütunlar ve yetkiler aynı kalır.
-- ---------------------------------------------------------------------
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
  ) as reported_by_me
from public.reviews r
join public.profiles p on p.id = r.user_id
left join public.universities u on u.id = p.university_id
where r.hidden_at is null;

-- ---------------------------------------------------------------------
-- 4. Öğrenci: şikayet et / bildir
-- ---------------------------------------------------------------------
-- Ortak kontrol: giriş + güncel öğrenci doğrulaması + günlük sınır
create or replace function public.report_guard()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UGRAK_AUTH: Giriş yapmalısın.';
  end if;
  if not public.is_verified(v_uid) then
    raise exception 'UGRAK_VERIFY: Şikayet için öğrenci doğrulaman güncel olmalı.';
  end if;
  if (select count(*) from public.reports
      where reporter_id = v_uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'UGRAK_RATE: Bugün çok fazla bildirim gönderdin. Yarın tekrar deneyebilirsin.';
  end if;
  return v_uid;
end;
$$;

create or replace function public.clean_report_note(p_reason text, p_note text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]+', ' ', 'g')), '');
begin
  if v is not null and char_length(v) > 300 then
    raise exception 'UGRAK_REPORT: Açıklama en fazla 300 karakter olabilir.';
  end if;
  if p_reason = 'diger' and char_length(coalesce(v, '')) < 5 then
    raise exception 'UGRAK_REPORT: "Diğer" seçtiysen kısaca ne olduğunu yaz.';
  end if;
  return v;
end;
$$;

create or replace function public.report_review(p_review uuid, p_reason text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.report_guard();
  v_note text;
  v_review public.reviews;
  v_open int;
begin
  if p_reason is null or p_reason not in ('hakaret', 'spam', 'alakasiz', 'kisisel', 'yaniltici', 'diger') then
    raise exception 'UGRAK_REPORT: Bir şikayet nedeni seç.';
  end if;
  v_note := public.clean_report_note(p_reason, p_note);

  -- Sadece herkese görünen, açık bir mekandaki yorum şikayet edilebilir
  select r.* into v_review
  from public.reviews r
  join public.venues v on v.id = r.venue_id and v.is_active
  where r.id = p_review and r.hidden_at is null
  for update of r;
  if not found then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  if v_review.user_id = v_uid then
    raise exception 'UGRAK_REPORT: Kendi yorumunu şikayet edemezsin.';
  end if;
  if exists (select 1 from public.reports where reporter_id = v_uid and review_id = p_review) then
    raise exception 'UGRAK_DUPLICATE: Bu yorumu zaten şikayet ettin.';
  end if;

  insert into public.reports (reporter_id, kind, review_id, reason, note)
  values (v_uid, 'review', p_review, p_reason, v_note);

  -- 3 farklı öğrenciden açık şikayet → admin bakana kadar gizle
  if v_review.reports_cleared_at is null then
    select count(distinct reporter_id) into v_open
    from public.reports
    where review_id = p_review and status = 'acik' and reporter_id is not null;
    if v_open >= 3 then
      update public.reviews
      set hidden_at = now(), hidden_reason = 'sikayet'
      where id = p_review and hidden_at is null;
    end if;
  end if;
end;
$$;

create or replace function public.report_venue(p_venue uuid, p_reason text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.report_guard();
  v_note text;
begin
  if p_reason is null or p_reason not in ('kapandi', 'konum', 'bilgi', 'kampanya', 'diger') then
    raise exception 'UGRAK_REPORT: Bir bildirim nedeni seç.';
  end if;
  v_note := public.clean_report_note(p_reason, p_note);
  if not exists (select 1 from public.venues where id = p_venue and is_active) then
    raise exception 'UGRAK_NOT_FOUND: Mekan bulunamadı.';
  end if;
  if exists (select 1 from public.reports where reporter_id = v_uid and venue_id = p_venue and status = 'acik') then
    raise exception 'UGRAK_DUPLICATE: Bu mekan için bildirimin zaten inceleniyor.';
  end if;
  insert into public.reports (reporter_id, kind, venue_id, reason, note)
  values (v_uid, 'venue', p_venue, p_reason, v_note);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Admin: şikayet listesi (hedefe göre gruplu) ve karar
-- ---------------------------------------------------------------------
drop function if exists public.admin_reports(boolean);
create or replace function public.admin_reports(p_open_only boolean default true)
returns table (
  kind text, target_id uuid, venue_id uuid, venue_name text,
  review_comment text, review_author text, review_hidden_at timestamptz, hidden_reason text,
  open_count int, total_count int, reasons text[], notes text[], last_at timestamptz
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
  with g as (
    select x.kind, coalesce(x.review_id, x.venue_id) as target_id,
           count(*) filter (where x.status = 'acik')::int as open_count,
           count(*)::int as total_count,
           array_agg(distinct x.reason) filter (where x.status = 'acik' or not p_open_only) as reasons,
           (array_agg(x.note order by x.created_at desc) filter (where x.note is not null and (x.status = 'acik' or not p_open_only)))[1:5] as notes,
           max(x.created_at) as last_at
    from public.reports x
    group by x.kind, coalesce(x.review_id, x.venue_id)
  )
  select g.kind, g.target_id,
         coalesce(r.venue_id, v.id),
         coalesce(rv.name, v.name),
         r.comment, p.display_name, r.hidden_at, r.hidden_reason,
         g.open_count, g.total_count, coalesce(g.reasons, '{}'), coalesce(g.notes, '{}'), g.last_at
  from g
  left join public.reviews r  on g.kind = 'review' and r.id = g.target_id
  left join public.venues rv  on rv.id = r.venue_id
  left join public.profiles p on p.id = r.user_id
  left join public.venues v   on g.kind = 'venue' and v.id = g.target_id
  where not p_open_only or g.open_count > 0
  order by g.open_count desc, g.last_at desc
  limit 200;
end;
$$;

-- p_action: yorum için 'gizle' | 'sorun_yok'; mekan için 'ilgilenildi' | 'sorun_yok'
create or replace function public.admin_resolve_reports(p_kind text, p_target uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin.';
  end if;

  if p_kind = 'review' and p_action = 'gizle' then
    update public.reviews
    set hidden_at = coalesce(hidden_at, now()), hidden_reason = 'admin'
    where id = p_target;
    if not found then raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.'; end if;
    v_status := 'kabul';
  elsif p_kind = 'review' and p_action = 'sorun_yok' then
    update public.reviews
    set reports_cleared_at = now(),
        hidden_at = case when hidden_reason = 'sikayet' then null else hidden_at end,
        hidden_reason = case when hidden_reason = 'sikayet' then null else hidden_reason end
    where id = p_target;
    if not found then raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.'; end if;
    v_status := 'red';
  elsif p_kind = 'venue' and p_action in ('ilgilenildi', 'sorun_yok') then
    v_status := case when p_action = 'ilgilenildi' then 'kabul' else 'red' end;
  else
    raise exception 'UGRAK_REPORT: Geçersiz işlem.';
  end if;

  update public.reports
  set status = v_status, resolved_at = now(), resolved_by = auth.uid()
  where status = 'acik'
    and ((p_kind = 'review' and review_id = p_target) or (p_kind = 'venue' and venue_id = p_target));
end;
$$;

-- Yorum denetimi (Yorumlar sekmesi / mekan sayfası) şikayetlerle tutarlı olsun:
-- gizlenince açık şikayetler kabul edilir; şikayetle gizlenmiş yorum geri
-- açılınca "sorun yok" sayılır.
create or replace function public.admin_set_review_hidden(p_review uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin.';
  end if;
  if not exists (select 1 from public.reviews where id = p_review) then
    raise exception 'UGRAK_NOT_FOUND: Yorum bulunamadı.';
  end if;
  perform public.admin_resolve_reports('review', p_review, case when p_hidden then 'gizle' else 'sorun_yok' end);
  if not p_hidden then
    update public.reviews set hidden_at = null, hidden_reason = null where id = p_review;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. FONKSİYON YETKİLERİ: fonksiyon yetkileri (önceki dosyalardaki gibi en sonda)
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
grant execute on function public.admin_prepare_owner(uuid, text, text)            to service_role;
grant execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) to service_role;

-- Kontrol: misafirin çalıştırabildiği fonksiyon olmamalı (boş dönmeli)
--   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE');
