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
  'schema.sql',
  '2026-11-03-arel-alan-adi.sql',
  '2026-11-04-faz1-guvenlik-misafir-kampus.sql',
  '2026-11-05-faz2-paneller.sql',
  '2026-11-26-faz3-sertlestirme.sql',
  '2026-11-26-faz3b-karakter.sql',
  '2026-11-26-faz3c-sikayet.sql',
  '2026-11-28-faz3d-hatirlatma.sql',
  '2026-11-29-faz3e-konum-duzeltme.sql',
  '2026-11-30-faz4a-saatler.sql',
  '2026-11-30-faz4b-etiketler.sql',
  '2026-11-30-faz4c-faydali.sql',
  '2026-11-30-faz4d-fotograflar.sql',
  '2026-11-30-faz4e-sahip-cevabi.sql',
  '2026-12-01-faz4f-admin.sql',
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
    last_sign_in_at timestamptz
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
  if (f === 'schema.sql') sql = sql.replace('create extension if not exists pgcrypto;', '');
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
await deny('öğrenci', 'listede olmayan renk numarası yazamaz', `update profiles set avatar = '{"skin":9}' where id = '${U.ali}' returning id`);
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
// HESAP SİLME: kod kayıtları kimliksiz kalır (Faz 3)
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
// ŞİKAYET / BİLDİRİM (Faz 3c)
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
// DOĞRULAMA HATIRLATMASI (Faz 3d)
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
// ÇALIŞMA SAATLERİ (Faz 4a)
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
// ÖĞRENCİ ETİKETLERİ (Faz 4b)
// =====================================================================
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where user_id = '${U.ali}' and venue_id = '${V2}'`);
await as('ali');
await allow('öğrenci', 'kendi yorumuna etiket ekler', `update reviews set tags = array['priz','sessiz','priz'] where user_id = '${U.ali}' and venue_id = '${V2}' returning tags`,
  (r) => JSON.stringify(r.rows[0]?.tags) === '["priz","sessiz"]');
await deny('öğrenci', 'listede olmayan etiket yazamaz', `update reviews set tags = array['berbat'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await deny('öğrenci', '5ten fazla etiket yazamaz', `update reviews set tags = array['priz','wifi','sessiz','grup','gece','hizli'] where user_id = '${U.ali}' and venue_id = '${V2}' returning id`);
await deny('öğrenci', 'başkasının yorumuna etiket yazamaz', `update reviews set tags = array['priz'] where user_id <> '${U.ali}' returning id`);
await allow('öğrenci', 'yorum akışında etiketleri görür', `select tags from review_feed where venue_id = '${V2}' and is_mine`, (r) => r.rows[0]?.tags?.includes('sessiz'));
await as('anon');
await allow('misafir', 'mekan etiket sayılarını görür (kimliksiz toplam)', `select tag_counts from venue_stats where venue_id = '${V2}'`, (r) => r.rows[0]?.tag_counts?.priz >= 1);
await db.exec(`reset role; update reviews set hidden_at = now(), hidden_reason = 'admin' where user_id = '${U.ali}' and venue_id = '${V2}'`);
await allow('misafir', 'gizlenen yorumun etiketleri sayılmaz', `select tag_counts from venue_stats where venue_id = '${V2}'`, (r) => !r.rows[0]?.tag_counts?.sessiz);
await db.exec(`reset role; update reviews set hidden_at = null, hidden_reason = null where user_id = '${U.ali}' and venue_id = '${V2}'`);

// =====================================================================
// FAYDALI OYU (Faz 4c)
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
// MEKAN FOTOĞRAFLARI (Faz 4d)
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
// SAHİP CEVABI (Faz 4e)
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
// ŞEMA: eski kampüs alanları kaldırıldı (Faz 3)
// =====================================================================
await db.exec('reset role');
await deny('şema', 'universities tablosunda eski kampüs alanları yok', `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'universities' and column_name in ('campus_name', 'lat', 'lng')`);
await allow('şema', 'ana kampüsler campuses tablosunda', `select count(*)::int as n from campuses where name in ('Tepekent Yerleşkesi', 'Ayazağa Yerleşkesi', 'Rumelifeneri Kampüsü')`, (r) => r.rows[0].n === 3);
{
  const r = await run(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`);
  check('şema', 'Faz 3 sonrası misafirin çalıştırabildiği fonksiyon yok', r.ok && r.rows.length === 0, r.ok ? r.rows.map((x) => x.proname).join(', ') : r.error);
}

// =====================================================================
// ADMİN (Faz 4f): öğrenci sayılmaz; "Uğrak ekibi" notu; Gmail ile admin daveti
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
// SON KİLİT: eski bir dosya sonradan tekrar çalıştırılırsa yetkiler bozulur;
// son-kilit.sql bunu düzeltir. (2026-12-01: mekan sahibi cevap yazamıyordu.)
// =====================================================================
{
  await db.exec('reset role');
  const canReply = async () =>
    (await run(`select has_function_privilege('authenticated', 'public.reply_to_review(uuid, text)', 'EXECUTE') as ok`)).rows[0].ok;
  // Hata senaryosu: faz4d, faz4e'den SONRA tekrar çalıştırılıyor
  await db.exec(fs.readFileSync(path.join(dir, '2026-11-30-faz4d-fotograflar.sql'), 'utf8'));
  check('son kilit', 'eski dosya tekrar çalışınca cevap yetkisi düşer (hata yeniden üretildi)', (await canReply()) === false);
  await db.exec(fs.readFileSync(path.join(dir, 'son-kilit.sql'), 'utf8'));
  check('son kilit', 'son-kilit.sql cevap yetkisini geri getirir', (await canReply()) === true);
  await as('mekan');
  await allow('son kilit', 'mekan sahibi yine cevap yazabilir', reply('Tekrar teşekkürler!'));
  await db.exec('reset role');
  // Liste, en son dosyanın (faz4e) verdiği yetkilerle birebir aynı olmalı
  const grants = (f) =>
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => /^(grant|revoke) execute on function/.test(l)).map((l) => l.replace(/\s+/g, ' ').trim());
  const last = SQL_FILES[SQL_FILES.length - 1];
  check('son kilit', `son-kilit.sql listesi ${last} ile aynı`, JSON.stringify(grants('son-kilit.sql')) === JSON.stringify(grants(last)));
  const r = await run(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')`);
  check('son kilit', 'son kilitten sonra da misafirin çalıştırabildiği fonksiyon yok', r.ok && r.rows.length === 0);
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
