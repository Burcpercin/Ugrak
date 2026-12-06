import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, findBlocked, DEFAULT_BLOCKED_TERMS } from '../../src/lib/profanity.ts';

const T = DEFAULT_BLOCKED_TERMS;

test('normalizeText', () => {
  assert.equal(normalizeText('SİKTİR'), 'siktir');
  assert.equal(normalizeText('S1kt1r'), 'siktir');
  assert.equal(normalizeText('siiiiktir'), 'siktir');
  assert.equal(normalizeText('Şerefsiz'), 'serefsiz');
  assert.equal(normalizeText('IRMAK'), 'ırmak', 'büyük I → ı');
  assert.equal(normalizeText(null), '');
});

test('yakalananlar (oyunlu yazımlar dahil)', () => {
  for (const t of ['siktir git', 'ŞEREFSİZ adam', 'tam bir $alak', 'amk ya', 'p1ç', 'FUCKING', 'siiiiktir', 'S1KT1R', 'Orospu çocuğu'])
    assert.ok(findBlocked(t, T), t);
});

test('masum kelimeler yakalanmaz', () => {
  for (const t of [
    'Burada çok sıkıştım ama yemekler güzel',
    'sıkıntı yok, sikke koleksiyonu da var',
    'Ocak ayında gittim, çok sakin',
    'Mükemmel pide, amca çok ilgili',
    'Mekan Kasımpaşa’da, saat 23:00’e kadar açık',
    'hakkı var, aşçı süper',
    'Şık bir kafe; sık sık geliyoruz',
  ])
    assert.equal(findBlocked(t, T), null, t);
});

test('bilinen boşluk: noktalı yazım kelimeyi böler (belgelenmiş davranış)', () => {
  // Noktalama kelimeyi parçaladığı için "s.i.k.t.i.r" yakalanmaz; filtre kelime bazında çalışır.
  assert.equal(findBlocked('s.i.k.t.i.r', T), null);
});

test('admin listesi: maskeleme ve toplu ekleme', async () => {
  const { maskTerm, parseTerms } = await import('../../src/lib/profanity.ts');
  assert.equal(maskTerm('salak'), 's***k');
  assert.equal(maskTerm('aq'), 'a*');
  assert.deepEqual(parseTerms('Salak, APTAL; salak ,, '), { ok: ['salak', 'aptal'], bad: [] });
  assert.deepEqual(parseTerms('iki kelime, x').bad, ['iki kelime', 'x']);
});
