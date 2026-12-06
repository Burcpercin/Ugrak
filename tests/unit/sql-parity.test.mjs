// Uygulamadaki kuralların veritabanındakilerle AYNI olduğunu denetler.
// Kurallar iki yerde yazılı (anında uyarı + demo modu için TS, asıl kontrol için SQL);
// biri değişip diğeri unutulursa bu test kırmızı olur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { normalizeText, findBlocked, DEFAULT_BLOCKED_TERMS } from '../../src/lib/profanity.ts';
import { hoursProblem, normalizeHours } from '../../src/lib/hours.ts';
import { TAGS, TAG_CONFLICTS, MAX_TAGS, tagsProblem } from '../../src/lib/tags.ts';
import { REVIEW_REPORT_REASONS, VENUE_REPORT_REASONS } from '../../src/lib/reports.ts';
import { SCREEN_LABEL, screenOf } from '../../src/lib/screens.ts';

const sql = (f) => fs.readFileSync(new URL(`../../supabase/${f}`, import.meta.url), 'utf8');
const KUFUR = sql('migrations/20_profanity_filter.sql');
const SAAT = sql('migrations/10_opening_hours.sql');

const db = new PGlite();
await db.exec(KUFUR.match(/create or replace function public\.ugrak_norm[\s\S]*?\$\$;/)[0]);
const check = SAAT.match(/add constraint venues_hours_valid check \(([\s\S]*?)\n\);/)[1];
await db.exec(`create table t (hours jsonb, constraint venues_hours_valid check (${check}));`);

const norm = async (s) => (await db.query('select public.ugrak_norm($1) as n', [s])).rows[0].n;

test('ugrak_norm (SQL) = normalizeText (TS)', async () => {
  const samples = [
    'SİKTİR', 'S1kt1r', 'siiiiktir', 'Şerefsiz', 'IRMAK', 'Iğdır', 'ÇÖĞÜŞ', '@mk', '$alak!', '0r0spu', '57k',
    'Mükemmel pide', 'sıkıştım', 'Kasımpaşa’da 23:00’e', 'aaaa bbbb', 'İİİ III', '', '7/24 açık!!!',
  ];
  for (const s of samples) assert.equal(await norm(s), normalizeText(s), JSON.stringify(s));
});

test('varsayılan yasaklı liste SQL tohum listesiyle aynı', async () => {
  const seed = KUFUR.match(/insert into public\.blocked_terms \(term, mode\) values([\s\S]*?)on conflict/)[1];
  const rows = [...seed.matchAll(/\('([^']+)',\s*'(exact|prefix)'\)/g)];
  const fromSql = await Promise.all(rows.map(async ([, term, mode]) => `${await norm(term)}:${mode}`));
  const fromTs = DEFAULT_BLOCKED_TERMS.map((b) => `${b.term}:${b.mode}`);
  assert.deepEqual([...new Set(fromTs)].sort(), [...new Set(fromSql)].sort());
  // Her terim kendini yakalamalı (normalleştirme sonrası liste kuralına uyuyor mu)
  for (const b of DEFAULT_BLOCKED_TERMS) assert.ok(findBlocked(b.term, DEFAULT_BLOCKED_TERMS), b.term);
});

test('saat kuralı: hoursProblem (TS) = venues_hours_valid (SQL)', async () => {
  const cases = [
    {}, { pzt: null }, { pzt: ['09:00', '17:00'] }, { pzt: ['18:00', '02:00'] }, { pzt: ['00:00', '24:00'] },
    { pzt: ['9:00', '17:00'] }, { pzt: ['24:00', '02:00'] }, { pzt: ['09:00', '24:00'] }, { pzt: ['09:00', '24:01'] },
    { pzt: ['09:00', '09:00'] }, { pzt: ['23:59', '00:00'] }, { pzt: ['25:00', '01:00'] }, { pzt: ['09:60', '10:00'] },
    { cum: ['10:00', '22:00'], cmt: ['10:00', '03:00'], paz: null },
  ];
  for (const h of cases) {
    let dbOk = true;
    try {
      await db.query('insert into t values ($1)', [JSON.stringify(h)]);
    } catch {
      dbOk = false;
    }
    assert.equal(hoursProblem(h) === null, dbOk, JSON.stringify(h));
    // Veritabanının kabul ettiği her şey uygulamada da aynen okunmalı
    if (dbOk) for (const [d, v] of Object.entries(h)) assert.deepEqual(normalizeHours(h)[d], v ?? null, JSON.stringify(h));
  }
});

test('etiketler, şikayet nedenleri ve ekran adları SQL ile aynı', () => {
  const tagSql = sql('migrations/23_votes_negative_tags_login_ban.sql');
  const tags = tagSql.match(/tags <@ array\[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(TAGS.map((t) => t.key), tags);
  const pairs = [...tagSql.matchAll(/not \(tags @> array\['([^']+)', '([^']+)'\]/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(TAG_CONFLICTS.map((p) => [...p]), pairs);
  assert.equal(Number(tagSql.match(/cardinality\(tags\) <= (\d+)/)[1]), MAX_TAGS);

  const sik = sql('migrations/06_reports.sql');
  const reasons = [...sik.matchAll(/and reason in \(([^)]+)\)/g)].map((m) => m[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1)));
  assert.deepEqual(REVIEW_REPORT_REASONS.map((r) => r.key), reasons[0]);
  assert.deepEqual(VENUE_REPORT_REASONS.map((r) => r.key), reasons[1]);

  const screens = sql('migrations/24_universities_stats.sql').match(/p_screen not in \(([^)]+)\)/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(Object.keys(SCREEN_LABEL).sort(), [...screens].sort());
});

test('screenOf', () => {
  assert.equal(screenOf('/'), 'kesfet');
  assert.equal(screenOf('/mekan/abc'), 'mekan');
  assert.equal(screenOf('/giris'), null, 'listede olmayan ekran sayılmaz');
});

test('etiket kuralı: tagsProblem (TS) = reviews_tags_valid (SQL)', async () => {
  const tagSql = sql('migrations/23_votes_negative_tags_login_ban.sql');
  const check = tagSql.match(/add constraint reviews_tags_valid check \(([\s\S]*?)\n\);/)[1];
  await db.exec(`create table tt (tags text[], constraint reviews_tags_valid check (${check}));`);
  const keys = TAGS.map((t) => t.key);
  // Rastgele ama tekrarlanabilir 300 seçim (çakışmalı ve 5'ten uzun olanlar dahil)
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 300; i++) {
    const pick = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 7) }, () => keys[Math.floor(rnd() * keys.length)]))];
    let dbOk = true;
    try {
      await db.query('insert into tt values ($1)', [pick]);
    } catch {
      dbOk = false;
    }
    assert.equal(tagsProblem(pick) === null, dbOk, JSON.stringify(pick));
  }
});
