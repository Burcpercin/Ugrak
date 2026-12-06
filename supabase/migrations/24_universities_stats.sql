-- =====================================================================
--  UĞRAK — 24_universities_stats: üniversiteler veritabanından ve adminden,
--  anlamlı istatistikler (2026-12-06)
--
--  1) Üniversiteler artık uygulamaya gömülü değil: liste bu tablodan okunur,
--     admin panelinden eklenir/düzenlenir/kapatılır (silinmez; öğrenciler
--     bağlı olduğu için kapatılır). Her kayıt bir tetikleyiciden geçer:
--       - ad 3-100, kısa ad 1-20 karakter, ad tekrar edemez
--       - 1-5 alan adı, küçük harf, geçerli alan adı biçiminde
--       - edu.tr, com.tr gibi çıplak uzantılar ve gmail/hotmail gibi herkese
--         açık posta servisleri eklenemez (yoksa herkes "öğrenci" olurdu)
--       - bir alan adı başka bir üniversitenin alan adıyla aynı olamaz, onun
--         alt alan adı ya da üst alan adı olamaz (ör. edu.tr ile itu.edu.tr)
--     Değişiklik sadece admin fonksiyonlarıyla yapılır; tabloya doğrudan
--     yazma izni kimsede yok.
--  2) İstanbul'daki diğer üniversiteler eklenir (alan adları resmi sitelerden ve
--     YÖK raporlarından kontrol edildi, 2026-12-06). Kampüs konumu sadece
--     kaynağı güvenilir olanlara eklendi; diğerleri admin panelinden eklenir.
--     Milli Savunma Üniversitesi (askeri) eklenmedi.
--     Tekrar çalıştırılırsa ya da admin aynı üniversiteyi önceden eklemişse o
--     satır atlanır (hata vermez).
--  3) Kullanım sayacı uygulamayı o gün açan farklı kişi sayısını da tutar
--     ("_app" satırı). Yine kimin açtığı tutulmaz.
--  4) admin_stats: admin için toplu sayılar (aktif kullanıcı, yeni kayıt,
--     yorum, kod, kampanya, başvuru, şikayet, en çok etkileşim alan mekanlar,
--     üniversite dağılımı, web/telefon). Kişisel veri döndürmez.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  23_votes_negative_tags_login_ban dosyasından sonra. Tekrar çalıştırılabilir.
--  En sonda function_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Üniversite kuralları
-- ---------------------------------------------------------------------
create or replace function public.universities_validate()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  d text;
  v_other text;
begin
  new.name := btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g'));
  new.short_name := btrim(regexp_replace(coalesce(new.short_name, ''), '\s+', ' ', 'g'));
  if char_length(new.name) not between 3 and 100 then
    raise exception 'UGRAK_INPUT: Üniversite adı 3-100 karakter olmalı.';
  end if;
  if char_length(new.short_name) not between 1 and 20 then
    raise exception 'UGRAK_INPUT: Kısa ad 1-20 karakter olmalı.';
  end if;
  if exists (select 1 from public.universities u
             where u.id is distinct from new.id and lower(u.name) = lower(new.name)) then
    raise exception 'UGRAK_INPUT: Bu adla bir üniversite zaten var.';
  end if;

  new.domains := coalesce(
    (select array_agg(x order by x)
       from (select distinct lower(btrim(e)) as x from unnest(new.domains) e where btrim(e) <> '') s),
    '{}');
  if cardinality(new.domains) not between 1 and 5 then
    raise exception 'UGRAK_INPUT: En az 1, en fazla 5 alan adı girilmeli.';
  end if;

  foreach d in array new.domains loop
    if char_length(d) > 100 or d !~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$' then
      raise exception 'UGRAK_INPUT: Geçersiz alan adı: %', d;
    end if;
    if d in ('tr', 'edu.tr', 'com.tr', 'org.tr', 'net.tr', 'gov.tr', 'k12.tr', 'gen.tr', 'bel.tr', 'av.tr',
             'biz.tr', 'info.tr', 'web.tr', 'tsk.tr', 'pol.tr', 'edu', 'com', 'org', 'net', 'ac.uk', 'edu.az') then
      raise exception 'UGRAK_INPUT: Sadece uzantı eklenemez, üniversitenin kendi alan adını gir: %', d;
    end if;
    if d in ('gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.com.tr', 'outlook.com', 'outlook.com.tr',
             'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.tr', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
             'yandex.com', 'yandex.com.tr', 'yandex.ru', 'proton.me', 'protonmail.com', 'mail.com', 'mail.ru',
             'aol.com', 'gmx.com', 'gmx.net', 'zoho.com', 'tutanota.com', 'mynet.com', 'windowslive.com')
       or d like '%.gmail.com' or d like '%.hotmail.com' or d like '%.outlook.com' then
      raise exception 'UGRAK_INPUT: Herkese açık e-posta servisleri eklenemez: %', d;
    end if;
    select u.short_name into v_other
    from public.universities u, unnest(u.domains) e
    where u.id is distinct from new.id
      and (e = d or e like '%.' || d or d like '%.' || e)
    limit 1;
    if v_other is not null then
      raise exception 'UGRAK_INPUT: Bu alan adı başka bir üniversiteyle çakışıyor: %', d || ' (' || v_other || ')';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists universities_validate on public.universities;
