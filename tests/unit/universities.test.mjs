import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkStudentEmail, universityForEmail, distanceMeters, formatDistance, STATIC_CAMPUSES, UNIVERSITIES } from '../../src/lib/universities.ts';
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
