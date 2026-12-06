// =====================================================================
//  UĞRAK — Veritabanı erişim testi
//  Çalıştırma: npm run test:db
//
//  Bellekte gerçek bir PostgreSQL (PGlite) açar, Supabase'in rollerini
//  (anon = misafir, authenticated = giriş yapmış) taklit eder, şemayı ve
//  güncellemeleri sırayla kurar, sonra her rol için "yapabilmeli /
//  yapamamalı" kurallarını tek tek dener. Bir kural bozulursa test kırmızı
//  biter (çıkış kodu 1).
// =====================================================================
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL_FILES = [
  'migrations/00_base_schema.sql',
  'migrations/01_arel_domain_fix.sql',
  'migrations/02_security_guest_campuses.sql',
  'migrations/03_owner_admin_panels.sql',
  'migrations/04_hardening.sql',
  'migrations/05_avatar_validation.sql',
  'migrations/06_reports.sql',
  'migrations/07_verification_reminders.sql',
  'migrations/09_campus_location_fix.sql',
  'migrations/10_opening_hours.sql',
  'migrations/11_review_tags.sql',
  'migrations/12_helpful_votes.sql',
  'migrations/13_venue_photos.sql',
  'migrations/14_owner_replies.sql',
  'migrations/15_admin_role_team_notes.sql',
  'migrations/16_campaign_notifications.sql',
  'migrations/17_weekly_top_venues.sql',
  'migrations/18_usage_stats.sql',
  'migrations/19_badges.sql',
  'migrations/20_profanity_filter.sql',
  'migrations/21_bans_suspensions.sql',
  'migrations/22_avatar_v3.sql',
  'migrations/23_votes_negative_tags_login_ban.sql',
  'migrations/24_universities_stats.sql',
];

const db = new PGlite({ extensions: { pgcrypto } });

// --- Supabase ortamını taklit et -------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  -- Supabase'de pgcrypto "extensions" şemasında kurulu gelir
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}',
    email_confirmed_at timestamptz,
    last_sign_in_at timestamptz,
    banned_until timestamptz
  );
  create table auth.sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
  -- Supabase Storage'ın test için küçük bir taklidi (gerçekte Storage API bu tabloya yazar
  -- ve kullanıcının kimliğiyle RLS kurallarını uygular).
  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text,
    owner uuid default auth.uid(),
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage on schema auth, public to anon, authenticated, service_role;
  -- Supabase, public şemasında oluşturulan her yeni nesneye anon/authenticated
  -- için varsayılan olarak tam yetki verir; şema dosyaları bunun üstüne kurulur.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to service_role;
`);

for (const f of SQL_FILES) {
  let sql = fs.readFileSync(path.join(dir, f), 'utf8');
  if (f === 'migrations/00_base_schema.sql') sql = sql.replace('create extension if not exists pgcrypto;', '');
  await db.exec(sql);
}

// --- Test kullanıcıları ----------------------------------------------
const U = {
  ali: '11111111-1111-4111-8111-111111111111', // doğrulanmış öğrenci
  ayse: '22222222-2222-4222-8222-222222222222', // doğrulanmış öğrenci
  eski: '33333333-3333-4333-8333-333333333333', // doğrulaması dolmuş
  mekan: '44444444-4444-4444-8444-444444444444', // mekan sahibi
  admin: '55555555-5555-4555-8555-555555555555', // admin
};
const V1 = '00000000-0000-4000-8000-000000000101'; // Tepe Çay Ocağı
const V2 = '00000000-0000-4000-8000-000000000102'; // Kampüs Dürüm
const C1 = '00000000-0000-4000-8000-000000001001'; // V1 kampanyası
const C2 = '00000000-0000-4000-8000-000000001002'; // V2 kampanyası

await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
    ('${U.ali}',   'ali@istanbularel.edu.tr',   '{"display_name":"Ali","kvkk_accepted":"true"}', now()),
    ('${U.ayse}',  'ayse@itu.edu.tr',           '{"display_name":"Ayşe","kvkk_accepted":"true"}', now()),
    ('${U.eski}',  'eski@yildiz.edu.tr',        '{"display_name":"Eski","kvkk_accepted":"true"}', now()),
    ('${U.mekan}', 'mekan@istanbularel.edu.tr', '{"display_name":"Mekan"}', now()),
    ('${U.admin}', 'admin@istanbularel.edu.tr', '{"display_name":"Admin"}', now());
  update public.profiles set verified_at = now() - interval '13 months' where id = '${U.eski}';
  update public.profiles set role = 'venue_owner' where id = '${U.mekan}';
  update public.profiles set role = 'admin' where id = '${U.admin}';
  update public.venues set owner_id = '${U.mekan}' where id = '${V1}';
  insert into public.venues (id, name, category, district, lat, lng, price_level, is_active)
    values ('00000000-0000-4000-8000-0000000009ff', 'Kapalı Mekan', 'kafe', 'Fatih', 41.0, 28.9, 1, false);
  insert into public.campaigns (id, venue_id, title, discount_text, starts_at, ends_at, is_active)
    values ('00000000-0000-4000-8000-0000000019ff', '${V2}', 'Bitmiş', '%5', now() - interval '10 days', now() - interval '1 day', true);
  insert into public.campaigns (id, venue_id, title, discount_text, starts_at, ends_at, is_active)
    values ('00000000-0000-4000-8000-0000000019fe', '00000000-0000-4000-8000-0000000009ff', 'Kapalı mekanın kampanyası', '%5', now() - interval '1 day', now() + interval '5 days', true);
  insert into public.reviews (user_id, venue_id, price, study, portion, vibe, comment)
    values ('${U.ayse}', '${V1}', 4, 4, 4, 4, 'Ayşe yorumu');
`);

// --- Yardımcılar -----------------------------------------------------
async function as(who, { amr } = {}) {
  await db.exec('reset role');
  const jwt = amr ? JSON.stringify({ amr: [{ method: amr, timestamp: Math.floor(Date.now() / 1000) }] }) : '';
  // 'service' = Edge Function'ın kullandığı service_role (oturumsuz)
  const uid = who === 'anon' || who === 'service' ? '' : (U[who] ?? who);
  await db.exec(`select set_config('test.uid', '${uid}', false)`);
  await db.exec(`select set_config('test.jwt', '${jwt}', false)`);
  await db.exec(`set role ${who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated'}`);
}

async function run(sql) {
  try {
    const r = await db.query(sql);
    return { ok: true, rows: r.rows, affected: r.affectedRows ?? 0 };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

const results = [];
function check(role, name, pass, detail = '') {
  results.push({ role, name, pass, detail });
}

// Beklenti: izin verilmeli (hata yok, isteğe bağlı satır kontrolü)
async function allow(role, name, sql, rowCheck) {
  const r = await run(sql);
  const pass = r.ok && (!rowCheck || rowCheck(r));
  check(role, name, pass, r.ok ? (rowCheck && !pass ? `satır: ${JSON.stringify(r.rows).slice(0, 120)}` : '') : r.error);
  return r;
}

// Beklenti: engellenmeli (hata ya da hiçbir satır etkilenmemeli)
async function deny(role, name, sql) {
  const r = await run(sql);
  const blocked = !r.ok || ((r.rows?.length ?? 0) === 0 && (r.affected ?? 0) === 0);
  check(role, name, blocked, blocked ? (r.error ?? 'boş sonuç') : `beklenmedik şekilde çalıştı: ${JSON.stringify(r.rows).slice(0, 120)}`);
  return r;
}

const ONE = (r) => r.rows.length === 1;
const SOME = (r) => r.rows.length > 0;

// =====================================================================
// MİSAFİR (giriş yapmamış)
// =====================================================================
await as('anon');
await allow('misafir', 'aktif mekanları görür', `select id, name from venues`, (r) => r.rows.length === 12);
await deny('misafir', 'kapalı mekanı görmez', `select id from venues where is_active = false`);
await deny('misafir', 'mekan sahibinin kimliğini (owner_id) okuyamaz', `select owner_id from venues`);
await allow('misafir', 'aktif kampanyaları görür', `select id from campaigns`, (r) => r.rows.length === 5);
await deny('misafir', 'kapalı mekanın kampanyasını görmez', `select id from campaigns where id = '00000000-0000-4000-8000-0000000019fe'`);
await allow('misafir', 'puan ortalamalarını görür', `select * from venue_stats`, SOME);
await allow('misafir', 'yorum akışını görür', `select * from review_feed`, SOME);
await deny('misafir', 'yorum akışında yazar kimliği yok', `select user_id from review_feed`);
await allow('misafir', 'üniversiteleri ve kampüsleri görür', `select id from campuses`, (r) => r.rows.length >= 12);
await deny('misafir', 'yorum tablosunu doğrudan okuyamaz', `select * from reviews`);
await deny('misafir', 'profilleri okuyamaz', `select * from profiles`);
await deny('misafir', 'kampanya kodlarını okuyamaz', `select * from redemptions`);
await deny('misafir', 'favori tablosunu okuyamaz', `select * from favorites`);
await deny('misafir', 'yorum yazamaz', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ali}', '${V2}', 5,5,5,5)`);
await deny('misafir', 'kampanya kodu alamaz', `select * from create_redemption('${C1}')`);
await deny('misafir', 'kod kullanamaz', `select * from redeem_code('ABCDEF')`);
await deny('misafir', 'başkasının doğrulama durumunu sorgulayamaz', `select is_verified('${U.ali}')`);
await deny('misafir', 'yıllık doğrulamayı çağıramaz', `select refresh_verification()`);
await deny('misafir', 'e-posta → üniversite fonksiyonunu çağıramaz', `select university_for_email('x@itu.edu.tr')`);
await deny('misafir', 'mekan bilgisini değiştiremez', `update venues set name = 'x'`);
await deny('misafir', 'kampanya ekleyemez', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'x', 'x', now() + interval '1 day')`);
await allow('misafir', 'mekan başvurusu bırakabilir', `insert into venue_applications (venue_name, contact_name, phone, email) values ('Yeni Kafe', 'Veli', '05320000000', 'veli@ornek.com')`);
await deny('misafir', 'aynı telefonla 24 saatte ikinci başvuru yapamaz', `insert into venue_applications (venue_name, contact_name, phone, email) values ('Yeni Kafe 2', 'Veli', '05320000000', 'baska@ornek.com')`);
await deny('misafir', 'başvurunun durumunu kendisi "onaylandı" yapamaz', `insert into venue_applications (venue_name, contact_name, phone, email, status) values ('Hileli', 'Can', '05329999999', 'can@ornek.com', 'onaylandi')`);
await deny('misafir', 'çok uzun başvuru metni kabul edilmez', `insert into venue_applications (venue_name, contact_name, phone, email, note) values ('Kafe', 'Ece', '05321111111', 'ece@ornek.com', repeat('a', 900))`);
await deny('misafir', 'başvuruları okuyamaz', `select * from venue_applications`);
{
  const r = await run(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`);
  check('misafir', 'çalıştırabildiği hiçbir fonksiyon yok', r.ok && r.rows.length === 0, r.ok ? r.rows.map((x) => x.proname).join(', ') : r.error);
}

