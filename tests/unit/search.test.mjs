import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchKey, matchesSearch } from '../../src/lib/search.ts';

test('searchKey: Türkçe karakterler ve büyük harf', () => {
  assert.equal(searchKey('  Tepe ÇAY   Ocağı '), 'tepe cay ocagi');
  assert.equal(searchKey('KADIKÖY'), 'kadikoy');
  assert.equal(searchKey('İstiklal'), 'istiklal');
  assert.equal(searchKey('Café Nero'), 'cafe nero');
  assert.equal(searchKey(null), '');
});

test('matchesSearch: Türkçe klavyesiz arama bulur', () => {
  assert.ok(matchesSearch('cay', 'Tepe Çay Ocağı'));
  assert.ok(matchesSearch('kadikoy', 'Moda', 'Kadıköy'));
  assert.ok(matchesSearch('ŞİŞLİ', 'Pide', 'Şişli'));
  assert.ok(matchesSearch('  ', 'herhangi'));
  assert.ok(!matchesSearch('besiktas', 'Kadıköy'));
});