create trigger universities_validate
  before insert or update on public.universities
  for each row execute function public.universities_validate();

-- Tabloya doğrudan yazma yok: okuma herkese (aktifler, kayıt ekranı için),
-- değişiklik sadece aşağıdaki admin fonksiyonuyla.
revoke all on public.universities from public, anon, authenticated;
grant select on public.universities to anon, authenticated;

-- Admin: tüm üniversiteler (kapalılar dahil), öğrenci ve kampüs sayısıyla
create or replace function public.admin_universities()
returns table (id int, name text, short_name text, domains text[], is_active boolean, students int, campuses int)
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
    select u.id, u.name, u.short_name, u.domains, u.is_active,
           (select count(*)::int from public.profiles p where p.university_id = u.id and p.role = 'student'),
           (select count(*)::int from public.campuses c where c.university_id = u.id)
    from public.universities u
    order by u.name;
end;
$$;

-- Admin: ekle (p_id null) ya da düzenle. Kurallar tetikleyicide.
create or replace function public.admin_save_university(
  p_id int, p_name text, p_short text, p_domains text[], p_active boolean)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id int;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin değiştirebilir.';
  end if;
  if p_id is null then
    insert into public.universities (name, short_name, domains, is_active)
    values (p_name, p_short, coalesce(p_domains, '{}'), coalesce(p_active, true))
    returning universities.id into v_id;
  else
    update public.universities
    set name = p_name, short_name = p_short, domains = coalesce(p_domains, '{}'),
        is_active = coalesce(p_active, is_active)
    where universities.id = p_id
    returning universities.id into v_id;
    if v_id is null then
      raise exception 'UGRAK_NOT_FOUND: Üniversite bulunamadı.';
    end if;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. İstanbul üniversiteleri
-- ---------------------------------------------------------------------
select setval('public.universities_id_seq', greatest((select coalesce(max(id), 1) from public.universities), 1));

do $$
declare
  r record;