// =====================================================================
// DOĞRULANMIŞ ÖĞRENCİ (Ali)
// =====================================================================
await as('ali');
await allow('öğrenci', 'sadece kendi profilini görür', `select id from profiles`, (r) => r.rows.length === 1 && r.rows[0].id === U.ali);
await allow('öğrenci', 'takma adını değiştirebilir', `update profiles set display_name = 'Ali K' where id = '${U.ali}' returning id`, ONE);
await deny('öğrenci', 'kendini admin yapamaz', `update profiles set role = 'admin' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'doğrulama tarihini değiştiremez', `update profiles set verified_at = now() + interval '10 years' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'başkasının profilini değiştiremez', `update profiles set display_name = 'x' where id = '${U.ayse}' returning id`);
await deny('öğrenci', '25 karakterden uzun takma ad kabul edilmez', `update profiles set display_name = repeat('a', 30) where id = '${U.ali}' returning id`);
await allow('öğrenci', 'yeni karakter seçeneklerini kaydedebilir', `update profiles set avatar = '{"skin":5,"hairStyle":"kivircik","hairColor":7,"shirt":9,"glasses":true,"glassesType":"gunes","eyes":"mutlu","mouth":"genis","freckles":true,"beard":"keci","top":"kapusonlu","headphones":true,"earring":false,"scarf":true,"bg":7}' where id = '${U.ali}' returning id`, ONE);
await allow('öğrenci', 'eski (V1) karakter biçimi de geçerli', `update profiles set avatar = '{"skin":1,"hairStyle":"bere","hairColor":2,"shirt":3,"glasses":false}' where id = '${U.ali}' returning id`, ONE);
await deny('öğrenci', 'karaktere bilinmeyen alan yazamaz', `update profiles set avatar = '{"skin":1,"script":"<b>x</b>"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'listede olmayan renk numarası yazamaz', `update profiles set avatar = '{"skin":10}' where id = '${U.ali}' returning id`);
await allow('öğrenci', 'karakter V3: yeni alanlar ve serbest renkler kaydedilir', `update profiles set avatar = '{"skin":"#A0522D","hairStyle":"dalgali","hairColor":12,"shirt":"#C6F432","glasses":true,"glassesType":"yuvarlak","glassesColor":4,"eyes":"uykulu","eyeColor":"#3E8E5A","mouth":"dil","blush":true,"top":"ceket","hatColor":"#1E3A8A","scarfColor":3,"headphoneColor":"#FFFFFF","bg":11}' where id = '${U.ali}' returning id`, ONE);
await allow('öğrenci', 'karakter V3: kel saç kaydedilir', `update profiles set avatar = '{"hairStyle":"kel"}' where id = '${U.ali}' returning id`, ONE);
await deny('öğrenci', 'renk olarak geçersiz metin yazamaz', `update profiles set avatar = '{"eyeColor":"red"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'renk olarak CSS/kod yazamaz', `update profiles set avatar = '{"shirt":"#FFF;background:url(x)"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'kısa hex renk yazamaz', `update profiles set avatar = '{"hatColor":"#FFF"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'negatif renk numarası yazamaz', `update profiles set avatar = '{"bg":-1}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'kesirli renk numarası yazamaz (hata vermeden reddedilir)', `update profiles set avatar = '{"eyeColor":1.5}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'tanımsız göz rengi numarası yazamaz', `update profiles set avatar = '{"eyeColor":8}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'allığa metin yazamaz', `update profiles set avatar = '{"blush":"evet"}' where id = '${U.ali}' returning id`);
{
  // Uygulamanın ürettiği her karakter veritabanı kuralından geçmeli (JS ↔ SQL eşliği)
  const av = await import('../../src/lib/avatar.ts');
  let ok = true, why = '';
  for (let k = 0; k < 60 && ok; k++) {
    const cfg = k === 0 ? av.normalizeAvatar({}) : av.randomAvatar();
    if (k % 3 === 1) { cfg.shirt = av.EXTRA_COLORS[k % av.EXTRA_COLORS.length]; cfg.eyeColor = av.EXTRA_COLORS[(k * 7) % av.EXTRA_COLORS.length]; }
    const json = JSON.stringify(av.normalizeAvatar(cfg)).replace(/'/g, "''");
    const r = await run(`update profiles set avatar = '${json}' where id = '${U.ali}' returning id`);
    if (!r.ok || r.rows.length !== 1) { ok = false; why = json + ' → ' + (r.error ?? 'satır yok'); }
  }
  check('öğrenci', 'uygulamanın ürettiği 60 rastgele karakter kurala uyar', ok, why);
}
await deny('öğrenci', 'tam sayı olmayan renk numarası yazamaz', `update profiles set avatar = '{"shirt":1.5}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'tanımsız saç modeli yazamaz', `update profiles set avatar = '{"hairStyle":"hack"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'açık/kapalı alana metin yazamaz', `update profiles set avatar = '{"scarf":"evet"}' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'karakter yerine dizi yazamaz', `update profiles set avatar = '[1,2,3]' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'çok büyük avatar verisi kabul edilmez', `update profiles set avatar = jsonb_build_object('x', repeat('a', 2000)) where id = '${U.ali}' returning id`);
await allow('öğrenci', 'mekana puan verebilir', `insert into reviews (user_id, venue_id, price, study, portion, vibe, comment) values ('${U.ali}', '${V2}', 5, 4, 3, 5, 'iyi') returning id`, ONE);
await deny('öğrenci', 'aynı mekana ikinci kez puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ali}', '${V2}', 1, 1, 1, 1) returning id`);
await deny('öğrenci', 'başkası adına puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ayse}', '${V2}', 1, 1, 1, 1) returning id`);
await deny('öğrenci', 'kapalı mekana puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ali}', '00000000-0000-4000-8000-0000000009ff', 1, 1, 1, 1) returning id`);
await deny('öğrenci', '1-5 dışında puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ali}', '${V1}', 9, 1, 1, 1) returning id`);
await allow('öğrenci', 'kendi puanını güncelleyebilir', `update reviews set price = 3 where user_id = '${U.ali}' and venue_id = '${V2}' returning id`, ONE);
await deny('öğrenci', 'yorumunu başka mekana taşıyamaz', `update reviews set venue_id = '${V1}' where user_id = '${U.ali}' returning id`);
await deny('öğrenci', 'başkasının yorumunu değiştiremez', `update reviews set price = 1 where user_id = '${U.ayse}' returning id`);
await allow('öğrenci', 'kendi yorumunu silebilir', `delete from reviews where user_id = '${U.ali}' and venue_id = '${V2}' returning id`, ONE);
await allow('öğrenci', 'silinen yorumu tekrar yazabilir', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.ali}', '${V2}', 5, 4, 3, 5) returning id`, ONE);
await deny('öğrenci', 'başkasının yorumunu silemez', `delete from reviews where user_id = '${U.ayse}' returning id`);
await allow('öğrenci', 'yorum tablosunda sadece kendi yorumunu görür', `select user_id from reviews`, (r) => r.rows.every((x) => x.user_id === U.ali));
await allow('öğrenci', 'yorum akışında kendi yorumu "is_mine"', `select is_mine from review_feed where venue_id = '${V2}'`, (r) => r.rows.length === 1 && r.rows[0].is_mine === true);
await allow('öğrenci', '"yorumlarım" görünümü sadece kendisini gösterir', `select * from my_reviews`, ONE);
await allow('öğrenci', 'kendi doğrulama durumunu öğrenir', `select am_i_verified() as v`, (r) => r.rows[0].v === true);
await deny('öğrenci', 'başkasının doğrulama durumunu sorgulayamaz', `select is_verified('${U.ayse}')`);
const red = await allow('öğrenci', 'aktif kampanya için kod alır', `select code from create_redemption('${C1}')`, ONE);
check('öğrenci', 'kod 6 karakter ve karışan harf/rakam (0, O, 1, I) içermez', /^[A-HJ-NP-Z2-9]{6}$/.test(red.rows?.[0]?.code ?? ''), red.rows?.[0]?.code ?? '');
await deny('öğrenci', 'kapalı mekanın kampanyası için kod alamaz', `select code from create_redemption('00000000-0000-4000-8000-0000000019fe')`);
await deny('öğrenci', 'bitmiş kampanyayı listede görmez', `select id from campaigns where id = '00000000-0000-4000-8000-0000000019ff'`);
await deny('öğrenci', 'kapalı mekanın kampanyasını görmez', `select id from campaigns where id = '00000000-0000-4000-8000-0000000019fe'`);
await deny('öğrenci', 'bitmiş kampanya için kod alamaz', `select code from create_redemption('00000000-0000-4000-8000-0000000019ff')`);
await allow('öğrenci', 'sadece kendi kodlarını görür', `select user_id from redemptions`, (r) => r.rows.length === 1 && r.rows[0].user_id === U.ali);
await deny('öğrenci', 'kod tablosuna elle kod ekleyemez', `insert into redemptions (campaign_id, user_id, code, expires_at) values ('${C1}', '${U.ali}', 'HACK01', now() + interval '1 year') returning id`);
await deny('öğrenci', 'kodunun süresini uzatamaz', `update redemptions set expires_at = now() + interval '1 year' returning id`);
await deny('öğrenci', 'mekan sahibi değilken kod kullanamaz', `select * from redeem_code('${red.rows?.[0]?.code ?? 'XXXXXX'}')`);
await deny('öğrenci', 'mekan kod görünümünde hiçbir şey görmez', `select * from venue_redemptions`);
await allow('öğrenci', 'favori ekleyebilir', `insert into favorites (user_id, venue_id) values ('${U.ali}', '${V1}') returning venue_id`, ONE);
await deny('öğrenci', 'başkası adına favori ekleyemez', `insert into favorites (user_id, venue_id) values ('${U.ayse}', '${V1}') returning venue_id`);
await deny('öğrenci', 'kampanya ekleyemez', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'x', 'x', now() + interval '1 day') returning id`);
await deny('öğrenci', 'mekan başvurularını okuyamaz', `select * from venue_applications`);
await deny('öğrenci', 'mekan sahibinin kimliğini okuyamaz', `select owner_id from venues`);
await deny('öğrenci', 'mekanı yoksa "mekanlarım" boş döner', `select * from my_venues()`);
await deny('öğrenci', 'favori sayısını göremez', `select venue_favorite_count('${V1}')`);
await deny('öğrenci', 'davet tablosunu okuyamaz', `select * from owner_invites`);
await deny('öğrenci', 'kendine mekan sahibi daveti yazamaz', `select admin_prepare_owner('${U.ali}', 'x@kafe.com', 'X')`);
await deny('öğrenci', 'admin mekan listesini çağıramaz', `select * from admin_venues()`);
await deny('öğrenci', 'yorum gizleyemez', `select admin_set_review_hidden((select id from reviews limit 1), true)`);
await deny('öğrenci', 'mekan ekleyemez', `insert into venues (name, category, district, lat, lng, price_level) values ('Sahte', 'kafe', 'Fatih', 41.0, 28.9, 1) returning id`);

// =====================================================================
// DOĞRULAMASI DOLMUŞ ÖĞRENCİ
// =====================================================================
await as('eski');
await deny('dolmuş', 'puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.eski}', '${V1}', 5, 5, 5, 5) returning id`);
await deny('dolmuş', 'kampanya kodu alamaz', `select code from create_redemption('${C1}')`);
await deny('dolmuş', 'şifreyle girip doğrulamayı yenileyemez', `select refresh_verification()`);
await as('eski', { amr: 'password' });
await deny('dolmuş', 'şifre oturumuyla yenileyemez', `select refresh_verification()`);
await as('eski', { amr: 'otp' });
await allow('dolmuş', 'okul mailine gelen kod/link ile yenileyebilir', `select refresh_verification() as t`, ONE);
await allow('dolmuş', 'yeniledikten sonra puan verebilir', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.eski}', '${V1}', 5, 5, 5, 5) returning id`, ONE);

