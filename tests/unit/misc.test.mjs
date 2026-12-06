import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTags, topTags, tagLabels, orderTags, tagsProblem, oppositeTag, POSITIVE_TAGS, NEGATIVE_TAGS } from '../../src/lib/tags.ts';
import { normalizeAvatar, randomAvatar, SKINS } from '../../src/lib/avatar.ts';
import { base64ToBytes } from '../../src/lib/base64.ts';
import { reportReasonLabel } from '../../src/lib/reports.ts';

test('cleanTags: bilinmeyen/tekrar atılır, en fazla 5, sıralı', () => {
  assert.deepEqual(cleanTags(['wifi', 'priz', 'wifi', 'yok', 3]), ['priz', 'wifi']);
  assert.equal(cleanTags(['priz', 'wifi', 'sessiz', 'grup', 'gece', 'hizli', 'bahce']).length, 5);
  assert.deepEqual(cleanTags('priz'), []);
});

test('topTags / tagLabels / orderTags', () => {
  assert.deepEqual(topTags({ wifi: 1, priz: 3, sessiz: 1, bilinmeyen: 9, gece: 0 }), [['priz', 3], ['sessiz', 1], ['wifi', 1]]);
  assert.deepEqual(topTags(null), []);
  assert.equal(tagLabels(['sessiz', 'priz']), 'Priz var · Sessiz');
  assert.deepEqual(orderTags(['sessiz', 'priz']), ['priz', 'sessiz']);
});

test('olumsuz etiketler: gruplar, zıtlar, kurallar', () => {
  assert.equal(POSITIVE_TAGS.length, 9);
  assert.equal(NEGATIVE_TAGS.length, 7);
  assert.equal(oppositeTag('sessiz'), 'gurultulu');
  assert.equal(oppositeTag('prizyok'), 'priz');
  assert.equal(oppositeTag('manzara'), null);
  assert.equal(tagsProblem(['priz', 'pahali']), null);
  assert.match(tagsProblem(['sessiz', 'gurultulu']), /birlikte/);
  assert.match(tagsProblem(['priz', 'wifi', 'grup', 'pahali', 'kalabalik', 'yavas']), /En fazla 5/);
  assert.deepEqual(topTags({ priz: 2, pahali: 5, sessiz: 1 }, 9, 'pos'), [['priz', 2], ['sessiz', 1]]);
  assert.deepEqual(topTags({ priz: 2, pahali: 5 }, 9, 'neg'), [['pahali', 5]]);
});

test('normalizeAvatar: dışarıdan gelen veri temizlenir', () => {
  const a = normalizeAvatar({ skin: 99, hairStyle: '<script>', hairColor: 1.5, shirt: -1, glasses: true, evil: 'x', bg: 3 });
  assert.equal(a.skin, 0);
  assert.equal(a.hairStyle, 'kisa');
  assert.equal(a.hairColor, 0);
  assert.equal(a.shirt, 0);
  assert.equal(a.glassesType, 'kare', 'eski sürümdeki glasses:true korunur');
  assert.equal(a.bg, 3);
  assert.equal('evil' in a, false);
  assert.deepEqual(normalizeAvatar(null), normalizeAvatar({}));
  for (let i = 0; i < 200; i++) {
    const r = randomAvatar();
    assert.deepEqual(normalizeAvatar(r), r);
    assert.ok(r.skin < SKINS.length);
  }
});

test('base64ToBytes Node Buffer ile aynı sonucu verir', () => {
  for (let len = 0; len < 64; len++) {
    const bytes = Buffer.from(Array.from({ length: len }, (_, i) => (i * 37 + len * 11) & 255));
    const b64 = bytes.toString('base64');
    assert.deepEqual(Buffer.from(base64ToBytes(b64)), bytes, `uzunluk ${len}`);
    // satır sonlu / dolgusuz hâller
    assert.deepEqual(Buffer.from(base64ToBytes(b64.replace(/=+$/, ''))), bytes, `dolgusuz ${len}`);
    assert.deepEqual(Buffer.from(base64ToBytes(b64.replace(/(.{8})/g, '$1\n'))), bytes, `satırlı ${len}`);
  }
});

test('reportReasonLabel', () => {
  assert.equal(reportReasonLabel('spam'), 'Reklam / spam');
  assert.equal(reportReasonLabel('bilinmeyen'), 'bilinmeyen');
});
