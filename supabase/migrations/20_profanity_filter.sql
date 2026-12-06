-- =====================================================================
--  UĞRAK — 20_profanity_filter: küfür ve hakaret filtresi (2026-12-04)
--
--  Ne yapar?
--   - Yorum, mekan cevabı, şikayet notu, takma ad, kampanya metinleri, mekan
--     bilgileri ve mekan başvurusundaki metinler kaydedilmeden önce kontrol edilir.
--     Yasaklı bir ifade varsa kayıt DURDURULUR (yıldızla sansürlenmez):
--     "Metinde uygunsuz bir ifade var. Lütfen düzeltip tekrar dene."
--   - Kontrol veritabanında: uygulama atlatılsa bile çalışır. Metin dış bir
--     servise gönderilmez (KVKK).
--   - Normalleştirme: büyük/küçük harf, rakam-sembol oyunları (s1k, @mk),
--     harf uzatma (siiiik), ş/ç/ğ/ü/ö → s/c/g/u/o. "ı" ile "i" ayrı tutulur ki
--     "sıkıştım" gibi masum kelimeler yakalanmasın.
--   - Eşleşme kelime bazında: exact = kelimenin tamamı, prefix = kelime bununla
--     başlıyorsa (ekli hâller). "göt" ↔ "götürmek", "ananas", "sikke" etkilenmez.
--   - Liste admin panelinden (Admin → Kullanıcılar → Yasaklı ifadeler) yönetilir.
--   - Kayıtta seçilen takma ad yasaklıysa kayıt engellenmez, ad "Uğrakçı" olur.
--
--  Sınır: yaratıcı yazımlar ve küfürsüz hakaretler yakalanamaz; onlar için
--  şikayet + otomatik gizleme + yasaklama sistemi var.
--  Uygulamadaki eşi: src/lib/profanity.ts (demo modu ve testler için).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  19_badges dosyasından sonra. Tekrar çalıştırılabilir. En sonda function_grants.sql.
-- =====================================================================

create or replace function public.ugrak_norm(t text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
    translate(
      lower(translate(coalesce(t, ''), 'İIĞÜŞÖÇ', 'iığüşöç')),
      '013457@$!şçğüö',
      'oieastasiscguo'
    ),
    '(.)\1+', '\1', 'g'
  );
$$;

create table if not exists public.blocked_terms (
  term      text primary key check (char_length(term) between 2 and 30 and term ~ '^[a-zı]+$'),
  mode      text not null default 'prefix' check (mode in ('exact', 'prefix')),
  added_at  timestamptz not null default now(),
  added_by  uuid references public.profiles (id) on delete set null
);
alter table public.blocked_terms enable row level security;
revoke all on public.blocked_terms from public, anon, authenticated;

-- Liste her zaman normalleştirilmiş tutulur
create or replace function public.blocked_terms_norm()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.term := public.ugrak_norm(new.term);
  return new;
end;
$$;
drop trigger if exists blocked_terms_norm on public.blocked_terms;
create trigger blocked_terms_norm before insert or update on public.blocked_terms
  for each row execute function public.blocked_terms_norm();

insert into public.blocked_terms (term, mode) values
  ('sik', 'exact'),
  ('amk', 'exact'),
  ('aq', 'exact'),
  ('mk', 'exact'),
  ('oc', 'exact'),
  ('pic', 'exact'),
  ('pust', 'exact'),
  ('ibne', 'exact'),
  ('ipne', 'exact'),
  ('ananı', 'exact'),
  ('anani', 'exact'),
  ('ananın', 'exact'),
  ('ananin', 'exact'),
  ('bacını', 'exact'),
  ('bacini', 'exact'),
  ('gotun', 'exact'),
  ('orospu', 'prefix'),
  ('orosbu', 'prefix'),
  ('yarak', 'prefix'),
  ('dalyarak', 'prefix'),
  ('amcık', 'prefix'),
  ('amcik', 'prefix'),
  ('amına', 'prefix'),
  ('amina', 'prefix'),
  ('sikerim', 'prefix'),
  ('sikeyim', 'prefix'),
  ('siker', 'prefix'),
  ('sikik', 'prefix'),
  ('siktir', 'prefix'),
  ('siktig', 'prefix'),
  ('sikim', 'prefix'),
  ('pezevenk', 'prefix'),
  ('pezo', 'prefix'),
  ('kahpe', 'prefix'),
  ('kaltak', 'prefix'),
  ('kancık', 'prefix'),
  ('kancik', 'prefix'),
  ('fahise', 'prefix'),
  ('surtuk', 'prefix'),
  ('yavsak', 'prefix'),
  ('gavat', 'prefix'),
  ('godos', 'prefix'),
  ('serefsiz', 'prefix'),
  ('gerizekal', 'prefix'),
  ('dangalak', 'prefix'),
  ('salak', 'prefix'),
  ('aptal', 'prefix'),
  ('gotveren', 'prefix'),
  ('gotlek', 'prefix'),
  ('gotunu', 'prefix'),
  ('gotune', 'prefix'),
  ('gotos', 'prefix'),
  ('fuck', 'prefix'),
  ('shit', 'prefix'),
  ('bitch', 'prefix'),
  ('cunt', 'prefix'),
  ('ashole', 'prefix')