begin
  for r in
    select * from (values
      -- Devlet
      ('İstanbul Üniversitesi-Cerrahpaşa',            'İÜC',         array['iuc.edu.tr', 'istanbulc.edu.tr']),
      ('Mimar Sinan Güzel Sanatlar Üniversitesi',     'MSGSÜ',       array['msgsu.edu.tr']),
      ('İstanbul Medeniyet Üniversitesi',             'Medeniyet',   array['medeniyet.edu.tr']),
      ('Sağlık Bilimleri Üniversitesi',               'SBÜ',         array['sbu.edu.tr']),
      ('Türk-Alman Üniversitesi',                     'TAÜ',         array['tau.edu.tr']),
      -- Vakıf
      ('Acıbadem Mehmet Ali Aydınlar Üniversitesi',   'Acıbadem',    array['acibadem.edu.tr']),
      ('Altınbaş Üniversitesi',                       'Altınbaş',    array['altinbas.edu.tr']),
      ('Beykent Üniversitesi',                        'Beykent',     array['beykent.edu.tr']),
      ('Beykoz Üniversitesi',                         'Beykoz',      array['beykoz.edu.tr']),
      ('Bezmiâlem Vakıf Üniversitesi',                'Bezmiâlem',   array['bezmialem.edu.tr']),
      ('Biruni Üniversitesi',                         'Biruni',      array['biruni.edu.tr']),
      ('Demiroğlu Bilim Üniversitesi',                'Demiroğlu',   array['demiroglu.bilim.edu.tr']),
      ('Doğuş Üniversitesi',                          'Doğuş',       array['dogus.edu.tr']),
      ('Fatih Sultan Mehmet Vakıf Üniversitesi',      'FSMVÜ',       array['fsm.edu.tr']),
      ('Fenerbahçe Üniversitesi',                     'FBÜ',         array['fbu.edu.tr']),
      ('Haliç Üniversitesi',                          'Haliç',       array['halic.edu.tr']),
      ('Işık Üniversitesi',                           'Işık',        array['isikun.edu.tr']),
      ('İbn Haldun Üniversitesi',                     'İHÜ',         array['ihu.edu.tr']),
      ('İstanbul 29 Mayıs Üniversitesi',              '29 Mayıs',    array['29mayis.edu.tr']),
      ('İstanbul Atlas Üniversitesi',                 'Atlas',       array['atlas.edu.tr']),
      ('İstanbul Aydın Üniversitesi',                 'Aydın',       array['aydin.edu.tr']),
      ('İstanbul Esenyurt Üniversitesi',              'Esenyurt',    array['esenyurt.edu.tr']),
      ('İstanbul Galata Üniversitesi',                'Galata',      array['galata.edu.tr']),
      ('İstanbul Gedik Üniversitesi',                 'Gedik',       array['gedik.edu.tr']),
      ('İstanbul Gelişim Üniversitesi',               'Gelişim',     array['gelisim.edu.tr']),
      ('İstanbul Kent Üniversitesi',                  'Kent',        array['kent.edu.tr']),
      ('İstanbul Kültür Üniversitesi',                'İKÜ',         array['iku.edu.tr']),
      ('İstanbul Medipol Üniversitesi',               'Medipol',     array['medipol.edu.tr']),
      ('İstanbul Nişantaşı Üniversitesi',             'Nişantaşı',   array['nisantasi.edu.tr']),
      ('İstanbul Okan Üniversitesi',                  'Okan',        array['okan.edu.tr']),
      ('İstanbul Rumeli Üniversitesi',                'Rumeli',      array['rumeli.edu.tr']),
      ('İstanbul Sabahattin Zaim Üniversitesi',       'İZÜ',         array['izu.edu.tr']),
      ('İstanbul Sağlık ve Teknoloji Üniversitesi',   'İSTÜN',       array['istun.edu.tr']),
      ('İstanbul Ticaret Üniversitesi',               'Ticaret',     array['ticaret.edu.tr', 'istanbulticaret.edu.tr']),
      ('İstanbul Topkapı Üniversitesi',               'Topkapı',     array['topkapi.edu.tr']),
      ('İstanbul Yeni Yüzyıl Üniversitesi',           'Yeni Yüzyıl', array['yeniyuzyil.edu.tr']),
      ('İstinye Üniversitesi',                        'İstinye',     array['istinye.edu.tr']),
      ('Maltepe Üniversitesi',                        'Maltepe',     array['maltepe.edu.tr']),
      ('MEF Üniversitesi',                            'MEF',         array['mef.edu.tr']),
      ('Piri Reis Üniversitesi',                      'Piri Reis',   array['pirireis.edu.tr']),
      ('Sabancı Üniversitesi',                        'Sabancı',     array['sabanciuniv.edu']),
      ('Üsküdar Üniversitesi',                        'Üsküdar',     array['uskudar.edu.tr']),
      ('Yeditepe Üniversitesi',                       'Yeditepe',    array['yeditepe.edu.tr'])
    ) as x(name, short_name, domains)
  loop
    begin
      insert into public.universities (name, short_name, domains) values (r.name, r.short_name, r.domains);
    exception when others then
      raise notice 'Atlandı: % (%)', r.name, sqlerrm;
    end;
  end loop;

  -- Mevcut iki üniversitenin öğrencilerinin kullandığı ikinci alan adı
  begin
    update public.universities set domains = domains || 'bahcesehir.edu.tr'
    where id = 7 and not ('bahcesehir.edu.tr' = any (domains));
  exception when others then
    raise notice 'Atlandı: BAU alan adı (%)', sqlerrm;
  end;
  begin
    update public.universities set domains = domains || 'ozu.edu.tr'
    where id = 11 and not ('ozu.edu.tr' = any (domains));
  exception when others then
    raise notice 'Atlandı: Özyeğin alan adı (%)', sqlerrm;
  end;
end;
$$;

