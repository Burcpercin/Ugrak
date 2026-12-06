import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHours, openState, openLabel, hoursProblem, dayText, istanbulNow } from '../../src/lib/hours.ts';

// İstanbul = UTC+3. 2026-12-07 Pazartesi.
const ist = (isoLocal) => new Date(new Date(isoLocal + 'Z').getTime() - 3 * 3600 * 1000);

test('istanbulNow: telefonun saat diliminden bağımsız gün/dakika', () => {
  assert.deepEqual(istanbulNow(ist('2026-12-07T00:30:00')), { day: 0, minute: 30 });
  assert.deepEqual(istanbulNow(ist('2026-12-13T23:59:00')), { day: 6, minute: 23 * 60 + 59 });
});

test('normalizeHours: bozuk günler kapalı sayılır', () => {
  assert.equal(normalizeHours(null), null);
  assert.equal(normalizeHours([]), null);
  const h = normalizeHours({ pzt: ['09:00', '23:00'], sal: ['9:00', '23:00'], car: ['24:00', '02:00'], per: ['10:00', '10:00'], cum: 'x' });
  assert.deepEqual(h.pzt, ['09:00', '23:00']);
  for (const d of ['sal', 'car', 'per', 'cum', 'cmt', 'paz']) assert.equal(h[d], null, d);
});

test('openState: normal gün', () => {
  const h = { pzt: ['09:00', '23:00'] };
  assert.deepEqual(openState(h, ist('2026-12-07T10:00:00')), { known: true, open: true, until: '23:00' });
  assert.deepEqual(openState(h, ist('2026-12-07T08:00:00')), { known: true, open: false, next: { day: 'pzt', at: '09:00', inDays: 0 } });
  assert.equal(openState(h, ist('2026-12-07T23:00:00')).open, false, 'kapanış dakikası kapalı');
  assert.equal(openState(null).known, false);
});

test('openState: gece yarısını geçen saatler', () => {
  const h = { pzt: ['18:00', '02:00'] };
  assert.deepEqual(openState(h, ist('2026-12-07T23:00:00')), { known: true, open: true, until: '02:00' });
  // Salı 01:00 → dünden taşan saat, açık
  assert.deepEqual(openState(h, ist('2026-12-08T01:00:00')), { known: true, open: true, until: '02:00' });
  assert.equal(openState(h, ist('2026-12-08T02:00:00')).open, false);
});

test('openState: 24 saat açık', () => {
  const h = { pzt: ['00:00', '24:00'] };
  assert.deepEqual(openState(h, ist('2026-12-07T03:00:00')), { known: true, open: true, until: null });
  assert.equal(openLabel(openState(h, ist('2026-12-07T03:00:00'))), 'Açık · 24 saat');
});

test('openLabel: bugün / yarın / gün adı / gelecek hafta', () => {
  const h = { pzt: ['09:00', '17:00'], cum: ['09:00', '17:00'] };
  assert.equal(openLabel(openState(h, ist('2026-12-07T08:00:00'))), 'Kapalı · açılış bugün 09:00');
  assert.equal(openLabel(openState(h, ist('2026-12-11T20:00:00'))), 'Kapalı · açılış Pazartesi 09:00');
  assert.equal(openLabel(openState(h, ist('2026-12-10T20:00:00'))), 'Kapalı · açılış yarın 09:00');
  // Haftada tek gün açık, o gün kapandıktan sonra: "bugün" değil
  const tek = { pzt: ['09:00', '17:00'] };
  assert.equal(openLabel(openState(tek, ist('2026-12-07T18:00:00'))), 'Kapalı · açılış gelecek Pazartesi 09:00');
  assert.equal(openLabel(openState({}, ist('2026-12-07T18:00:00'))), 'Kapalı');
});

test('hoursProblem / dayText', () => {
  assert.equal(hoursProblem(null), null);
  assert.equal(hoursProblem({ pzt: ['09:00', '02:00'], sal: null }), null);
  assert.match(hoursProblem({ pzt: ['9:00', '17:00'] }), /açılış/);
  assert.match(hoursProblem({ pzt: ['24:00', '17:00'] }), /açılış/);
  assert.match(hoursProblem({ pzt: ['09:00', '25:00'] }), /kapanış/);
  assert.match(hoursProblem({ pzt: ['09:00', '09:00'] }), /aynı olamaz/);
  assert.equal(dayText(null), 'Kapalı');
  assert.equal(dayText(['00:00', '24:00']), '24 saat açık');
  assert.equal(dayText(['09:00', '17:00']), '09:00 – 17:00');
});
