import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkStudentEmail, universityForEmail, distanceMeters, formatDistance, STATIC_CAMPUSES, STATIC_UNIVERSITIES, UNIVERSITIES, normalizeDomains, setUniversities, universityById, universityProblem } from '../../src/lib/universities.ts';
import { inIstanbul } from '../../src/lib/rules.ts';

test('checkStudentEmail', () => {
  const r = checkStudentEmail('  Ali@IstanbulArel.edu.tr ');
  assert.equal(r.ok, true);
  assert.equal(r.university.short_name, 'Arel');
  assert.equal(checkStudentEmail('ogr@std.yildiz.edu.tr').university.short_name, 'YTÜ', 'alt alan adı');
  assert.equal(checkStudentEmail('a@boun.edu.tr').university.short_name, 'Boğaziçi', 'ikinci alan adı');
  assert.match(checkStudentEmail('ali@gmail.com').reason, /edu\.tr/);
  assert.match(checkStudentEmail('ali@metu.edu.tr').reason, /İstanbul/);
  assert.match(checkStudentEmail('ali@').reason, /Geçerli/);
  // "edu.tr" ile biten ama listedeki alan adının alt alanı olmayan adres
  assert.equal(universityForEmail('x@notitu.edu.tr'), null);
});

test('üniversite ve kampüs koordinatları İstanbul içinde, kimlikler tekil', () => {
  for (const c of STATIC_CAMPUSES) assert.ok(inIstanbul(c.lat, c.lng), c.name);
  assert.equal(new Set(STATIC_CAMPUSES.map((c) => c.id)).size, STATIC_CAMPUSES.length);
  const domains = UNIVERSITIES.flatMap((u) => u.domains);
  assert.equal(new Set(domains).size, domains.length, 'aynı alan adı iki üniversitede');
});

test('distanceMeters / formatDistance', () => {
  assert.equal(distanceMeters(41, 29, 41, 29), 0);
  // 1 derece enlem ≈ 111.2 km
  assert.ok(Math.abs(distanceMeters(41, 29, 42, 29) - 111195) < 100);
  assert.equal(formatDistance(234), '230 m');
  assert.equal(formatDistance(1234), '1.2 km');
  assert.equal(formatDistance(12345), '12 km');
});

test('.edu.tr dışındaki üniversite alan adı (Sabancı) ve yeni eklenenler', () => {
  assert.equal(checkStudentEmail('ali@sabanciuniv.edu').university.short_name, 'Sabancı');
  assert.equal(checkStudentEmail('ali@ogr.iuc.edu.tr').university.short_name, 'İÜC');
  assert.equal(checkStudentEmail('ali@ogr.demiroglu.bilim.edu.tr').university.short_name, 'Demiroğlu');
  assert.equal(checkStudentEmail('ali@bahcesehir.edu.tr').university.short_name, 'BAU');
  assert.match(checkStudentEmail('ali@hotmail.com').reason, /edu\.tr/);
  assert.ok(UNIVERSITIES.length >= 55);
});

test('yedek liste veritabanı tohumuyla aynı (24_universities_stats)', () => {
  const sql = fs.readFileSync(new URL('../../supabase/migrations/24_universities_stats.sql', import.meta.url), 'utf8');
  const seed = [...sql.matchAll(/\('([^']+)',\s+'([^']+)',\s+array\[([^\]]+)\]\)/g)].map((m) => ({
    name: m[1], short: m[2], domains: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]),
  }));
  assert.ok(seed.length >= 40);
  for (const s of seed) {
    const u = STATIC_UNIVERSITIES.find((x) => x.name === s.name);
    assert.ok(u, s.name);
    assert.equal(u.short_name, s.short);
    assert.deepEqual([...u.domains].sort(), [...s.domains].sort(), s.name);
  }
});

test('üniversite kuralları (veritabanı tetikleyicisinin eşi)', () => {
  const all = STATIC_UNIVERSITIES;
  const base = { name: 'Deneme Üniversitesi', short_name: 'Deneme', domains: ['deneme-uni.edu.tr'] };
  assert.equal(universityProblem(base, all), null);
  assert.deepEqual(normalizeDomains([' @Deneme.EDU.TR ', 'https://www.deneme.edu.tr/', 'deneme.edu.tr']), ['deneme.edu.tr']);
  assert.match(universityProblem({ ...base, domains: ['edu.tr'] }, all), /uzantı/);
  assert.match(universityProblem({ ...base, domains: ['gmail.com'] }, all), /Herkese açık/);
  assert.match(universityProblem({ ...base, domains: ['itu.edu.tr'] }, all), /çakışıyor/);
  assert.match(universityProblem({ ...base, domains: ['ogr.itu.edu.tr'] }, all), /çakışıyor/);
  assert.match(universityProblem({ ...base, domains: ['bilim.edu.tr'] }, all), /çakışıyor/);
  assert.match(universityProblem({ ...base, domains: ['kötü alan'] }, all), /Geçersiz/);
  assert.match(universityProblem({ ...base, domains: [] }, all), /En az 1/);
  assert.match(universityProblem({ ...base, name: 'koç üniversitesi' }, all), /zaten var/);
  assert.match(universityProblem({ ...base, name: 'Ün' }, all), /3-100/);
  // Kendi alan adıyla düzenlenince çakışma sayılmaz
  const itu = all.find((u) => u.short_name === 'İTÜ');
  assert.equal(universityProblem({ ...itu }, all), null);
});

test('veritabanından gelen liste yerleşir, yedek kampüs bilgisi korunur', () => {
  const before = UNIVERSITIES.map((u) => ({ ...u }));
  setUniversities([
    { id: 1, name: 'İstanbul Arel Üniversitesi', short_name: 'Arel', domains: ['istanbularel.edu.tr'] },
    { id: 99, name: 'Yeni Üniversite', short_name: 'Yeni', domains: ['yeni.edu.tr'] },
  ]);
  assert.equal(UNIVERSITIES.length, 2);
  assert.equal(universityById(1).campus_name, 'Tepekent Yerleşkesi');
  assert.equal(checkStudentEmail('a@yeni.edu.tr').university.id, 99);
  assert.equal(universityForEmail('a@itu.edu.tr'), null, 'listeden çıkan üniversite kabul edilmez');
  setUniversities([]); // boş liste yok sayılır
  assert.equal(UNIVERSITIES.length, 2);
  setUniversities(before);
});
