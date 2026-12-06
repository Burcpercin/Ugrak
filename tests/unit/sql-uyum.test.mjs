// Uygulamadaki kuralların veritabanındakilerle AYNI olduğunu denetler.
// Kurallar iki yerde yazılı (anında uyarı + demo modu için TS, asıl kontrol için SQL);
// biri değişip diğeri unutulursa bu test kırmızı olur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { normalizeText, findBlocked, DEFAULT_BLOCKED_TERMS } from '../../src/lib/profanity.ts';
import { hoursProblem, normalizeHours } from '../../src/lib/hours.ts';
import { TAGS } from '../../src/lib/tags.ts';
import { REVIEW_REPORT_REASONS, VENUE_REPORT_REASONS } from '../../src/lib/reports.ts';
import { SCREEN_LABEL, screenOf } from '../../src/lib/screens.ts';

const sql = (f) => fs.readFileSync(new URL(`../../supabase/${f}`, import.meta.url), 'utf8');
const KUFUR = sql('2026-12-04-faz5e-kufur-filtresi.sql');
const SAAT = sql('2026-11-30-faz4a-saatler.sql');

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
  const tags = sql('2026-11-30-faz4b-etiketler.sql').match(/tags <@ array\[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(TAGS.map((t) => t.key), tags);

  const sik = sql('2026-11-26-faz3c-sikayet.sql');
  const reasons = [...sik.matchAll(/and reason in \(([^)]+)\)/g)].map((m) => m[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1)));
  assert.deepEqual(REVIEW_REPORT_REASONS.map((r) => r.key), reasons[0]);
  assert.deepEqual(VENUE_REPORT_REASONS.map((r) => r.key), reasons[1]);

  const screens = sql('2026-12-04-faz5c-kullanim.sql').match(/p_screen not in \(([^)]+)\)/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(Object.keys(SCREEN_LABEL).sort(), [...screens].sort());
});

test('screenOf', () => {
  assert.equal(screenOf('/'), 'kesfet');
  assert.equal(screenOf('/mekan/abc'), 'mekan');
  assert.equal(screenOf('/giris'), null, 'listede olmayan ekran sayılmaz');
});