// =====================================================================
// MEKAN SAHİBİ (Tepe Çay Ocağı)
// =====================================================================
await as('mekan');
const OK = (reason) => (r) => r.rows.length === 1 && r.rows[0].ok === (reason === 'OK') && r.rows[0].reason === reason;
await deny('mekan', 'mekan sahibi öğrenci sayılmaz: puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.mekan}', '${V2}', 5, 5, 5, 5) returning id`);
await deny('mekan', 'mekan sahibi kampanya kodu alamaz', `select code from create_redemption('${C2}')`);
await allow('mekan', '"mekanlarım" sadece kendi mekanını döner', `select id from my_venues()`, (r) => r.rows.length === 1 && r.rows[0].id === V1);
await allow('mekan', 'kendi mekanının favori sayısını görür', `select venue_favorite_count('${V1}') as n`, (r) => r.rows[0].n === 1);
await deny('mekan', 'başka mekanın favori sayısını göremez', `select venue_favorite_count('${V2}')`);
await allow('mekan', 'kendi mekanına kampanya ekleyebilir', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Yeni', '%10', now() + interval '7 days') returning id`, ONE);
await deny('mekan', 'başka mekana kampanya ekleyemez', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V2}', 'Hile', '%90', now() + interval '7 days') returning id`);
await deny('mekan', 'başka mekanın kampanyasını durduramaz', `update campaigns set is_active = false where venue_id = '${V2}' returning id`);
await deny('mekan', '90 günden uzun kampanya açamaz', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Uzun', '%5', now() + interval '120 days') returning id`);
await deny('mekan', 'geçmişte başlayan kampanya açamaz', `insert into campaigns (venue_id, title, discount_text, starts_at, ends_at) values ('${V1}', 'Eski', '%5', now() - interval '2 days', now() + interval '2 days') returning id`);
await deny('mekan', 'boş başlıklı kampanya açamaz', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', ' ', '%5', now() + interval '2 days') returning id`);
const c3 = await allow('mekan', 'üçüncü kampanyayı açabilir', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Üçüncü', '%15', now() + interval '3 days') returning id`, ONE);
const C3 = c3.rows?.[0]?.id;
await deny('mekan', 'aynı anda 4. kampanyayı açamaz', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Dördüncü', '%20', now() + interval '3 days') returning id`);
await deny('mekan', 'başlamış kampanyanın indirimini değiştiremez', `update campaigns set discount_text = '%90' where id = '${C1}' returning id`);
await deny('mekan', 'kampanyayı başka mekana taşıyamaz', `update campaigns set venue_id = '${V2}' where id = '${C3}' returning id`);
await deny('mekan', 'kampanya silemez (kod geçmişi korunur)', `delete from campaigns where id = '${C3}' returning id`);
await allow('mekan', 'kampanyanın bitişini uzatabilir', `update campaigns set ends_at = now() + interval '10 days' where id = '${C3}' returning id`, ONE);

const used = await allow('mekan', 'öğrencinin kodunu kullanabilir', `select * from redeem_code('${red.rows?.[0]?.code ?? 'XXXXXX'}')`, OK('OK'));
check('mekan', 'kod kullanınca öğrencinin kimliği dönmez', used.ok && used.rows[0] && !('user_id' in used.rows[0]), JSON.stringify(used.rows?.[0] ?? {}));
await allow('mekan', 'aynı kod ikinci kez "kullanılmış" der', `select * from redeem_code('${red.rows?.[0]?.code ?? 'XXXXXX'}')`, OK('USED'));
await allow('mekan', 'olmayan kod "bulunamadı" der', `select * from redeem_code('ZZZZZZ')`, OK('NOT_FOUND'));
await allow('mekan', 'eksik kod "biçim hatası" der', `select * from redeem_code('AB')`, OK('FORMAT'));
// Başka mekanın kodu: Ali, V2 kampanyası için kod alır
await as('ali');
const otherCode = (await run(`select code from create_redemption('${C2}')`)).rows?.[0]?.code;
const c3code = (await run(`select code from create_redemption('${C3}')`)).rows?.[0]?.code;
const c1code = (await run(`select code from create_redemption('${C1}')`)).rows?.[0]?.code;
await as('mekan');
await allow('mekan', 'başka mekanın kodunu kullanamaz', `select * from redeem_code('${otherCode}')`, OK('NOT_FOUND'));
await allow('mekan', 'durdurulabilir', `update campaigns set is_active = false where id = '${C3}' returning id`, ONE);
await allow('mekan', 'durdurulan kampanyanın kodu kabul edilmez', `select * from redeem_code('${c3code}')`, OK('STOPPED'));
await allow('mekan', 'durdurulan kampanya yeniden başlatılabilir', `update campaigns set is_active = true where id = '${C3}' returning id`, ONE);
await allow('mekan', 'QR biçimi ve küçük harf kabul edilir', `select * from redeem_code('ugrak:${(c3code ?? '').toLowerCase()}')`, OK('OK'));
await allow('mekan', 'kendi mekanının kod kullanımlarını görür', `select * from venue_redemptions where used_at is not null`, (r) => r.rows.length === 2);
await deny('mekan', 'kod kullanımlarında öğrenci kimliği yok', `select user_id from venue_redemptions`);
await deny('mekan', 'kod tablosunu doğrudan okuyamaz (öğrenci kimliği)', `select * from redemptions`);
await deny('mekan', 'deneme kayıtlarını okuyamaz', `select * from redeem_attempts`);
await deny('mekan', 'öğrenci profillerini okuyamaz', `select * from profiles where id <> '${U.mekan}'`);
await deny('mekan', 'mekan bilgisini kendisi değiştiremez (admin onayı)', `update venues set name = 'x' where id = '${V1}' returning id`);
await deny('mekan', 'mekan başvurularını göremez', `select * from venue_applications`);
await deny('mekan', 'yorum gizleyemez', `select admin_set_review_hidden((select id from review_feed limit 1), true)`);
for (let i = 0; i < 20; i++) await run(`select * from redeem_code('QQQQQ${i % 10}')`);
await allow('mekan', '20 hatalı denemeden sonra doğru kod da bekletilir', `select * from redeem_code('${c1code}')`, OK('LIMIT'));

// =====================================================================
// ADMİN
// =====================================================================
await as('admin');
await allow('admin', 'mekan başvurularını görür', `select * from venue_applications`, SOME);
await allow('admin', 'başvuru durumunu güncelleyebilir', `update venue_applications set status = 'gorusuldu' returning id`, SOME);
await allow('admin', 'kapalı mekanları da görür', `select id from venues where is_active = false`, ONE);
await allow('admin', 'kampüs ekleyebilir', `insert into campuses (university_id, name, lat, lng) values (3, 'Kuzey Kampüs', 41.086, 29.050) returning id`, ONE);
await allow('admin', 'yorumları denetim için görebilir', `select id from reviews`, (r) => r.rows.length >= 3);
await deny('admin', 'başvuruyu mekan açmadan "onaylandı" yapamaz', `update venue_applications set status = 'onaylandi' returning id`);
await allow('admin', 'başvuruya not yazabilir', `update venue_applications set admin_note = 'Telefonla görüşüldü' returning id`, SOME);
await allow('admin', 'tüm mekanları sahip bilgisiyle görür', `select * from admin_venues()`, (r) => r.rows.length === 13 && r.rows.some((x) => x.owner_email === 'mekan@istanbularel.edu.tr'));
await allow('admin', 'mekan bilgisini düzenleyebilir', `update venues set description = 'Güncel' where id = '${V2}' returning id`, ONE);
await deny('admin', 'mekan sahibini doğrudan değiştiremez (sunucu fonksiyonu atar)', `update venues set owner_id = '${U.admin}' where id = '${V2}' returning id`);
await deny('admin', 'mekan silemez (kapatır)', `delete from venues where id = '${V2}' returning id`);
await deny('admin', 'İstanbul dışı koordinatla mekan ekleyemez', `insert into venues (name, category, district, lat, lng, price_level) values ('Ankara Kafe', 'kafe', 'Çankaya', 39.9, 32.8, 1) returning id`);
await deny('admin', 'mekan sahibi davetini kendi oturumuyla yazamaz', `select admin_prepare_owner('${U.admin}', 'x@kafe.com', 'X')`);
const ayseReview = (await run(`select id from reviews where user_id = '${U.ayse}'`)).rows[0]?.id;
await allow('admin', 'yorumu gizleyebilir', `select admin_set_review_hidden('${ayseReview}', true)`, ONE);
await allow('admin', 'gizli yorumları listeler', `select * from admin_reviews(true, 50)`, (r) => r.rows.length === 1 && r.rows[0].display_name === 'Ayşe');
await as('anon');
await deny('misafir', 'gizlenen yorum akışta görünmez', `select * from review_feed where comment = 'Ayşe yorumu'`);
await as('admin');
await allow('admin', 'gizlenen yorumu geri açabilir', `select admin_set_review_hidden('${ayseReview}', false)`, ONE);

// =====================================================================
// SUNUCU FONKSİYONU (Edge Function = service_role) ve KAYIT TETİKLEYİCİSİ
// =====================================================================
const APP = (await (async () => { await db.exec('reset role'); return db.query(`select id from venue_applications limit 1`); })()).rows[0].id;
const OWN2 = '66666666-6666-4666-8666-666666666666';
const VENUE_DATA = JSON.stringify({ name: 'Yeni Kafe', category: 'kafe', district: 'Büyükçekmece', address: 'Tepekent', lat: 41.06, lng: 28.59, price_level: 1 });
await as('service');
await deny('sunucu', 'admin olmayan adına davet yazamaz', `select admin_prepare_owner('${U.ali}', 'sahip@kafe.com', 'Veli')`);
await deny('sunucu', 'öğrenci e-postası mekan sahibi yapılamaz', `select admin_prepare_owner('${U.admin}', 'ALI@istanbularel.edu.tr', 'Ali')`);
await deny('sunucu', 'geçersiz e-posta reddedilir', `select admin_prepare_owner('${U.admin}', 'kafe.com', 'Veli')`);
await allow('sunucu', 'admin adına davet yazar', `select admin_prepare_owner('${U.admin}', ' Sahip@Kafe.com ', 'Veli Usta') as id`, (r) => r.rows[0].id === null);
await db.exec('reset role');
await deny('kayıt', 'davetsiz .edu dışı adresle hesap açılamaz', `insert into auth.users (email) values ('baska@kafe.com') returning id`);
await allow('kayıt', 'davetli adresle mekan sahibi hesabı açılır', `insert into auth.users (id, email, email_confirmed_at) values ('${OWN2}', 'sahip@kafe.com', now()) returning id`, ONE);
await allow('kayıt', 'yeni hesap mekan sahibi, öğrenci değil', `select role, verified_at, university_id from profiles where id = '${OWN2}'`, (r) => r.rows[0]?.role === 'venue_owner' && r.rows[0].verified_at === null && r.rows[0].university_id === null);
await deny('kayıt', 'davet tek kullanımlık', `insert into auth.users (email) values ('sahip@kafe.com') returning id`);
await db.exec(`update auth.users set email_confirmed_at = now() + interval '1 second' where id = '${OWN2}'`);
await allow('kayıt', 'şifre linkiyle e-posta doğrulansa da öğrenci olmaz', `select verified_at from profiles where id = '${OWN2}'`, (r) => r.rows[0].verified_at === null);
await as('service');
await allow('sunucu', 'davet süresi dolunca da reddedilir (hazırlık)', `select admin_prepare_owner('${U.admin}', 'gec@kafe.com', 'Geç') as id`, ONE);
await db.exec(`reset role; update owner_invites set expires_at = now() - interval '1 minute' where email = 'gec@kafe.com'`);
await deny('kayıt', 'süresi dolmuş davetle hesap açılamaz', `insert into auth.users (email) values ('gec@kafe.com') returning id`);
await as('service');
await allow('sunucu', 'mevcut mekan sahibi için yeni davet yazılmaz', `select admin_prepare_owner('${U.admin}', 'sahip@kafe.com', 'Veli') as id`, (r) => r.rows[0].id === OWN2);
await deny('sunucu', 'öğrenciye mekan atanamaz', `select admin_attach_venue('${U.admin}', '${U.ali}', '${APP}', null, '${VENUE_DATA}')`);
await deny('sunucu', 'İstanbul dışı koordinatla mekan açılamaz', `select admin_attach_venue('${U.admin}', '${OWN2}', '${APP}', null, '${JSON.stringify({ name: 'Uzak', category: 'kafe', district: 'Çankaya', lat: 39.9, lng: 32.8, price_level: 1 })}')`);
const newVenue = await allow('sunucu', 'başvuruyu onaylayıp mekanı açar', `select admin_attach_venue('${U.admin}', '${OWN2}', '${APP}', null, '${VENUE_DATA}') as id`, ONE);
await deny('sunucu', 'aynı başvuru ikinci kez onaylanamaz', `select admin_attach_venue('${U.admin}', '${OWN2}', '${APP}', null, '${VENUE_DATA}')`);
await db.exec('reset role');
await allow('sunucu', 'başvuru "onaylandı" ve mekana bağlı', `select status, venue_id, decided_by from venue_applications where id = '${APP}'`, (r) => r.rows[0].status === 'onaylandi' && r.rows[0].venue_id === newVenue.rows?.[0]?.id && r.rows[0].decided_by === U.admin);
await as('admin');
await deny('admin', 'onaylanan başvuru geri alınamaz', `update venue_applications set status = 'reddedildi' where id = '${APP}' returning id`);
await as(OWN2);
await allow('yeni mekan', 'yeni sahip kendi mekanını görür', `select name from my_venues()`, (r) => r.rows.length === 1 && r.rows[0].name === 'Yeni Kafe');
await allow('yeni mekan', 'ilk kampanyasını açabilir', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${newVenue.rows?.[0]?.id}', 'Açılış', '%25', now() + interval '14 days') returning id`, ONE);
await deny('yeni mekan', 'puan veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${OWN2}', '${V1}', 5, 5, 5, 5) returning id`);
await as('admin');
await allow('admin', 'mekanın sahibini kaldırabilir', `select admin_detach_owner('${newVenue.rows?.[0]?.id}')`, ONE);
await as(OWN2);
await deny('yeni mekan', 'sahibi kaldırılınca mekanını göremez', `select * from my_venues()`);

// =====================================================================
// HESAP SİLME: kod kayıtları kimliksiz kalır (04_hardening)
// =====================================================================
const DENIZ = '77777777-7777-4777-8777-777777777777';
await db.exec(`reset role; delete from redeem_attempts;
  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
    values ('${DENIZ}', 'deniz@itu.edu.tr', '{"display_name":"Deniz","kvkk_accepted":"true"}', now());`);
await as(DENIZ);
const dUnused = (await run(`select id, code from create_redemption('${C1}')`)).rows?.[0];
const dUsed = (await run(`select id, code from create_redemption('${C3}')`)).rows?.[0];
await as('mekan');
await allow('mekan', 'silinecek öğrencinin bir kodunu kullanır', `select * from redeem_code('${dUsed?.code}')`, OK('OK'));
await db.exec(`reset role; delete from auth.users where id = '${DENIZ}'`);
await allow('hesap silme', 'profil silinir', `select id from profiles where id = '${DENIZ}'`, (r) => r.rows.length === 0);
await allow('hesap silme', 'kod kayıtları silinmez, kimliği boşalır', `select user_id from redemptions where id in ('${dUnused?.id}', '${dUsed?.id}')`, (r) => r.rows.length === 2 && r.rows.every((x) => x.user_id === null));
await allow('hesap silme', 'kullanılmamış kodu hemen geçersiz olur', `select expires_at <= now() as gecti from redemptions where id = '${dUnused?.id}'`, (r) => r.rows[0]?.gecti === true);
await allow('hesap silme', 'kullanılmış kodun kullanım zamanı korunur', `select used_at from redemptions where id = '${dUsed?.id}'`, (r) => r.rows[0]?.used_at !== null);
await as('mekan');
await allow('mekan', 'silinen hesabın kodları istatistikte kalır', `select id from venue_redemptions where id in ('${dUnused?.id}', '${dUsed?.id}')`, (r) => r.rows.length === 2);
await allow('mekan', 'silinen hesabın kullanılmamış kodu kasada kabul edilmez', `select * from redeem_code('${dUnused?.code}')`, OK('EXPIRED'));
await as('ali');
await deny('öğrenci', 'kimliksiz kod kayıtlarını göremez', `select * from redemptions where user_id is null`);
await as('anon');
await deny('misafir', 'kimliksiz kod kayıtlarını göremez', `select * from redemptions`);

// =====================================================================
// ŞİKAYET / BİLDİRİM (06_reports)
// =====================================================================
const S = {
  can: '88888888-8888-4888-8888-888888888881',
  ece: '88888888-8888-4888-8888-888888888882',
  efe: '88888888-8888-4888-8888-888888888883',
};
await db.exec(`reset role;
  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
    ('${S.can}', 'can@itu.edu.tr', '{"display_name":"Can","kvkk_accepted":"true"}', now()),
    ('${S.ece}', 'ece@itu.edu.tr', '{"display_name":"Ece","kvkk_accepted":"true"}', now()),
    ('${S.efe}', 'efe@itu.edu.tr', '{"display_name":"Efe","kvkk_accepted":"true"}', now());
  insert into public.reviews (user_id, venue_id, price, study, portion, vibe, comment)
    values ('${U.ali}', '${V2}', 1, 1, 1, 1, 'Kötü yorum')
    on conflict (user_id, venue_id) do update set comment = 'Kötü yorum';
  update public.profiles set verified_at = now() - interval '13 months' where id = '${U.eski}';`);
const statsBefore = (await db.query(`select review_count from venue_stats where venue_id = '${V2}'`)).rows[0].review_count;
const RV = (await db.query(`select id from reviews where user_id = '${U.ali}' and venue_id = '${V2}'`)).rows[0].id;
const reportRV = (reason = 'hakaret', note = null) => `select report_review('${RV}', '${reason}', ${note === null ? 'null' : `'${note}'`})`;
const visibleRV = `select id from review_feed where id = '${RV}'`;

await as('anon');
await deny('misafir', 'yorum şikayet edemez', reportRV());
await deny('misafir', 'mekan bildiremez', `select report_venue('${V1}', 'kapandi', null)`);
await deny('misafir', 'şikayet tablosunu okuyamaz', `select * from reports`);
await as('eski');
await deny('öğrenci', 'doğrulaması dolmuşsa şikayet edemez', reportRV());
await as('mekan');
await deny('mekan', 'mekan sahibi şikayet edemez (sadece öğrenci)', reportRV());
await as('ali');
await deny('öğrenci', 'kendi yorumunu şikayet edemez', reportRV());
await as('ayse');
await deny('öğrenci', 'tanımsız neden kabul edilmez', reportRV('hack'));
await deny('öğrenci', '"diğer" seçince açıklama zorunlu', reportRV('diger'));
await deny('öğrenci', '300 karakterden uzun açıklama kabul edilmez', reportRV('spam', 'x'.repeat(301)));
await allow('öğrenci', 'başkasının yorumunu şikayet eder', reportRV('hakaret', 'küfür var'));
await deny('öğrenci', 'aynı yorumu ikinci kez şikayet edemez', reportRV('spam'));
await allow('öğrenci', 'şikayet ettiğini yorum akışında görür', `select reported_by_me from review_feed where id = '${RV}'`, (r) => r.rows[0]?.reported_by_me === true);
await deny('öğrenci', 'şikayet tablosunu doğrudan okuyamaz', `select * from reports`);
await deny('öğrenci', 'şikayet tablosuna doğrudan yazamaz', `insert into reports (reporter_id, kind, review_id, reason) values ('${U.ayse}', 'review', '${RV}', 'spam') returning id`);
await deny('öğrenci', 'admin listesini göremez', `select * from admin_reports(true)`);
await deny('öğrenci', 'şikayete karar veremez', `select admin_resolve_reports('review', '${RV}', 'gizle')`);
await as('ali');
await allow('öğrenci', 'yazar kimin şikayet ettiğini göremez (sadece kendi işareti)', `select reported_by_me from review_feed where id = '${RV}'`, (r) => r.rows[0]?.reported_by_me === false);
await as('anon');
await allow('misafir', 'yorum akışında şikayet işareti hep kapalı', `select reported_by_me from review_feed where id = '${RV}'`, (r) => r.rows[0]?.reported_by_me === false);
await as(S.can);
await allow('öğrenci', '2. şikayet', reportRV('spam'));
await allow('öğrenci', '2 şikayette yorum hâlâ görünür', visibleRV, ONE);
await as(S.ece);
await allow('öğrenci', '3. şikayet', reportRV('diger', 'Mekanla ilgisi yok'));
await as('anon');
await deny('misafir', '3 farklı şikayette yorum otomatik gizlenir', visibleRV);
await allow('misafir', 'gizlenen yorum ortalamaya katılmaz', `select review_count from venue_stats where venue_id = '${V2}'`, (r) => r.rows[0]?.review_count === statsBefore - 1);
await as('ali');
await allow('öğrenci', 'yazar kendi yorumunu "gizli" olarak görür', `select is_hidden from my_reviews where id = '${RV}'`, (r) => r.rows[0]?.is_hidden === true);
await as('admin');
await allow('admin', 'şikayetleri hedefe göre gruplu görür', `select * from admin_reports(true) where target_id = '${RV}'`, (r) => r.rows[0]?.open_count === 3 && r.rows[0]?.hidden_reason === 'sikayet' && r.rows[0]?.notes.length === 2);
await deny('admin', 'tanımsız işlem kabul edilmez', `select admin_resolve_reports('review', '${RV}', 'sil')`);
await allow('admin', '"sorun yok" der', `select admin_resolve_reports('review', '${RV}', 'sorun_yok')`);
await allow('admin', 'açık şikayet kalmaz', `select * from admin_reports(true) where target_id = '${RV}'`, (r) => r.rows.length === 0);
await as('anon');
await allow('misafir', '"sorun yok" sonrası yorum geri görünür', visibleRV, ONE);
await as(S.efe);
await allow('öğrenci', 'admin onayından sonra yeni şikayet admine düşer', reportRV('spam'));
await as('anon');
await allow('misafir', 'onaylanan yorum tek şikayetle tekrar gizlenmez', visibleRV, ONE);
await as('ali');
await allow('öğrenci', 'yazar yorumunu değiştirir', `update reviews set comment = 'Değişmiş yorum' where id = '${RV}' returning id`, ONE);
await deny('öğrenci', 'yazar gizleme / onay alanlarını değiştiremez', `update reviews set hidden_at = null, reports_cleared_at = now() where id = '${RV}' returning id`);
await db.exec('reset role');
await allow('şema', 'yorum değişince admin onayı düşer', `select reports_cleared_at from reviews where id = '${RV}'`, (r) => r.rows[0]?.reports_cleared_at === null);
await as('admin');
await allow('admin', 'yorumu şikayetten gizler', `select admin_resolve_reports('review', '${RV}', 'gizle')`);
await as('anon');
await deny('misafir', 'admin gizlediği yorumu göremez', visibleRV);
await as('ayse');
await deny('öğrenci', 'gizli yorumu şikayet edemez', reportRV('spam'));
await as('admin');
await allow('admin', 'Yorumlar sekmesinden geri açar', `select admin_set_review_hidden('${RV}', false)`);
await allow('admin', 'geri açınca açık şikayet kalmaz', `select * from admin_reports(true) where target_id = '${RV}'`, (r) => r.rows.length === 0);
await allow('admin', 'geçmiş şikayetler kapalılarda görünür', `select total_count from admin_reports(false) where target_id = '${RV}'`, (r) => r.rows[0]?.total_count === 4);

// Mekan bildirimi
await as('ayse');
await deny('öğrenci', 'kapalı mekanı bildiremez', `select report_venue('00000000-0000-4000-8000-0000000009ff', 'kapandi', null)`);
await deny('öğrenci', 'yorum nedeni mekan için geçmez', `select report_venue('${V1}', 'hakaret', null)`);
await allow('öğrenci', 'mekan bilgisi yanlış diye bildirir', `select report_venue('${V1}', 'konum', 'Adres yanlış')`);
await deny('öğrenci', 'aynı mekan için ikinci açık bildirim olmaz', `select report_venue('${V1}', 'bilgi', null)`);
await as('mekan');
await deny('mekan', 'kendi mekanının bildirimlerini göremez', `select * from admin_reports(true)`);
await as('admin');
await deny('admin', 'mekana yorum işlemi uygulanamaz', `select admin_resolve_reports('venue', '${V1}', 'gizle')`);
await allow('admin', 'mekan bildirimini görür', `select * from admin_reports(true) where kind = 'venue' and target_id = '${V1}'`, (r) => r.rows[0]?.venue_name && r.rows[0]?.reasons.includes('konum'));
await allow('admin', 'mekan bildirimi "ilgilenildi"', `select admin_resolve_reports('venue', '${V1}', 'ilgilenildi')`);
await as('ayse');
await allow('öğrenci', 'çözülen bildirimden sonra yeniden bildirebilir', `select report_venue('${V1}', 'bilgi', null)`);

// Günlük sınır
await db.exec(`reset role;
  insert into reports (reporter_id, kind, venue_id, reason, status)
  select '${S.can}', 'venue', '${V2}', 'bilgi', 'red' from generate_series(1, 9);`);
await as(S.can);
await deny('öğrenci', 'günde 10 bildirimden fazlası engellenir', `select report_venue('${V1}', 'bilgi', null)`);

// Hesap silme: şikayet kalır, şikayet eden kimliksiz olur
await db.exec(`reset role; delete from auth.users where id = '${S.ece}'`);
await allow('hesap silme', 'silinen hesabın şikayeti kimliksiz kalır', `select reporter_id from reports where review_id = '${RV}' and reason = 'diger'`, (r) => r.rows.length === 1 && r.rows[0].reporter_id === null);

// =====================================================================
// DOĞRULAMA HATIRLATMASI (07_verification_reminders)
// =====================================================================
const H = {
  vakti: '99999999-9999-4999-8999-999999999991',   // 10 gün kaldı → mail
  erken: '99999999-9999-4999-8999-999999999992',   // 65 gün kaldı → henüz değil
  bitmis: '99999999-9999-4999-8999-999999999993',  // süresi bitmiş → hayır
  gonderildi: '99999999-9999-4999-8999-999999999994', // bu dönem zaten gitti → hayır
  gecenDonem: '99999999-9999-4999-8999-999999999995', // geçen dönem gitti, yeniden doğruladı → mail
  mekan: '99999999-9999-4999-8999-999999999996',   // mekan hesabı → hayır
  admin: '99999999-9999-4999-8999-999999999997',   // admin → hayır
};
await db.exec(`reset role;
  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
  select v.id::uuid, v.email, '{"display_name":"Hatırlatma","kvkk_accepted":"true"}', now()
  from (values
    ('${H.vakti}', 'vakti@itu.edu.tr'), ('${H.erken}', 'erken@itu.edu.tr'), ('${H.bitmis}', 'bitmis@itu.edu.tr'),
    ('${H.gonderildi}', 'gonderildi@itu.edu.tr'), ('${H.gecenDonem}', 'gecen@itu.edu.tr'),
    ('${H.mekan}', 'mekan2@itu.edu.tr'), ('${H.admin}', 'admin2@itu.edu.tr')
  ) v(id, email);
  update profiles set verified_at = now() - interval '1 year' + interval '10 days' where id in ('${H.vakti}', '${H.gonderildi}', '${H.gecenDonem}', '${H.mekan}', '${H.admin}');
  update profiles set verified_at = now() - interval '300 days' where id = '${H.erken}';
  update profiles set verified_at = now() - interval '400 days' where id = '${H.bitmis}';
  update profiles set verify_reminder_sent_at = now() - interval '1 day' where id = '${H.gonderildi}';
  update profiles set verify_reminder_sent_at = now() - interval '1 year' - interval '5 days' where id = '${H.gecenDonem}';
  update profiles set role = 'venue_owner' where id = '${H.mekan}';
  update profiles set role = 'admin' where id = '${H.admin}';
  update profiles set verify_reminder_sent_at = now() where verify_reminder_sent_at is null and id not in (${Object.values(H).map((x) => `'${x}'`).join(',')});`);
const claimed = (r) => r.rows.map((x) => x.id).sort().join(',');

await as('anon');
await deny('misafir', 'hatırlatma listesini alamaz (başkalarının e-postası)', `select * from claim_verification_reminders(50)`);
await deny('misafir', 'hatırlatma işaretini değiştiremez', `select release_verification_reminder('${H.vakti}')`);
await as('ali');
await deny('öğrenci', 'hatırlatma listesini alamaz', `select * from claim_verification_reminders(50)`);
await deny('öğrenci', 'hatırlatma işaretini değiştiremez', `select release_verification_reminder('${U.ali}')`);
await deny('öğrenci', 'kendi hatırlatma tarihini elle yazamaz', `update profiles set verify_reminder_sent_at = null where id = '${U.ali}' returning id`);
await as('mekan');
await deny('mekan', 'hatırlatma listesini alamaz', `select * from claim_verification_reminders(50)`);
await as('admin');
await deny('admin', 'hatırlatma listesini uygulamadan alamaz (sadece sunucu)', `select * from claim_verification_reminders(50)`);
await as('service');
await allow('sunucu', 'sınır 1 iken tek kişi alır', `select * from claim_verification_reminders(0)`, (r) => r.rows.length === 1);
await db.exec(`reset role; update profiles set verify_reminder_sent_at = null where id in ('${H.vakti}'); update profiles set verify_reminder_sent_at = now() - interval '1 year' - interval '5 days' where id = '${H.gecenDonem}';`);
await as('service');
await allow('sunucu', 'sadece süresi 14 gün içinde bitecek öğrencileri alır', `select * from claim_verification_reminders(50)`,
  (r) => claimed(r) === [H.vakti, H.gecenDonem].sort().join(',') && r.rows.every((x) => x.email && x.expires_at));
await allow('sunucu', 'aynı öğrenciyi ikinci kez almaz', `select * from claim_verification_reminders(50)`, (r) => r.rows.length === 0);
await allow('sunucu', 'mail gidemezse işareti geri alır', `select release_verification_reminder('${H.vakti}')`);
await allow('sunucu', 'geri alınan ertesi çalıştırmada yine alınır', `select * from claim_verification_reminders(50)`, (r) => claimed(r) === H.vakti);
await db.exec(`reset role; update profiles set verified_at = now() where id = '${H.vakti}'`);
await allow('şema', 'yeniden doğrulayan öğrenci 1 yıl boyunca hatırlatma almaz', `select * from claim_verification_reminders(50)`, (r) => r.rows.length === 0);
// Bir yıl sonrasını taklit et: son mail, son doğrulamadan önce gitmiş olur
await db.exec(`reset role; update profiles set verified_at = now() - interval '1 year' + interval '3 days', verify_reminder_sent_at = now() - interval '1 year' - interval '10 days' where id = '${H.vakti}'`);
await as('service');
await allow('sunucu', 'yeni dönemin sonunda tekrar hatırlatılır', `select * from claim_verification_reminders(50)`, (r) => claimed(r) === H.vakti);
await db.exec('reset role');

// =====================================================================
// ÇALIŞMA SAATLERİ (10_opening_hours)
// =====================================================================
const okHours = `'{"pzt":["09:00","23:00"],"sal":["18:00","02:00"],"car":null,"per":["00:00","24:00"]}'`;
const setH = (venue, h) => `select set_venue_hours('${venue}', ${h}::jsonb)`;
await as('anon');
await allow('misafir', 'mekan saatlerini görür', `select hours from venues where id = '${V1}'`, (r) => r.rows[0]?.hours?.pzt?.[0] === '07:30');
await deny('misafir', 'saat değiştiremez', setH(V1, okHours));
await as('ali');
await deny('öğrenci', 'saat değiştiremez (fonksiyon)', setH(V1, okHours));
await deny('öğrenci', 'saat değiştiremez (doğrudan)', `update venues set hours = ${okHours}::jsonb where id = '${V1}' returning id`);
await as('mekan');
await allow('mekan', 'kendi mekanının saatlerini değiştirir', setH(V1, okHours));
await allow('mekan', 'panel listesinde saatleri görür', `select hours from my_venues()`, (r) => r.rows[0]?.hours?.sal?.[1] === '02:00');
await deny('mekan', 'başka mekanın saatlerini değiştiremez', setH(V2, okHours));
await deny('mekan', 'saat dışında mekan bilgisi değiştiremez', `update venues set name = 'Yeni ad' where id = '${V1}' returning id`);
for (const [why, h] of [
  ['tek haneli saat', `'{"pzt":["9:00","23:00"]}'`],
  ['bilinmeyen gün', `'{"monday":["09:00","23:00"]}'`],
  ['açılış = kapanış', `'{"pzt":["10:00","10:00"]}'`],
  ['açılış 24:00', `'{"pzt":["24:00","02:00"]}'`],
  ['geçersiz dakika', `'{"pzt":["09:60","23:00"]}'`],
  ['üç değer', `'{"pzt":["09:00","12:00","23:00"]}'`],
  ['metin değer', `'{"pzt":"09:00-23:00"}'`],
  ['sayı değer', `'{"pzt":[900,2300]}'`],
  ['dizi kök', `'[["09:00","23:00"]]'`],
]) await deny('mekan', `geçersiz saat kabul edilmez (${why})`, setH(V1, h));
await allow('mekan', 'saat bilgisini kaldırabilir', `select set_venue_hours('${V1}', null)`);
await as('admin');
await allow('admin', 'her mekanın saatini değiştirir', setH(V2, okHours));
await allow('admin', 'admin listesinde saatleri görür', `select hours from admin_venues() where id = '${V2}'`, (r) => r.rows[0]?.hours?.per?.[1] === '24:00');

// =====================================================================
// ÖĞRENCİ ETİKETLERİ (11_review_tags)
// =====================================================================
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where user_id = '${U.ali}' and venue_id = '${V2}'`);
await as('ali');
await allow('öğrenci', 'kendi yorumuna etiket ekler', `update reviews set tags = array['priz','sessiz','priz'] where user_id = '${U.ali}' and venue_id = '${V2}' returning tags`,
  (r) => JSON.stringify(r.rows[0]?.tags) === '["priz","sessiz"]');
await deny('öğrenci', 'listede olmayan etiket yazamaz', `update reviews set tags = array['berbat'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await deny('öğrenci', '5ten fazla etiket yazamaz', `update reviews set tags = array['priz','wifi','sessiz','grup','gece','hizli'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await deny('öğrenci', 'başkasının yorumuna etiket yazamaz', `update reviews set tags = array['priz'] where user_id <> '${U.ali}' returning id`);
await allow('öğrenci', 'yorum akışında etiketleri görür', `select tags from review_feed where venue_id = '${V2}' and is_mine`, (r) => r.rows[0]?.tags?.includes('sessiz'));
await allow('öğrenci', 'olumsuz etiket ekler', `update reviews set tags = array['gurultulu','pahali','priz'] where user_id = '${U.ali}' and venue_id = '${V2}' returning tags`,
  (r) => JSON.stringify(r.rows[0]?.tags) === '["gurultulu","pahali","priz"]');
for (const [a, b] of [['sessiz', 'gurultulu'], ['priz', 'prizyok'], ['wifi', 'wifizayif'], ['hizli', 'yavas']])
  await deny('öğrenci', `zıt etiketler birlikte seçilemez (${a} + ${b})`, `update reviews set tags = array['${a}','${b}'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await deny('öğrenci', 'olumlu + olumsuz toplam 5ten fazla olamaz', `update reviews set tags = array['priz','wifi','grup','pahali','kalabalik','yavas'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await allow('öğrenci', 'etiketleri eski hâline döndürür', `update reviews set tags = array['priz','sessiz'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`, ONE);
await as('anon');
await allow('misafir', 'mekan etiket sayılarını görür (kimliksiz toplam)', `select tag_counts from venue_stats where venue_id = '${V2}'`, (r) => r.rows[0]?.tag_counts?.priz >= 1);
await db.exec(`reset role; update reviews set hidden_at = now(), hidden_reason = 'admin' where user_id = '${U.ali}' and venue_id = '${V2}'`);
await allow('misafir', 'gizlenen yorumun etiketleri sayılmaz', `select tag_counts from venue_stats where venue_id = '${V2}'`, (r) => !r.rows[0]?.tag_counts?.sessiz);
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where user_id = '${U.ali}' and venue_id = '${V2}'`);

// =====================================================================
// FAYDALI OYU (12_helpful_votes)
// =====================================================================
const RV2 = (await db.query(`select id from reviews where user_id = '${U.ali}' and venue_id = '${V2}'`)).rows[0].id;
const vote = (on) => `select vote_review('${RV2}', ${on}) as n`;
const helpful = `select helpful_count, voted_by_me from review_feed where id = '${RV2}'`;
await as('anon');
await deny('misafir', 'oy veremez', vote(true));
await deny('misafir', 'oy tablosunu okuyamaz', `select * from review_votes`);
await as('eski');
await deny('öğrenci', 'doğrulaması dolmuşsa oy veremez', vote(true));
await as('mekan');
await deny('mekan', 'mekan sahibi oy veremez', vote(true));
await as('ali');
await deny('öğrenci', 'kendi yorumuna oy veremez', vote(true));
await as('ayse');
await allow('öğrenci', 'başkasının yorumunu faydalı bulur', vote(true), (r) => r.rows[0]?.n === 1);
await allow('öğrenci', 'ikinci kez basınca sayı artmaz', vote(true), (r) => r.rows[0]?.n === 1);
await allow('öğrenci', 'kendi oyunu görür', helpful, (r) => r.rows[0]?.helpful_count === 1 && r.rows[0]?.voted_by_me === true);
await deny('öğrenci', 'oy tablosunu doğrudan okuyamaz', `select * from review_votes`);
await deny('öğrenci', 'oy tablosuna doğrudan yazamaz', `insert into review_votes (review_id, user_id) values ('${RV2}', '${U.ayse}') returning review_id`);
await as(S.can);
await allow('öğrenci', 'ikinci öğrenci oy verir', vote(true), (r) => r.rows[0]?.n === 2);
await as('ali');
await allow('öğrenci', 'yazar toplamı görür, kimin verdiğini göremez', helpful, (r) => r.rows[0]?.helpful_count === 2 && r.rows[0]?.voted_by_me === false);
await as('ayse');
await allow('öğrenci', 'oyunu geri alır', vote(false), (r) => r.rows[0]?.n === 1);
await db.exec(`reset role; update reviews set hidden_at = now(), hidden_reason = 'admin' where id = '${RV2}'`);
await as(S.can);
await deny('öğrenci', 'gizli yoruma oy veremez', vote(true));
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where id = '${RV2}'`);
await db.exec(`reset role; delete from auth.users where id = '${S.can}'`);
await allow('hesap silme', 'silinen hesabın oyları da silinir', `select count(*)::int as n from review_votes where review_id = '${RV2}'`, (r) => r.rows[0]?.n === 0);

// =====================================================================
// FAYDALI DEĞİL OYU (23_votes_negative_tags_login_ban)
// =====================================================================
const OYC = '99999999-9999-4999-8999-999999999999';
await db.exec(`reset role; insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
  values ('${OYC}', 'oy.test@itu.edu.tr', '{"display_name":"Oycu","kvkk_accepted":"true"}', now())`);
const setVote = (v) => `select * from set_review_vote('${RV2}', ${v})`;
const feedVotes = `select helpful_count, unhelpful_count, my_vote, vote_score, voted_by_me from review_feed where id = '${RV2}'`;
await as('anon');
await deny('misafir', '"faydalı değil" oyu veremez', setVote(-1));
await as('eski');
await deny('öğrenci', 'doğrulaması dolmuşsa "faydalı değil" veremez', setVote(-1));
await as('mekan');
await deny('mekan', 'mekan sahibi "faydalı değil" veremez', setVote(-1));
await as('ali');
await deny('öğrenci', 'kendi yorumuna "faydalı değil" veremez', setVote(-1));
await as('ayse');
await deny('öğrenci', 'geçersiz oy değeri reddedilir', setVote(2));
await allow('öğrenci', 'faydalı der', setVote(1), (r) => r.rows[0]?.helpful === 1 && r.rows[0]?.unhelpful === 0);
await allow('öğrenci', 'fikrini değiştirip "faydalı değil" der (tek oy kalır)', setVote(-1), (r) => r.rows[0]?.helpful === 0 && r.rows[0]?.unhelpful === 1);
await allow('öğrenci', 'kendi oyunu akışta görür', feedVotes, (r) => r.rows[0]?.my_vote === -1 && r.rows[0]?.voted_by_me === false && r.rows[0]?.unhelpful_count === 1);
await as(OYC);
await allow('öğrenci', 'ikinci öğrenci faydalı der', setVote(1), (r) => r.rows[0]?.helpful === 1 && r.rows[0]?.unhelpful === 1);
await as('anon');
await allow('misafir', 'iki sayıyı da görür (şeffaf)', feedVotes, (r) => r.rows[0]?.helpful_count === 1 && r.rows[0]?.unhelpful_count === 1 && r.rows[0]?.vote_score === 0 && r.rows[0]?.my_vote === 0);
await as('ali');
await allow('yazar', 'rozet sayısında sadece "faydalı" oylar sayılır', `select helpful_received from my_badge_stats()`, (r) => r.rows[0]?.helpful_received === 1);
await as('ayse');
await allow('öğrenci', 'eski uygulama (vote_review) faydalıya çevirir', vote(true), (r) => r.rows[0]?.n === 2);
await allow('öğrenci', 'oyunu geri alır (0)', setVote(0), (r) => r.rows[0]?.helpful === 1 && r.rows[0]?.unhelpful === 0);
await deny('öğrenci', 'oy tablosuna doğrudan -1 yazamaz', `insert into review_votes (review_id, user_id, value) values ('${RV2}', '${U.ayse}', -1) returning review_id`);
await db.exec(`reset role; delete from auth.users where id = '${OYC}'`);

// =====================================================================
// MEKAN FOTOĞRAFLARI (13_venue_photos)
// =====================================================================
const P1 = `${V1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.jpg`;
const P2 = `${V2}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.jpg`;
const upload = (name) => `insert into storage.objects (bucket_id, name) values ('venue-photos', '${name}') returning id`;
await allow('şema', 'fotoğraf klasörü herkese açık, 2 MB ve resim türleriyle sınırlı', `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'venue-photos'`,
  (r) => r.rows[0]?.public === true && Number(r.rows[0]?.file_size_limit) === 2097152 && r.rows[0]?.allowed_mime_types.includes('image/jpeg'));
await as('anon');
await deny('misafir', 'fotoğraf yükleyemez', upload(P1));
await as('ali');
await deny('öğrenci', 'fotoğraf yükleyemez', upload(P1));
await deny('öğrenci', 'fotoğraf ekleyemez', `select add_venue_photo('${V1}', '${P1}')`);
await as('mekan');
await deny('mekan', 'başka mekanın klasörüne yükleyemez', upload(P2));
await deny('mekan', 'alt klasöre / garip ada yükleyemez', upload(`${V1}/x/../a.jpg`));
await deny('mekan', 'resim olmayan dosya yükleyemez', upload(`${V1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9.svg`));
await deny('mekan', 'başka klasöre yükleyemez', upload(`zzz/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.jpg`));
await deny('mekan', 'yüklenmemiş dosyayı bağlayamaz', `select add_venue_photo('${V1}', '${P1}')`);
await allow('mekan', 'kendi mekanına fotoğraf yükler', upload(P1), ONE);
await deny('mekan', 'fotoğrafı başka mekana bağlayamaz', `select add_venue_photo('${V2}', '${P1}')`);
await allow('mekan', 'fotoğrafı kendi mekanına ekler', `select add_venue_photo('${V1}', '${P1}') as id`, ONE);
const PH1 = (await db.query(`select id from venue_photos where path = '${P1}'`)).rows[0]?.id;
for (let i = 2; i <= 6; i++) {
  const n = `${V1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab${i}.jpg`;
  await db.query(upload(n)); await db.query(`select add_venue_photo('${V1}', '${n}')`);
}
const P7 = `${V1}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab7.jpg`;
await db.query(upload(P7));
await deny('mekan', 'en fazla 6 fotoğraf', `select add_venue_photo('${V1}', '${P7}')`);
await allow('mekan', 'kapak fotoğrafını seçer', `select set_venue_cover('${PH1}')`);
await deny('mekan', 'fotoğraf tablosuna doğrudan yazamaz', `insert into venue_photos (venue_id, path) values ('${V1}', '${P7}') returning id`);
await as('anon');
await allow('misafir', 'açık mekanın fotoğraflarını görür', `select path from venue_photos where venue_id = '${V1}' order by position`, (r) => r.rows.length === 6 && r.rows[0].path === P1);
await deny('misafir', 'fotoğraf silemez', `select delete_venue_photo('${PH1}')`);
await deny('misafir', 'fotoğraf dosya listesini göremez', `select name from storage.objects where bucket_id = 'venue-photos'`);
await deny('misafir', 'fotoğraf dosyası silemez', `delete from storage.objects where name = '${P1}' returning id`);
await as('ali');
await deny('öğrenci', 'fotoğraf silemez', `select delete_venue_photo('${PH1}')`);
await deny('öğrenci', 'fotoğraf dosyası silemez', `delete from storage.objects where name = '${P1}' returning id`);
await as('mekan');
await allow('mekan', 'kendi fotoğrafını siler (yolunu alır)', `select delete_venue_photo('${PH1}') as p`, (r) => r.rows[0]?.p === P1);
await allow('mekan', 'kendi dosyasını siler', `delete from storage.objects where name = '${P1}' returning id`, ONE);
await as('admin');
await allow('admin', 'her mekana fotoğraf yükler', upload(P2), ONE);
await allow('admin', 'her mekana fotoğraf ekler', `select add_venue_photo('${V2}', '${P2}')`, ONE);
await db.exec(`reset role; update venues set is_active = false where id = '${V2}'`);
await as('anon');
await deny('misafir', 'kapalı mekanın fotoğraflarını göremez', `select path from venue_photos where venue_id = '${V2}'`);
await as('admin');
await allow('admin', 'kapalı mekanın fotoğraflarını görür', `select path from venue_photos where venue_id = '${V2}'`, ONE);
await db.exec(`reset role; update venues set is_active = true where id = '${V2}'`);

// =====================================================================
// SAHİP CEVABI (14_owner_replies)
// =====================================================================
await db.exec(`reset role; insert into reviews (user_id, venue_id, price, study, portion, vibe, comment)
  values ('${U.ayse}', '${V1}', 3, 3, 3, 3, 'Cevap testi') on conflict (user_id, venue_id) do update set comment = 'Cevap testi', hidden_at = null, hidden_reason = null`);
const RV1 = (await db.query(`select id from reviews where user_id = '${U.ayse}' and venue_id = '${V1}'`)).rows[0].id;
const reply = (t) => `select reply_to_review('${RV1}', ${t === null ? 'null' : `'${t}'`})`;
const replyOf = `select owner_reply, owner_reply_at from review_feed where id = '${RV1}'`;
await as('anon');
await deny('misafir', 'cevap yazamaz', reply('Teşekkürler'));
await as('ayse');
await deny('öğrenci', 'mekan adına cevap yazamaz', reply('Teşekkürler'));
await deny('öğrenci', 'cevap sütununu doğrudan yazamaz', `update reviews set owner_reply = 'x' where id = '${RV1}' returning id`);
await as('mekan');
await deny('mekan', 'çok kısa cevap kabul edilmez', reply('a'));
await deny('mekan', '300 karakterden uzun cevap kabul edilmez', reply('x'.repeat(301)));
await allow('mekan', 'kendi mekanındaki yoruma cevap yazar', reply('Teşekkürler, bekleriz!'));
await allow('mekan', 'cevabını düzenler', reply('Teşekkürler, yine bekleriz!'));
await deny('mekan', 'başka mekanın yorumuna cevap yazamaz', `select reply_to_review('${RV2}', 'Merhaba')`);
await as('anon');
await allow('misafir', 'cevabı yorumun altında görür', replyOf, (r) => r.rows[0]?.owner_reply === 'Teşekkürler, yine bekleriz!' && r.rows[0]?.owner_reply_at);
await as('admin');
await deny('admin', 'mekan adına cevap yazamaz', reply('Admin cevabı'));
await allow('admin', 'uygunsuz cevabı silebilir', reply(null));
await as('anon');
await allow('misafir', 'silinen cevap görünmez', replyOf, (r) => r.rows[0]?.owner_reply === null);
await as('mekan');
await allow('mekan', 'cevabı yeniden yazar', reply('Teşekkürler!'));
await db.exec(`reset role; update reviews set hidden_at = now(), hidden_reason = 'admin' where id = '${RV1}'`);
await as('mekan');
await deny('mekan', 'gizlenen yoruma cevap yazamaz', reply('Merhaba'));
await as('anon');
await deny('misafir', 'gizlenen yorumun cevabını göremez', replyOf);
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where id = '${RV1}'`);

// =====================================================================
// ŞEMA: eski kampüs alanları kaldırıldı (04_hardening)
// =====================================================================
await db.exec('reset role');
await deny('şema', 'universities tablosunda eski kampüs alanları yok', `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'universities' and column_name in ('campus_name', 'lat', 'lng')`);
await allow('şema', 'ana kampüsler campuses tablosunda', `select count(*)::int as n from campuses where name in ('Tepekent Yerleşkesi', 'Ayazağa Yerleşkesi', 'Rumelifeneri Kampüsü')`, (r) => r.rows[0].n === 3);
{
  const r = await run(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`);
  check('şema', '04_hardening sonrası misafirin çalıştırabildiği fonksiyon yok', r.ok && r.rows.length === 0, r.ok ? r.rows.map((x) => x.proname).join(', ') : r.error);
}

// =====================================================================
// ADMİN (15_admin_role_team_notes): öğrenci sayılmaz; "Uğrak ekibi" notu; Gmail ile admin daveti
// =====================================================================
const teamNote = (t, id = RV1) => `select team_note_review('${id}', ${t === null ? 'null' : `'${t}'`})`;
await as('admin');
await deny('admin', 'puan / yorum veremez', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('${U.admin}', '${V2}', 5, 5, 5, 5) returning id`);
await deny('admin', 'kampanya kodu alamaz', `select * from create_redemption('${C2}')`);
await deny('admin', 'faydalı oyu veremez', `select vote_review('${RV1}', true)`);
await allow('admin', 'doğrulanmış öğrenci sayılmaz', `select am_i_verified() as v`, (r) => r.rows[0].v === false);
await deny('admin', 'çok kısa not kabul edilmez', teamNote('a'));
await allow('admin', 'her yoruma Uğrak ekibi notu yazar', teamNote('Bilgi için teşekkürler, mekanla görüştük.'));
await allow('admin', 'başka mekanın yorumuna da yazar', teamNote('Teşekkürler!', RV2));
await allow('admin', 'not yorum akışında görünür', `select team_note from review_feed where id = '${RV1}'`, (r) => r.rows[0]?.team_note === 'Bilgi için teşekkürler, mekanla görüştük.');
await as('mekan');
await deny('mekan', 'Uğrak ekibi notu yazamaz', teamNote('Merhaba'));
await deny('mekan', 'Uğrak ekibi notunu silemez', teamNote(null));
await as('ali');
await deny('öğrenci', 'Uğrak ekibi notu yazamaz', teamNote('Merhaba'));
await deny('öğrenci', 'not sütununu doğrudan yazamaz', `update reviews set team_note = 'x' where id = '${RV2}' returning id`);
await as('anon');
await deny('misafir', 'Uğrak ekibi notu yazamaz', teamNote('Merhaba'));
await allow('misafir', 'notu görebilir', `select team_note from review_feed where id = '${RV2}'`, (r) => r.rows[0]?.team_note === 'Teşekkürler!');
await as('admin');
await allow('admin', 'notunu silebilir', teamNote(null, RV2));
await allow('admin', 'silinen not akışta boş', `select team_note, team_note_at from review_feed where id = '${RV2}'`, (r) => r.rows[0] && r.rows[0].team_note === null && r.rows[0].team_note_at === null);
// Davetler
for (const who of ['ali', 'mekan', 'admin']) {
  await as(who);
  await deny(who === 'ali' ? 'öğrenci' : who, 'admin davetlerini göremez', `select * from admin_invites`);
  await deny(who === 'ali' ? 'öğrenci' : who, 'kendine admin daveti oluşturamaz', `insert into admin_invites (email, display_name) values ('ben@gmail.com', 'Ben') returning email`);
}
await db.exec('reset role');
{
  const gmailNo = await run(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ('66666666-6666-4666-8666-666666666666', 'davetsiz@gmail.com', '{}', now())`);
  check('admin daveti', 'davetsiz Gmail adresiyle hesap açılamaz', !gmailNo.ok && /UGRAK_DOMAIN/.test(gmailNo.error));
  await db.exec(`insert into admin_invites (email, display_name) values ('ugrak.ekibi@gmail.com', 'Uğrak Ekibi')`);
  const gmailYes = await run(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ('77777777-7777-4777-8777-777777777777', 'ugrak.ekibi@gmail.com', '{"display_name":"Başka Ad"}', now())`);
  const prof = await run(`select role, display_name, university_id, verified_at from profiles where id = '77777777-7777-4777-8777-777777777777'`);
  check('admin daveti', 'davetli Gmail adresi admin olarak açılır', gmailYes.ok && prof.rows[0]?.role === 'admin' && prof.rows[0]?.display_name === 'Uğrak Ekibi' && prof.rows[0]?.university_id === null, gmailYes.error ?? JSON.stringify(prof.rows));
  const used = await run(`select used_at from admin_invites where email = 'ugrak.ekibi@gmail.com'`);
  check('admin daveti', 'davet bir kez kullanılır', used.rows[0]?.used_at !== null);
  await as('77777777-7777-4777-8777-777777777777');
  await allow('admin daveti', 'yeni admin admin işlemlerini yapabilir', `select is_admin() as a`, (r) => r.rows[0].a === true);
  await deny('admin daveti', 'yeni admin yorum yazamaz', `insert into reviews (user_id, venue_id, price, study, portion, vibe) values ('77777777-7777-4777-8777-777777777777', '${V2}', 5, 5, 5, 5) returning id`);
  await db.exec('reset role');
}

// =====================================================================
// BİLDİRİMLER (16_campaign_notifications): favori mekanda yeni kampanya → bildirimi açık öğrenciye
// =====================================================================
const notifCount = async (who) => {
  await as(who);
  const r = await run(`select count(*)::int as n from notifications`);
  return r.ok ? r.rows[0].n : -1;
};
await as('anon');
await deny('misafir', 'bildirim tercihini değiştiremez', `select set_notify_campaigns(true)`);
await deny('misafir', 'bildirimleri okuyamaz', `select * from notifications`);
await as('mekan');
await deny('mekan', 'bildirim tercihi öğrencilere özel', `select set_notify_campaigns(true)`);
await as('ali');
await deny('öğrenci', 'tercihi doğrudan yazamaz', `update profiles set notify_campaigns = true where id = '${U.ali}' returning id`);
await allow('öğrenci', 'bildirimleri açar', `select set_notify_campaigns(true) as on`, (r) => r.rows[0].on === true);
// ali V1'i zaten favoriledi (yukarıda). ayse de favoriler ama bildirimi kapalı.
await as('ayse');
await allow('öğrenci', 'favori ekler (bildirimi kapalı)', `insert into favorites (user_id, venue_id) values ('${U.ayse}', '${V1}') on conflict do nothing returning venue_id`);
await db.exec('reset role');
await db.exec(`update campaigns set is_active = false where venue_id = '${V1}' and id <> '${C1}'`); // 3 kampanya sınırı
await as('mekan');
const newC = await run(`insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Bildirim testi', '%15 indirim', now() + interval '7 days') returning id`);
check('bildirim', 'mekan kampanya açar', newC.ok, newC.error);
const NC = newC.rows?.[0]?.id;
check('bildirim', 'favorileyen + bildirimi açık öğrenciye bildirim düşer', (await notifCount('ali')) === 1);
check('bildirim', 'bildirimi kapalı öğrenciye düşmez', (await notifCount('ayse')) === 0);
await as('ali');
await allow('öğrenci', 'bildirimde mekan adı ve indirim yazar', `select title, body from notifications`, (r) => /Tepe Çay Ocağı: %15 indirim/.test(r.rows[0]?.title) && r.rows[0]?.body === 'Bildirim testi');
await deny('öğrenci', 'kendine bildirim yazamaz', `insert into notifications (user_id, title) values ('${U.ali}', 'sahte') returning id`);
await deny('öğrenci', 'okundu bilgisini doğrudan yazamaz', `update notifications set read_at = now() returning id`);
await deny('öğrenci', 'bildirimi silemez', `delete from notifications returning id`);
await allow('öğrenci', 'okundu yapar', `select mark_notifications_read(null) as n`, (r) => r.rows[0].n === 1);
await allow('öğrenci', 'okunmamış kalmaz', `select count(*)::int as n from notifications where read_at is null`, (r) => r.rows[0].n === 0);
await as('ayse');
await allow('öğrenci', 'başkasının bildirimini göremez', `select * from notifications`, (r) => r.rows.length === 0);
await allow('öğrenci', 'başkasının bildirimini okundu yapamaz', `select mark_notifications_read(array(select id from notifications)) as n`, (r) => r.rows[0].n === 0);
// Durdur → yeniden başlat: aynı kampanya için ikinci bildirim yok
await as('mekan');
await run(`update campaigns set is_active = false where id = '${NC}'`);
await run(`update campaigns set is_active = true where id = '${NC}'`);
check('bildirim', 'aynı kampanya için tek bildirim', (await notifCount('ali')) === 1);
// 24 saatte en fazla 5
await db.exec('reset role');
await db.exec(`insert into notifications (user_id, title, created_at) select '${U.ali}', 'dolgu ' || g, now() from generate_series(1, 4) g`);
await as('mekan');
await run(`update campaigns set is_active = false where id = '${C1}'`);
await run(`update campaigns set is_active = true where id = '${C1}'`);
check('bildirim', 'günlük üst sınır (5) aşılmaz', (await notifCount('ali')) === 5);
await db.exec('reset role');
await db.exec(`delete from notifications where title like 'dolgu %'`);
// Kapatınca bir daha gelmez
await as('ali');
await allow('öğrenci', 'bildirimleri kapatır', `select set_notify_campaigns(false) as on`, (r) => r.rows[0].on === false);
await db.exec('reset role');

// =====================================================================
// HAFTANIN MEKANLARI (5b), KULLANIM İSTATİSTİĞİ (5c), ROZETLER (5d)
// =====================================================================
await as('anon');
await allow('misafir', 'haftanın mekanlarını görür', `select * from weekly_venues`, (r) => r.rows.some((x) => x.venue_id === V1 && x.score > 0));
await allow('misafir', 'haftanın mekanlarında kişi bilgisi yok', `select * from weekly_venues limit 1`, (r) => r.rows.length === 0 || Object.keys(r.rows[0]).sort().join(',') === 'codes_7d,reviews_7d,score,venue_id');
await deny('misafir', 'kullanım kaydı yazamaz', `select track_screen('kesfet', 'web')`);
await deny('misafir', 'kullanım tablosunu okuyamaz', `select * from usage_daily`);
await db.exec('reset role');
await db.exec(`insert into usage_seen (day, user_id, screen) values ((now() at time zone 'Europe/Istanbul')::date - 3, '${U.ayse}', 'kesfet')`);
await as('ali');
await allow('öğrenci', 'ekran açılışını kaydeder', `select track_screen('kesfet', 'web')`);
await allow('öğrenci', 'aynı gün ikinci açılış sayılmaz (hata da vermez)', `select track_screen('kesfet', 'web')`);
await deny('öğrenci', 'listede olmayan ekran yazılamaz', `select track_screen('<script>', 'web')`);
await deny('öğrenci', 'bilinmeyen platform yazılamaz', `select track_screen('kesfet', 'pc')`);
await deny('öğrenci', 'kullanım sayılarını okuyamaz', `select * from usage_daily`);
await deny('öğrenci', 'geçici kayıtları okuyamaz', `select * from usage_seen`);
await deny('öğrenci', 'admin kullanım raporunu göremez', `select * from admin_usage(7)`);
await as('ayse');
await allow('öğrenci', 'ikinci kişi de sayılır', `select track_screen('kesfet', 'web')`);
await as('admin');
await allow('admin', 'kullanım raporunda kişi sayısı doğru (2)', `select * from admin_usage(7) where screen = 'kesfet' and platform = 'web'`, (r) => r.rows[0]?.users === 2);
await allow('admin', 'raporda kimlik yok', `select * from admin_usage(7) limit 1`, (r) => Object.keys(r.rows[0] ?? {}).sort().join(',') === 'day,platform,screen,users');
await db.exec('reset role');
{
  const old = await run(`select count(*)::int as n from usage_seen where day < (now() at time zone 'Europe/Istanbul')::date`);
  check('kullanım', 'önceki günlerin geçici kayıtları silinir', old.rows[0].n === 0);
}
await as('anon');
await deny('misafir', 'rozet sayılarını göremez', `select * from my_badge_stats()`);
await as('ali');
await allow('öğrenci', 'kendi rozet sayılarını görür', `select * from my_badge_stats()`, (r) => r.rows[0]?.reviews >= 1 && r.rows[0]?.venues >= 1);
await as('mekan');
await allow('mekan', 'rozet sayıları boş (yorumu yok)', `select * from my_badge_stats()`, (r) => r.rows[0]?.reviews === 0);
await db.exec('reset role');

// =====================================================================
// KÜFÜR / HAKARET FİLTRESİ (20_profanity_filter)
// =====================================================================
{
  const BLOCK = ['Bu garson s1k gibi', 'orospu çocuğu', 'AMK ya', 'Yarrrrak', 'amınakoyim', 'salak garson', 'Şerefsiz', 'aptallar', 'O.R.O.S.P.U değil ama siktir git', 'fuuuck this'];
  const ALLOW = ['Sikke koleksiyonu var', 'ama çok güzel', 'ananas tatlısı', 'çantamı götürmek zorunda kaldım', 'çok yarar', 'sıkıştım biraz', 'sikistim kapida', 'sıkıntı yok', 'piknik alanı', 'I got it', 'amacı ders', 'Şimdi açık', 'Kahve 30₺'];
  await db.exec('reset role');
  const has = async (t) => (await run(`select contains_blocked($q$${t}$q$) as b`)).rows[0].b;
  for (const t of BLOCK) check('küfür filtresi', `yakalar: "${t}"`, (await has(t)) !== null);
  for (const t of ALLOW) check('küfür filtresi', `masum metni geçirir: "${t}"`, (await has(t)) === null);
  // Uygulamadaki eşiyle (demo modu) aynı sonuç
  const pf = await import('../../src/lib/profanity.ts');
  let same = true;
  for (const t of [...BLOCK, ...ALLOW, 'İSTANBUL Iğdır ŞÇĞÜÖ 0134579@$!']) {
    const sqlNorm = (await run(`select ugrak_norm($q$${t}$q$) as n`)).rows[0].n;
    if (sqlNorm !== pf.normalizeText(t) || ((await has(t)) !== null) !== (pf.findBlocked(t, pf.DEFAULT_BLOCKED_TERMS) !== null)) {
      same = false;
      console.log('   fark:', t, sqlNorm, pf.normalizeText(t));
    }
  }
  check('küfür filtresi', 'veritabanı ve uygulama aynı sonucu verir', same);
}
await as('ali');
await deny('öğrenci', 'küfürlü yorum kaydedilemez', `update reviews set comment = 'garson s1k gibiydi' where id = '${RV2}' returning id`);
await allow('öğrenci', 'masum yorum kaydedilir', `update reviews set comment = 'Sıkıştım ama sikke gibi ucuz' where id = '${RV2}' returning id`, ONE);
await deny('öğrenci', 'küfürlü takma ad kaydedilemez', `update profiles set display_name = 'Orospu' where id = '${U.ali}' returning id`);
await deny('öğrenci', 'admin listesini göremez', `select * from admin_blocked_terms()`);
await deny('öğrenci', 'listeye ifade ekleyemez', `select admin_set_blocked_term('kotukelime', 'prefix', true)`);
await deny('öğrenci', 'tabloyu doğrudan okuyamaz', `select * from blocked_terms`);
await as('mekan');
await deny('mekan', 'küfürlü cevap yazamaz', `select reply_to_review('${RV1}', 'salak müşteri')`);
await deny('mekan', 'küfürlü kampanya açamaz', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Siktir indirimi', '%5', now() + interval '2 days') returning id`);
await as('anon');
await deny('misafir', 'küfürlü başvuru bırakamaz', `insert into venue_applications (venue_name, contact_name, phone, email, note) values ('Kafe', 'Veli', '05329990000', 'v@ornek.com', 'amk')`);
await deny('misafir', 'listeyi göremez', `select * from admin_blocked_terms()`);
await as('admin');
await allow('admin', 'listeyi görür', `select * from admin_blocked_terms()`, (r) => r.rows.length >= 50);
await allow('admin', 'ifade ekler (normalleştirilir)', `select admin_set_blocked_term('KÖTÜKELİME', 'prefix', true) as t`, (r) => r.rows[0].t === 'kotukelime');
await deny('admin', 'boşluklu ifade eklenemez', `select admin_set_blocked_term('iki kelime', 'prefix', true)`);
await as('ali');
await deny('öğrenci', 'yeni eklenen ifade hemen engellenir', `update reviews set comment = 'kötükelimeler var' where id = '${RV2}' returning id`);
await as('admin');
await allow('admin', 'ifadeyi listeden çıkarır', `select admin_set_blocked_term('kotukelime', 'prefix', false)`);
await as('ali');
await allow('öğrenci', 'çıkarılan ifade artık engellenmez', `update reviews set comment = 'kötükelimeler var' where id = '${RV2}' returning id`, ONE);
await db.exec('reset role');
{
  const r = await run(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values ('88888888-8888-4888-8888-888888888888', 'kufur.test@istanbularel.edu.tr', '{"display_name":"Salak123"}', now())`);
  const n = await run(`select display_name from profiles where id = '88888888-8888-4888-8888-888888888888'`);
  check('küfür filtresi', 'kayıtta küfürlü ad "Uğrakçı" olur, kayıt bozulmaz', r.ok && n.rows[0]?.display_name === 'Uğrakçı', r.error ?? JSON.stringify(n.rows));
}

// =====================================================================
// YASAKLAMA / ASKI (21_bans_suspensions)
// =====================================================================
const mod = (who, action, reason = 'Kurallara aykırı davranış', days = null) =>
  `select admin_moderate('${U[who] ?? who}', '${action}', '${reason}', ${days ?? 'null'}) as until`;
const T8 = '88888888-8888-4888-8888-888888888888'; // küfür testinde açılan öğrenci
await as('ali');
await deny('öğrenci', 'kullanıcı listesini göremez', `select * from admin_users('')`);
await deny('öğrenci', 'kimseyi yasaklayamaz', mod('ayse', 'aski', 'Kurallara aykırı', 7));
await deny('öğrenci', 'işlem kayıtlarını okuyamaz', `select * from moderation_actions`);
await deny('öğrenci', 'yasaklı e-posta listesini okuyamaz', `select * from banned_emails`);
await deny('öğrenci', 'kendi yasak sütununu değiştiremez', `update profiles set banned_until = null, ban_reason = null where id = '${U.ali}' returning id`);
await as('mekan');
await deny('mekan', 'kimseyi yasaklayamaz', mod('ali', 'uyari'));
await as('anon');
await deny('misafir', 'kullanıcı listesini göremez', `select * from admin_users('')`);
await deny('misafir', 'uyarı listesi fonksiyonunu çalıştıramaz', `select * from my_moderation_notices()`);
await as('admin');
await allow('admin', 'kullanıcıları listeler', `select * from admin_users('')`, (r) => r.rows.length >= 4);
await allow('admin', 'ada/e-postaya göre arar', `select * from admin_users('mekan')`, (r) => r.rows.some((x) => x.id === U.mekan && x.venues.length >= 1));
await allow('admin', 'joker karakter (%) aramayı bozmaz', `select * from admin_users('%')`, (r) => r.rows.length === 0);
await allow('admin', 'yorumdan yazarı bulur', `select * from admin_users('', '${RV1}')`, (r) => r.rows.length === 1 && r.rows[0].id === U.ayse);
await deny('admin', 'kendini yasaklayamaz', mod('admin', 'aski', 'Deneme gerekçesi', 7));
await deny('admin', 'gerekçesiz işlem yapamaz', mod('ali', 'uyari', 'kısa'));
await deny('admin', 'askı süresi 7/30 dışında olamaz', mod('ali', 'aski', 'Kurallara aykırı', 10));
await deny('admin', 'yasağı olmayanı "kaldır"amaz', mod('ali', 'kaldir'));
await db.exec('reset role');
await db.exec(`update profiles set role = 'admin' where id = '${T8}'`);
await as('admin');
await deny('admin', 'başka bir admini yasaklayamaz', mod(T8, 'kalici'));
await db.exec('reset role');
await db.exec(`update profiles set role = 'student' where id = '${T8}'`);

// Uyarı: hesap etkilenmez, kullanıcı bir kez görür
await as('admin');
await allow('admin', 'uyarı verir', mod('ali', 'uyari', 'Yorumlarında üslubuna dikkat et'));
await as('ali');
await allow('öğrenci', 'uyarısını görür', `select * from my_moderation_notices()`, (r) => r.rows.length === 1 && r.rows[0].action === 'uyari');
await allow('öğrenci', 'uyarıyı "gördüm" işaretler', `select ack_moderation_notices()`);
await allow('öğrenci', 'görülen uyarı tekrar çıkmaz', `select * from my_moderation_notices()`, (r) => r.rows.length === 0);
await allow('öğrenci', 'uyarı sonrası yorum yazmaya devam eder', `update reviews set comment = 'Uyarıdan sonra düzelttim' where id = '${RV2}' returning id`, ONE);

// Askı: salt okunur
await as('admin');
await allow('admin', '7 gün askıya alır', mod('ali', 'aski', 'Tekrarlayan hakaret', 7), (r) => new Date(r.rows[0].until) > new Date());
await as('ali');
await allow('askıdaki öğrenci', 'gerekçeyi ve bitiş tarihini görür', `select banned_until, ban_reason from profiles where id = '${U.ali}'`, (r) => r.rows[0].ban_reason === 'Tekrarlayan hakaret' && r.rows[0].banned_until);
await allow('askıdaki öğrenci', 'mekanları okumaya devam eder', `select id from venues where id = '${V1}'`, ONE);
await deny('askıdaki öğrenci', 'yorumunu düzenleyemez', `update reviews set comment = 'Askıdayken yazdım' where id = '${RV2}' returning id`);
await deny('askıdaki öğrenci', 'yeni yorum yazamaz', `insert into reviews (user_id, venue_id, taste, price, service, ambiance) values ('${U.ali}', '${V1}', 5, 5, 5, 5) returning id`);
await deny('askıdaki öğrenci', 'faydalı oyu veremez', `select vote_review('${RV1}', true)`);
await deny('askıdaki öğrenci', 'şikayet edemez', `select report_review('${RV1}', 'spam', null)`);
await deny('askıdaki öğrenci', 'kampanya kodu alamaz', `select create_redemption('${C2}')`);
await allow('askıdaki öğrenci', 'am_i_verified false döner', `select am_i_verified() as v`, (r) => r.rows[0].v === false);
await as('admin');
await allow('admin', 'askıyı erken kaldırır', mod('ali', 'kaldir', 'İtirazı haklı bulundu'));
await as('ali');
await allow('öğrenci', 'askı kalkınca yorum düzenler', `update reviews set comment = 'Askı kalktı, teşekkürler' where id = '${RV2}' returning id`, ONE);

// Askıdaki kişiye kalıcı yasak: yasak süresiz olur ve giriş de engellenir
await db.exec(`reset role; insert into auth.sessions (user_id) values ('${U.ali}'), ('${U.ali}'), ('${U.ayse}')`);
await as('admin');
await allow('admin', 'önce 7 gün askıya alır', mod('ali', 'aski', 'Tekrarlayan hakaret', 7));
await allow('admin', 'askıdakini kalıcı yasaklar', `select admin_moderate('${U.ali}', 'kalici', 'Askı sırasında yeniden hakaret')::text as until`, (r) => r.rows[0]?.until === 'infinity');
await db.exec('reset role');
{
  const p = await run(`select banned_until::text b, public.is_banned(id) x from profiles where id = '${U.ali}'`);
  check('yasaklama', 'askıdan kalıcıya geçince profil süresiz yasaklı', p.ok && p.rows[0]?.b === 'infinity' && p.rows[0]?.x === true, JSON.stringify(p.rows));
  const a = await run(`select banned_until > now() + interval '50 years' as blocked from auth.users where id = '${U.ali}'`);
  check('yasaklama', 'kalıcı yasaklı Supabase girişinden de engellenir', a.ok && a.rows[0]?.blocked === true, JSON.stringify(a.rows));
  const se = await run(`select count(*) filter (where user_id = '${U.ali}')::int mine, count(*) filter (where user_id = '${U.ayse}')::int other from auth.sessions`);
  check('yasaklama', 'kalıcı yasaklının açık oturumları kapatılır, başkasınınki kalır', se.ok && se.rows[0]?.mine === 0 && se.rows[0]?.other === 1, JSON.stringify(se.rows));
  const d = await run(`select details from moderation_actions where user_id = '${U.ali}' and action = 'kalici' order by created_at desc limit 1`);
  check('yasaklama', 'işlem kaydında giriş engeli yazılı', d.ok && d.rows[0]?.details?.login_blocked === true, JSON.stringify(d.rows));
}
await as('ali');
await deny('kalıcı yasaklı', 'açık kalan eski oturumla da yorum yazamaz', `update reviews set comment = 'Yasaklıyken yazdım' where id = '${RV2}' returning id`);
await as('admin');
await allow('admin', 'kalıcı yasağı kaldırır', mod('ali', 'kaldir', 'İtiraz kabul edildi'));
await db.exec('reset role');
{
  const a = await run(`select banned_until from auth.users where id = '${U.ali}'`);
  check('yasaklama', 'yasak kalkınca giriş engeli de kalkar', a.ok && a.rows[0]?.banned_until === null, JSON.stringify(a.rows));
  // Auth tablolarına yazılamazsa yasak yine uygulanır, kayıtta görünür
  await db.exec(`alter table auth.sessions rename to sessions_x`);
  await as('admin');
  await allow('admin', 'auth yazılamasa da kalıcı yasak uygulanır', `select admin_moderate('${U.ali}', 'kalici', 'Deneme: auth erişimi yok')::text as until`, (r) => r.rows[0]?.until === 'infinity');
  await db.exec('reset role');
  const d = await run(`select details from moderation_actions where user_id = '${U.ali}' and action = 'kalici' order by created_at desc limit 1`);
  const a2 = await run(`select banned_until from auth.users where id = '${U.ali}'`);
  check('yasaklama', 'auth yazılamazsa kayıtta "giriş engellenemedi" yazar ve yarım iş kalmaz', d.ok && d.rows[0]?.details?.login_blocked === false && a2.rows[0]?.banned_until === null, JSON.stringify(d.rows) + JSON.stringify(a2.rows));
  await db.exec(`alter table auth.sessions_x rename to sessions`);
  await as('admin');
  await allow('admin', 'deneme yasağını kaldırır', mod('ali', 'kaldir', 'Deneme bitti'));
}
await as('ali');
await allow('öğrenci', 'yasak kalkınca yeniden yorum düzenler', `update reviews set comment = 'Yasak kalktı' where id = '${RV2}' returning id`, ONE);

// Kalıcı yasak: yorumlar gizlenir, yasak kalkınca geri gelir
await as('admin');
await allow('admin', 'kalıcı yasaklar (süresiz)', `select admin_moderate('${U.ayse}', 'kalici', 'Ağır hakaret ve taciz') = 'infinity' as perm`, (r) => r.rows[0].perm === true);
await deny('admin', 'kalıcı yasaklıyı ayrıca askıya alamaz', mod('ayse', 'aski', 'Deneme gerekçesi', 7));
await as('anon');
await deny('misafir', 'yasaklının yorumunu akışta görmez', `select id from review_feed where id = '${RV1}'`);
await as('admin');
await allow('admin', 'işlem geçmişini görür', `select * from admin_moderation_log('${U.ayse}')`, (r) => r.rows.length === 1 && r.rows[0].details.hidden_reviews >= 1);
await allow('admin', 'yasağı kaldırır', mod('ayse', 'kaldir', 'Yanlışlıkla uygulandı'));
await as('anon');
await allow('misafir', 'yasak kalkınca yorum akışa geri döner', `select id from review_feed where id = '${RV1}'`, ONE);

// Yeniden kayıt engeli (e-posta açık değil, özet olarak)
await as('admin');
await allow('admin', 'yeni hesabı 30 gün askıya alır', mod(T8, 'aski', 'Sahte hesap şüphesi', 30));
await db.exec('reset role');
{
  const plain = await run(`select count(*)::int n from banned_emails where hash like '%@%' or hash like '%kufur%'`);
  check('yasaklama', 'e-posta açık hâliyle saklanmaz (sadece SHA-256)', plain.ok && plain.rows[0].n === 0);
  await run(`delete from auth.users where id = '${T8}'`);
  const again = await run(`insert into auth.users (email, email_confirmed_at) values ('Kufur.Test@istanbularel.edu.tr', now())`);
  check('yasaklama', 'askıdaki kişi hesabını silip aynı e-postayla tekrar kayıt olamaz', !again.ok && /UGRAK_BANNED/.test(again.error ?? ''), again.error ?? 'kayıt oldu');
  const other = await run(`insert into auth.users (email, email_confirmed_at) values ('baska.ogrenci@istanbularel.edu.tr', now())`);
  check('yasaklama', 'başka e-postalar etkilenmez', other.ok, other.error ?? '');
}

// Mekan sahibi
await as('mekan');
await allow('mekan', '(hazırlık) cevap yazar', reply('Geri bildiriminiz için teşekkürler'));
await db.exec('reset role');
await db.exec(`update campaigns set is_active = true where id = '${C1}'`);
await as('admin');
await allow('admin', 'mekan sahibini 7 gün askıya alır', mod('mekan', 'aski', 'Müşterilere hakaret eden cevaplar', 7));
await as('mekan');
await allow('askıdaki mekan', 'panelini görmeye devam eder', `select * from my_venues()`, (r) => r.rows.length >= 1);
await deny('askıdaki mekan', 'cevap yazamaz', reply('Askıdayken cevap'));
await deny('askıdaki mekan', 'saatleri değiştiremez', `select set_venue_hours('${V1}', null)`);
await deny('askıdaki mekan', 'kampanya açamaz', `insert into campaigns (venue_id, title, discount_text, ends_at) values ('${V1}', 'Askı kampanyası', '%5', now() + interval '2 days') returning id`);
await deny('askıdaki mekan', 'kampanyayı değiştiremez', `update campaigns set title = 'Değişti' where id = '${C1}' returning id`);
await as('admin');
await allow('admin', 'mekan sahibini kalıcı yasaklar', mod('mekan', 'kalici', 'Tekrarlayan ağır ihlal'));
await db.exec('reset role');
{
  const r = await run(`select (select owner_reply from reviews where id = '${RV1}') as rep,
                              (select is_active from campaigns where id = '${C1}') as act,
                              (select details from moderation_actions where user_id = '${U.mekan}' and action = 'kalici') as d`);
  check('yasaklama', 'kalıcı yasakta mekan cevapları kaldırılır (metin kayıtta saklanır)',
    r.ok && r.rows[0].rep === null && r.rows[0].d.removed_replies.length >= 1, JSON.stringify(r.rows ?? r.error).slice(0, 160));
  check('yasaklama', 'kalıcı yasakta aktif kampanyalar durur', r.ok && r.rows[0].act === false);
}
await as('admin');
await allow('admin', 'mekan sahibinin yasağını kaldırır', mod('mekan', 'kaldir', 'Mekan el değiştirdi'));
await as('mekan');
await allow('mekan', 'yasak kalkınca tekrar cevap yazar', reply('Tekrar buradayız'));

// =====================================================================
// ÜNİVERSİTELER VE İSTATİSTİKLER (24_universities_stats)
// =====================================================================
const saveUni = (id, name, short, domains, active = true) =>
  `select admin_save_university(${id ?? 'null'}, $n$${name}$n$, $s$${short}$s$, array[${domains.map((d) => `'${d}'`).join(',')}]::text[], ${active}) as id`;
await as('anon');
await allow('misafir', 'İstanbul üniversitelerinin listesini görür (50+)', `select id from universities`, (r) => r.rows.length >= 50);
await allow('misafir', 'Sabancı (.edu uzantılı) listede', `select id from universities where 'sabanciuniv.edu' = any(domains)`, ONE);
await deny('misafir', 'üniversite yönetim listesini göremez', `select * from admin_universities()`);
await deny('misafir', 'üniversite ekleyemez', saveUni(null, 'Sahte Üniversite', 'Sahte', ['sahte.edu.tr']));
await deny('misafir', 'üniversite tablosuna doğrudan yazamaz', `insert into universities (name, short_name, domains) values ('X Üni', 'X', array['x.edu.tr'])`);
await as('ali');
await deny('öğrenci', 'üniversite yönetim listesini göremez', `select * from admin_universities()`);
await deny('öğrenci', 'üniversite ekleyemez', saveUni(null, 'Sahte Üniversite', 'Sahte', ['sahte.edu.tr']));
await deny('öğrenci', 'üniversitenin alan adını değiştiremez', `update universities set domains = array['gmail.com'] where id = 2`);
await deny('öğrenci', 'üniversite tablosuna doğrudan ekleyemez', `insert into universities (name, short_name, domains) values ('X Üni', 'X', array['x.edu.tr'])`);
await deny('öğrenci', 'istatistikleri göremez', `select admin_stats(7)`);
await as('mekan');
await deny('mekan', 'istatistikleri göremez', `select admin_stats(7)`);
await as('admin');
await allow('admin', 'üniversite listesini öğrenci/kampüs sayısıyla görür', `select * from admin_universities()`, (r) => r.rows.length >= 50 && r.rows.some((x) => x.short_name === 'Arel' && x.students >= 1 && x.campuses >= 1));
let TESTUNI = null;
{
  const r = await allow('admin', 'yeni üniversite ekler (alan adı küçük harfe çevrilir)', saveUni(null, '  Deneme   Üniversitesi ', 'Deneme', ['Deneme-Uni.EDU.TR', 'deneme-uni.edu.tr']), ONE);
  TESTUNI = r.rows?.[0]?.id ?? null;
  const row = await run(`select name, domains from universities where id = ${TESTUNI}`);
  check('admin', 'ad boşlukları ve alan adları düzenlenir', row.rows[0]?.name === 'Deneme Üniversitesi' && JSON.stringify(row.rows[0]?.domains) === '["deneme-uni.edu.tr"]', JSON.stringify(row.rows));
}
await deny('admin', 'çıplak uzantı eklenemez (edu.tr)', saveUni(null, 'Kötü Üniversite', 'Kötü', ['edu.tr']));
await deny('admin', 'herkese açık posta servisi eklenemez (gmail.com)', saveUni(null, 'Kötü Üniversite', 'Kötü', ['gmail.com']));
await deny('admin', 'başka üniversitenin alan adı eklenemez', saveUni(null, 'Kötü Üniversite', 'Kötü', ['itu.edu.tr']));
await deny('admin', 'başka üniversitenin alt alan adı eklenemez', saveUni(null, 'Kötü Üniversite', 'Kötü', ['ogr.itu.edu.tr']));
await deny('admin', 'başka üniversitenin üst alan adı eklenemez', saveUni(null, 'Kötü Üniversite', 'Kötü', ['bilim.edu.tr']));
await deny('admin', 'geçersiz biçimli alan adı eklenemez', saveUni(null, 'Kötü Üniversite', 'Kötü', ['kötü alan']));
await deny('admin', 'en fazla 5 alan adı', saveUni(null, 'Kötü Üniversite', 'Kötü', ['a1.edu.tr', 'a2.edu.tr', 'a3.edu.tr', 'a4.edu.tr', 'a5.edu.tr', 'a6.edu.tr']));
await deny('admin', 'alan adı olmadan eklenemez', saveUni(null, 'Kötü Üniversite', 'Kötü', []));
await deny('admin', 'aynı adla ikinci üniversite eklenemez', saveUni(null, 'koç üniversitesi', 'Koç2', ['koc2.edu.tr']));
await deny('admin', 'çok kısa ad eklenemez', saveUni(null, 'Ün', 'Ü', ['un.edu.tr']));
await deny('admin', 'tabloya doğrudan yazamaz (sadece fonksiyonla)', `update universities set short_name = 'X' where id = 2`);
await db.exec('reset role');
await db.exec(`insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('88888888-8888-4888-8888-888888888801', 'yeni@ogr.deneme-uni.edu.tr', '{"display_name":"Yeni","kvkk_accepted":"true"}', now())`);
{
  const r = await run(`select university_id from profiles where id = '88888888-8888-4888-8888-888888888801'`);
  check('kayıt', 'adminin eklediği üniversitenin öğrencisi kayıt olabilir', r.rows[0]?.university_id === TESTUNI, JSON.stringify(r.rows));
}
await as('admin');
await allow('admin', 'üniversiteyi kapatır', saveUni(TESTUNI, 'Deneme Üniversitesi', 'Deneme', ['deneme-uni.edu.tr'], false), ONE);
await as('anon');
await deny('misafir', 'kapalı üniversiteyi görmez', `select id from universities where id = ${TESTUNI}`);
await db.exec('reset role');
{
  const r = await run(`insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ('ikinci@deneme-uni.edu.tr', '{"display_name":"İkinci","kvkk_accepted":"true"}', now())`);
  check('kayıt', 'kapalı üniversitenin adresiyle kayıt olunamaz', !r.ok, r.error ?? 'kayıt açıldı');
}
await as('admin');
await allow('admin', 'kapalı üniversite yönetim listesinde görünür', `select * from admin_universities() where id = ${TESTUNI} and not is_active`, ONE);
await allow('admin', 'kampanya kodu ve kullanım verisiyle istatistik alır', `select admin_stats(30) as s`, (r) => {
  const s = r.rows[0]?.s;
  return s && s.days === 30 && s.kpi.reviews >= 1 && s.kpi.dau >= 0 && Array.isArray(s.series) && s.series.length === 30 && s.kpi.students >= 3;
});
await allow('admin', 'istatistikte kişisel veri yok', `select admin_stats(90)::text as t`, (r) => !/@|display_name|user_id|email/.test(r.rows[0]?.t ?? '@'));
await allow('admin', 'gün sayısı 1-90 arasına sıkıştırılır', `select admin_stats(5000) as s`, (r) => r.rows[0]?.s?.days === 90);
await db.exec('reset role');
{
  const r = await run(`select sum(users)::int as n from usage_daily where screen = '_app' and day = (now() at time zone 'Europe/Istanbul')::date`);
  check('kullanım', 'uygulamayı bugün açan farklı kişi sayısı tutulur (2)', r.rows[0]?.n === 2, JSON.stringify(r.rows));
}
await as('admin');
await allow('admin', 'ekran raporu "_app" satırını göstermez', `select * from admin_usage(7) where screen = '_app'`, (r) => r.rows.length === 0);
await allow('admin', 'istatistikte bugünün aktif kullanıcısı 2', `select admin_stats(7) as s`, (r) => r.rows[0]?.s?.series?.at(-1)?.active === 2);
await db.exec('reset role');

// =====================================================================
// FONKSİYON YETKİLERİ: eski bir dosya sonradan tekrar çalıştırılırsa yetkiler bozulur;
// function_grants.sql bunu düzeltir. (2026-12-01: mekan sahibi cevap yazamıyordu.)
// =====================================================================
{
  await db.exec('reset role');
  const canReply = async () =>
    (await run(`select has_function_privilege('authenticated', 'public.reply_to_review(uuid, text)', 'EXECUTE') as ok`)).rows[0].ok;
  // Hata senaryosu: 13_venue_photos, 14_owner_replies'den SONRA tekrar çalıştırılıyor
  await db.exec(fs.readFileSync(path.join(dir, 'migrations/13_venue_photos.sql'), 'utf8'));
  check('fonksiyon yetkileri', 'eski dosya tekrar çalışınca cevap yetkisi düşer (hata yeniden üretildi)', (await canReply()) === false);
  await db.exec(fs.readFileSync(path.join(dir, 'function_grants.sql'), 'utf8'));
  check('fonksiyon yetkileri', 'function_grants.sql cevap yetkisini geri getirir', (await canReply()) === true);
  await as('mekan');
  await allow('fonksiyon yetkileri', 'mekan sahibi yine cevap yazabilir', reply('Tekrar teşekkürler!'));
  await db.exec('reset role');
  // Liste, en son dosyanın (14_owner_replies) verdiği yetkilerle birebir aynı olmalı
  const grants = (f) =>
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => /^(grant|revoke) execute on function/.test(l)).map((l) => l.replace(/\s+/g, ' ').trim());
  const last = SQL_FILES[SQL_FILES.length - 1];
  check('fonksiyon yetkileri', `function_grants.sql listesi ${last} ile aynı`, JSON.stringify(grants('function_grants.sql')) === JSON.stringify(grants(last)));
  const r = await run(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`);
  check('fonksiyon yetkileri', 'fonksiyon yetkileriten sonra da misafirin çalıştırabildiği fonksiyon yok', r.ok && r.rows.length === 0);
}

// --- Sonuç -----------------------------------------------------------
await db.exec('reset role');
const failed = results.filter((r) => !r.pass);
let lastRole = '';
for (const r of results) {
  if (r.role !== lastRole) {
    console.log(`\n${r.role.toUpperCase()}`);
    lastRole = r.role;
  }
  // DETAY=1 npm run test:db → engellenen işlemlerin sebebini de gösterir
  const why = (!r.pass || process.env.DETAY) && r.detail ? `\n      → ${r.detail}` : '';
  console.log(`  ${r.pass ? '✓' : '✗'} ${r.name}${why}`);
}
console.log(`\n${results.length - failed.length}/${results.length} kural geçti.`);
if (failed.length) {
  console.log(`${failed.length} kural BOZUK.`);
  process.exit(1);
}