-- Kaynağı belli kampüs konumları (Wikipedia koordinatları / üniversitenin kendi haritası).
-- Üniversitenin hiç kampüsü yoksa eklenir; admin sonradan değiştirdiyse dokunulmaz.
insert into public.campuses (university_id, name, district, lat, lng)
select u.id, x.campus, x.district, x.lat, x.lng
from (values
  ('MSGSÜ',     'Fındıklı Yerleşkesi',  'Beyoğlu',      41.0300, 28.9892),
  ('TAÜ',       'Beykoz Kampüsü',       'Beykoz',       41.1445, 29.1009),
  ('İZÜ',       'Halkalı Kampüsü',      'Küçükçekmece', 41.0331, 28.7889),
  ('Altınbaş',  'Mahmutbey Yerleşkesi', 'Bağcılar',     41.0573, 28.8204),
  ('Demiroğlu', 'Esentepe Kampüsü',     'Şişli',        41.0692, 29.0122)
) as x(short_name, campus, district, lat, lng)
join public.universities u on u.short_name = x.short_name
where not exists (select 1 from public.campuses c where c.university_id = u.id)
on conflict (university_id, name) do nothing;

-- ---------------------------------------------------------------------
-- 3. Günlük aktif kullanıcı sayacı ("_app")
-- ---------------------------------------------------------------------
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

  -- Uygulamayı bugün açan farklı kişi (hangi ekran olursa olsun)
  insert into public.usage_seen (day, user_id, screen) values (v_day, auth.uid(), '_app')
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.usage_daily (day, screen, platform, users) values (v_day, '_app', p_platform, 1)
    on conflict (day, screen, platform) do update set users = public.usage_daily.users + 1;
  end if;
end;
$$;

-- Ekran tablosu "_app" satırını göstermez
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
    where u.screen <> '_app'
      and u.day > (now() at time zone 'Europe/Istanbul')::date - least(greatest(coalesce(p_days, 7), 1), 90)
    order by u.day desc, u.users desc;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. İstatistikler (sadece toplu sayılar)
--    Aralık: bugün dahil son p_days gün; "prev" bir önceki eşit uzunluktaki aralık.
--    Aktif kullanıcı: "_app" satırı; o satırın olmadığı eski günlerde en çok
--    açılan ekranın kişi sayısı (alt sınır) kullanılır.
-- ---------------------------------------------------------------------
create or replace function public.admin_stats(p_days int)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 7), 1), 90);
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_from date;
  v_pfrom date;
  v_pto date;
  v_out jsonb;