on conflict (term) do nothing;

-- Yasaklı ifade varsa onu, yoksa null döner (sadece sunucu içinde kullanılır)
create or replace function public.contains_blocked(t text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select b.term
  from regexp_split_to_table(public.ugrak_norm(t), '[^a-zı]+') as w(tok)
  join public.blocked_terms b
    on (b.mode = 'exact' and w.tok = b.term)
    or (b.mode = 'prefix' and left(w.tok, char_length(b.term)) = b.term)
  where w.tok <> ''
  limit 1;
$$;

-- Ortak tetikleyici: TG_ARGV'deki sütunları kontrol eder (güncellemede sadece değişenleri)
create or replace function public.guard_text()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  col text;
  v text;
begin
  foreach col in array tg_argv loop
    v := to_jsonb(new) ->> col;
    if tg_op = 'UPDATE' and v is not distinct from (to_jsonb(old) ->> col) then
      continue;
    end if;
    if v is not null and public.contains_blocked(v) is not null then
      raise exception 'UGRAK_PROFANITY: Metinde uygunsuz bir ifade var. Lütfen düzeltip tekrar dene.';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists reviews_guard_text on public.reviews;
create trigger reviews_guard_text before insert or update on public.reviews
  for each row execute function public.guard_text('comment', 'owner_reply');
drop trigger if exists reports_guard_text on public.reports;
create trigger reports_guard_text before insert or update on public.reports
  for each row execute function public.guard_text('note');
drop trigger if exists campaigns_guard_text on public.campaigns;
create trigger campaigns_guard_text before insert or update on public.campaigns
  for each row execute function public.guard_text('title', 'description', 'discount_text');
drop trigger if exists venues_guard_text on public.venues;
create trigger venues_guard_text before insert or update on public.venues
  for each row execute function public.guard_text('name', 'description');
drop trigger if exists applications_guard_text on public.venue_applications;
create trigger applications_guard_text before insert or update on public.venue_applications
  for each row execute function public.guard_text('venue_name', 'contact_name', 'note');

-- Takma ad: değiştirirken engellenir; kayıtta yasaklıysa "Uğrakçı" olur (kayıt bozulmasın)
create or replace function public.guard_display_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.display_name is not distinct from old.display_name then
    return new;
  end if;
  if public.contains_blocked(new.display_name) is not null then
    if tg_op = 'INSERT' then
      new.display_name := 'Uğrakçı';
    else
      raise exception 'UGRAK_PROFANITY: Takma adında uygunsuz bir ifade var. Başka bir ad seç.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_name on public.profiles;
create trigger profiles_guard_name before insert or update of display_name on public.profiles
  for each row execute function public.guard_display_name();

-- ---------------------------------------------------------------------
-- Admin: listeyi gör / ekle / çıkar
-- ---------------------------------------------------------------------
create or replace function public.admin_blocked_terms()
returns table (term text, mode text, added_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin görebilir.';
  end if;
  return query select b.term, b.mode, b.added_at from public.blocked_terms b order by b.term;
end;
$$;

create or replace function public.admin_set_blocked_term(p_term text, p_mode text, p_on boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v text := public.ugrak_norm(btrim(coalesce(p_term, '')));
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin değiştirebilir.';
  end if;
  if v !~ '^[a-zı]{2,30}$' then
    raise exception 'UGRAK_INPUT: İfade 2-30 harf olmalı, boşluk ve sembol içermemeli.';
  end if;
  if coalesce(p_on, true) then
    if p_mode not in ('exact', 'prefix') then
      raise exception 'UGRAK_INPUT: Eşleşme türü exact ya da prefix olmalı.';
    end if;
    insert into public.blocked_terms (term, mode, added_by) values (v, p_mode, auth.uid())
    on conflict (term) do update set mode = excluded.mode;
  else
    delete from public.blocked_terms where term = v;
  end if;
  return v;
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
grant execute on function public.my_badge_stats()                       to authenticated;
grant execute on function public.admin_blocked_terms()                  to authenticated;
grant execute on function public.admin_set_blocked_term(text, text, boolean) to authenticated;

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
