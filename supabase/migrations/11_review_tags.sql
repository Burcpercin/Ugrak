-- =====================================================================
--  UĞRAK — 11_review_tags: öğrenci etiketleri (2026-11-30)
--  Yorum yazarken öğrenci hazır listeden en fazla 5 etiket seçer
--  (priz var, sessiz, hızlı wifi ...). Mekanda kaç öğrencinin hangi
--  etiketi seçtiği görünür ve Keşfet'te filtre olarak kullanılır.
--  - Sadece listedeki etiketler kabul edilir (serbest metin yok → küfür/spam yok).
--  - Tekrarlar veritabanında temizlenir; gizlenen yorumların etiketleri sayılmaz.
--  - Etiket sayıları kişisel veri içermez (sadece toplam).
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → bu dosyanın tamamını
--  yapıştır → Run. 10_opening_hours dosyasından sonra. Tekrar çalıştırılabilir.
--  Yeni fonksiyon yetkisi gerekmez.
-- =====================================================================

alter table public.reviews add column if not exists tags text[] not null default '{}';

alter table public.reviews drop constraint if exists reviews_tags_valid;
alter table public.reviews add constraint reviews_tags_valid check (
  tags <@ array['priz', 'wifi', 'sessiz', 'grup', 'gece', 'vejetaryen', 'hizli', 'bahce', 'manzara']::text[]
  and cardinality(tags) <= 5
);

-- Tekrarları at, sırala (aynı etiket iki kez sayılmasın)
create or replace function public.reviews_tidy_tags()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.tags := coalesce(array(select distinct t from unnest(new.tags) t where t is not null order by t), '{}');
  return new;
end;
$$;

drop trigger if exists reviews_tidy_tags on public.reviews;
create trigger reviews_tidy_tags
  before insert or update of tags on public.reviews
  for each row execute function public.reviews_tidy_tags();

-- Öğrenci kendi yorumunda etiket yazabilir (mevcut yorum kuralları geçerli)
grant insert (tags) on public.reviews to authenticated;
grant update (tags) on public.reviews to authenticated;

-- Yorum akışı: etiketler sona eklenir (mevcut sütunlar ve yetkiler aynı kalır)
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
  r.tags
from public.reviews r
join public.profiles p on p.id = r.user_id
left join public.universities u on u.id = p.university_id
where r.hidden_at is null;

-- Mekan istatistikleri: etiket sayıları sona eklenir ({"priz": 3, "sessiz": 1})
create or replace view public.venue_stats as
select
  v.id as venue_id,
  count(r.id)::int                       as review_count,
  round(avg(r.price)::numeric, 1)        as avg_price,
  round(avg(r.study)::numeric, 1)        as avg_study,
  round(avg(r.portion)::numeric, 1)      as avg_portion,
  round(avg(r.vibe)::numeric, 1)         as avg_vibe,
  round(avg((r.price + r.study + r.portion + r.vibe) / 4.0)::numeric, 1) as avg_overall,
  coalesce((
    select jsonb_object_agg(t.tag, t.n)
    from (
      select x.tag, count(*)::int as n
      from public.reviews r2, unnest(r2.tags) as x(tag)
      where r2.venue_id = v.id and r2.hidden_at is null
      group by x.tag
    ) t
  ), '{}'::jsonb) as tag_counts
from public.venues v
left join public.reviews r on r.venue_id = v.id and r.hidden_at is null
where v.is_active
group by v.id;

-- Kendi yorumlarım (profil): etiketler sona
create or replace view public.my_reviews
with (security_invoker = true) as
select r.id, r.venue_id, v.name as venue_name,
       r.price, r.study, r.portion, r.vibe, r.comment, r.created_at, r.updated_at,
       (r.hidden_at is not null) as is_hidden,
       r.tags
from public.reviews r
join public.venues v on v.id = r.venue_id
where r.user_id = auth.uid();
