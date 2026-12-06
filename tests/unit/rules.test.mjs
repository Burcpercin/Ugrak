import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLatLng, normalizeCode, validateCampaign, validateVenue, inIstanbul } from '../../src/lib/rules.ts';

test('parseLatLng: Google Haritalar biçimleri', () => {
  assert.deepEqual(parseLatLng('41.0627, 28.5937'), { lat: 41.0627, lng: 28.5937 });
  assert.deepEqual(parseLatLng('  41.0627 28.5937 '), { lat: 41.0627, lng: 28.5937 });
  assert.deepEqual(parseLatLng('41,0627 28,5937'), { lat: 41.0627, lng: 28.5937 });
  assert.deepEqual(parseLatLng('https://www.google.com/maps/@41.0627,28.5937,17z'), { lat: 41.0627, lng: 28.5937 });
  assert.deepEqual(parseLatLng('https://maps.google.com/?q=41.06,28.59'), { lat: 41.06, lng: 28.59 });
  assert.equal(parseLatLng('Kadıköy'), null);
  assert.equal(parseLatLng(''), null);
});

test('parseLatLng: mekan bağlantısında ekran merkezi değil pin alınır', () => {
  const url = 'https://www.google.com/maps/place/Tepe+%C3%87ay/@41.0500,28.5000,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d41.0547!4d28.5003';
  assert.deepEqual(parseLatLng(url), { lat: 41.0547, lng: 28.5003 });
});

test('normalizeCode', () => {
  assert.equal(normalizeCode('k7mq2x'), 'K7MQ2X');
  assert.equal(normalizeCode('UGRAK:ab12-cd'), 'AB12CD');
  assert.equal(normalizeCode(' ab 12 cd '), 'AB12CD');
  assert.equal(normalizeCode('ABC'), null);
  assert.equal(normalizeCode('ABCDEFG'), null);
});

test('validateCampaign sınırları', () => {
  const now = Date.parse('2026-12-07T10:00:00Z');
  const D = 24 * 3600 * 1000;
  const ok = { title: 'Öğrenci menüsü', discount_text: '%20 indirim', description: null, starts_at: new Date(now).toISOString(), ends_at: new Date(now + 7 * D).toISOString() };
  assert.equal(validateCampaign(ok, now), null);
  assert.match(validateCampaign({ ...ok, title: 'x' }, now), /Başlık/);
  assert.match(validateCampaign({ ...ok, discount_text: '  ' }, now), /İndirim/);
  assert.match(validateCampaign({ ...ok, starts_at: new Date(now - 60 * 60 * 1000).toISOString() }, now), /geçmişte/);
  assert.match(validateCampaign({ ...ok, starts_at: new Date(now + 31 * D).toISOString(), ends_at: new Date(now + 32 * D).toISOString() }, now), /30 gün/);
  assert.match(validateCampaign({ ...ok, ends_at: ok.starts_at }, now), /Bitiş/);
  assert.match(validateCampaign({ ...ok, ends_at: new Date(now + 91 * D).toISOString() }, now), /90 gün/);
  assert.equal(validateCampaign({ ...ok, ends_at: new Date(now + 90 * D).toISOString() }, now), null);
  assert.match(validateCampaign({ ...ok, starts_at: 'bozuk' }, now), /Tarihleri/);
});

test('validateVenue', () => {
  const ok = { name: 'Tepe Çay', category: 'kafe', district: 'Büyükçekmece', address: null, description: null, lat: 41.05, lng: 28.5, price_level: 1 };
  assert.equal(validateVenue(ok), null);
  assert.match(validateVenue({ ...ok, name: 'a' }), /ad/);
  assert.match(validateVenue({ ...ok, category: 'gece-kulubu' }), /Kategori/);
  assert.match(validateVenue({ ...ok, lat: 39.9, lng: 32.8 }), /İstanbul/);
  assert.match(validateVenue({ ...ok, lat: NaN }), /Konum/);
  assert.match(validateVenue({ ...ok, price_level: 4 }), /Fiyat/);
  assert.equal(inIstanbul(41.0082, 28.9784), true);
});