begin
  if not public.is_admin() then
    raise exception 'UGRAK_FORBIDDEN: Sadece admin görebilir.';
  end if;
  v_from := v_today - (v_days - 1);
  v_pto := v_from - 1;
  v_pfrom := v_pto - (v_days - 1);

  with
  days as (
    select g::date as day from generate_series(v_pfrom, v_today, interval '1 day') g
  ),
  app as (
    select day, sum(users)::int as n from public.usage_daily where screen = '_app' group by day
  ),
  scr as (
    select day, max(s)::int as n
    from (select day, screen, sum(users) as s from public.usage_daily where screen <> '_app' group by day, screen) t
    group by day
  ),
  dau as (
    select d.day, coalesce(a.n, s.n, 0) as n
    from days d left join app a on a.day = d.day left join scr s on s.day = d.day
  ),
  signup as (
    select (created_at at time zone 'Europe/Istanbul')::date as day, count(*)::int as n
    from public.profiles where role = 'student'
      and created_at >= (v_pfrom::timestamp at time zone 'Europe/Istanbul')
    group by 1
  ),
  rv as (
    select r.venue_id, (r.created_at at time zone 'Europe/Istanbul')::date as day
    from public.reviews r
    where r.created_at >= (v_pfrom::timestamp at time zone 'Europe/Istanbul')
  ),
  rd as (
    select c.venue_id,
           (x.created_at at time zone 'Europe/Istanbul')::date as day,
           (x.used_at at time zone 'Europe/Istanbul')::date as used_day
    from public.redemptions x join public.campaigns c on c.id = x.campaign_id
    where x.created_at >= (v_pfrom::timestamp at time zone 'Europe/Istanbul')
       or x.used_at >= (v_pfrom::timestamp at time zone 'Europe/Istanbul')
  ),
  fv as (
    select f.venue_id, (f.created_at at time zone 'Europe/Istanbul')::date as day
    from public.favorites f
    where f.created_at >= (v_from::timestamp at time zone 'Europe/Istanbul')
  )
  select jsonb_build_object(
    'days', v_days,
    'from', v_from,
    'to', v_today,
    'kpi', jsonb_build_object(
      'dau',         (select round(coalesce(avg(n) filter (where day >= v_from), 0)::numeric, 1) from dau),
      'dau_prev',    (select round(coalesce(avg(n) filter (where day <= v_pto), 0)::numeric, 1) from dau),
      'signups',     (select coalesce(sum(n) filter (where day >= v_from), 0) from signup),
      'signups_prev',(select coalesce(sum(n) filter (where day between v_pfrom and v_pto), 0) from signup),
      'reviews',     (select count(*) filter (where day >= v_from) from rv),
      'reviews_prev',(select count(*) filter (where day between v_pfrom and v_pto) from rv),
      'codes',       (select count(*) filter (where day >= v_from) from rd),
      'codes_prev',  (select count(*) filter (where day between v_pfrom and v_pto) from rd),
      'used',        (select count(*) filter (where used_day >= v_from) from rd),
      'used_prev',   (select count(*) filter (where used_day between v_pfrom and v_pto) from rd),
      -- dönüşüm: bu aralıkta alınan kodlardan kullanılanlar
      'taken_used',  (select count(*) filter (where day >= v_from and used_day is not null) from rd),
      'taken_used_prev', (select count(*) filter (where day between v_pfrom and v_pto and used_day is not null) from rd),
      'live_campaigns', (select count(*) from public.campaigns c join public.venues v on v.id = c.venue_id
                         where c.is_active and v.is_active and c.starts_at <= now() and c.ends_at > now()),
      'pending_applications', (select count(*) from public.venue_applications where status = 'beklemede'),
      'open_reports', (select count(*) from public.reports where status = 'acik'),
      'students', (select count(*) from public.profiles where role = 'student')
    ),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'active', d.n, 'signups', coalesce(s.n, 0)) order by d.day), '[]'::jsonb)
      from dau d left join signup s on s.day = d.day
      where d.day >= v_from
    ),
    'top_reviews', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.venue_id, 'name', v.name, 'n', t.n) order by t.n desc, v.name), '[]'::jsonb)
      from (select venue_id, count(*)::int as n from rv where day >= v_from group by venue_id order by n desc limit 5) t
      join public.venues v on v.id = t.venue_id
    ),
    'top_codes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.venue_id, 'name', v.name, 'n', t.n) order by t.n desc, v.name), '[]'::jsonb)
      from (select venue_id, count(*)::int as n from rd where day >= v_from group by venue_id order by n desc limit 5) t
      join public.venues v on v.id = t.venue_id
    ),
    'top_favorites', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.venue_id, 'name', v.name, 'n', t.n) order by t.n desc, v.name), '[]'::jsonb)
      from (select venue_id, count(*)::int as n from fv group by venue_id order by n desc limit 5) t
      join public.venues v on v.id = t.venue_id
    ),
    'universities', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.short_name, 'n', t.n) order by t.n desc, t.short_name), '[]'::jsonb)
      from (select u.id, u.short_name, count(*)::int as n
            from public.profiles p join public.universities u on u.id = p.university_id
            where p.role = 'student'
            group by u.id, u.short_name order by n desc limit 12) t
    ),
    'platforms', (
      select jsonb_build_object(
        'web',    coalesce(sum(users) filter (where platform = 'web'), 0),
        'mobile', coalesce(sum(users) filter (where platform <> 'web'), 0))
      from public.usage_daily
      where screen = '_app' and day >= v_from
    )
  ) into v_out;
  return v_out;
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
grant execute on function public.admin_universities()                   to authenticated;
grant execute on function public.admin_save_university(int, text, text, text[], boolean) to authenticated;
grant execute on function public.admin_stats(int)                       to authenticated;

revoke execute on function public.admin_prepare_owner(uuid, text, text)            from service_role;
revoke execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) from service_role;
revoke execute on function public.claim_verification_reminders(int)                from service_role;
revoke execute on function public.release_verification_reminder(uuid)              from service_role;
grant execute on function public.admin_prepare_owner(uuid, text, text)            to service_role;
grant execute on function public.admin_attach_venue(uuid, uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.claim_verification_reminders(int)                to service_role;
grant execute on function public.release_verification_reminder(uuid)              to service_role;

-- Kontrol:
--   select count(*) from universities;                       -- 55 civarı
--   select name, domains from universities order by name;
--   misafirin çalıştırabildiği fonksiyon olmamalı (boş dönmeli):
--   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE');
