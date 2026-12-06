import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapAuthError, mapDbError, parseLinkParams, linkErrorText } from '../../src/lib/api/supabaseErrors.ts';

const codeOf = (fn, msg) => {
  try {
    fn({ message: msg });
  } catch (e) {
    return e.code;
  }
  throw new Error('hata fırlatmadı');
};

test('mapAuthError', () => {
  assert.equal(codeOf(mapAuthError, 'Invalid login credentials'), 'CREDENTIALS');
  assert.equal(codeOf(mapAuthError, 'Email not confirmed'), 'NOT_CONFIRMED');
  assert.equal(codeOf(mapAuthError, 'User already registered'), 'EXISTS');
  assert.equal(codeOf(mapAuthError, 'Database error saving new user'), 'DOMAIN');
  assert.equal(codeOf(mapAuthError, 'For security purposes, you can only request this after 37 seconds.'), 'RATE');
  assert.equal(codeOf(mapAuthError, 'Token has expired or is invalid'), 'OTP');
  // Eskiden bunlar da "Kod hatalı" görünüyordu:
  assert.equal(codeOf(mapAuthError, 'Unable to validate email address: invalid format'), 'EMAIL');
  assert.equal(codeOf(mapAuthError, 'TypeError: Failed to fetch'), 'NETWORK');
  assert.equal(codeOf(mapAuthError, 'Password should be at least 8 characters.'), 'PASSWORD');
  assert.equal(codeOf(mapAuthError, 'User is banned'), 'BANNED', 'kalıcı yasaklı giriş');
  assert.equal(codeOf(mapAuthError, ''), 'UNKNOWN');
});

test('mapDbError', () => {
  try {
    mapDbError({ message: 'UGRAK_PROFANITY: Metinde uygunsuz bir ifade var.' });
  } catch (e) {
    assert.equal(e.message, 'Metinde uygunsuz bir ifade var.');
  }
  assert.equal(codeOf(mapDbError, 'new row violates row-level security policy for table "reviews"'), 'VERIFY');
  assert.equal(codeOf(mapDbError, 'permission denied for function admin_users'), 'FORBIDDEN');
  assert.equal(codeOf(mapDbError, 'TypeError: Failed to fetch'), 'NETWORK');
  assert.equal(codeOf(mapDbError, 'new row for relation "venues" violates check constraint "venues_hours_valid"'), 'DB');
});

test('parseLinkParams: hem ?sorgu hem #parça', () => {
  const p = parseLinkParams('ugrak://?code=abc&type=recovery#access_token=x%2By&refresh_token=r&error_description=Email+link+is+invalid');
  assert.equal(p.code, 'abc');
  assert.equal(p.type, 'recovery');
  assert.equal(p.access_token, 'x+y');
  assert.equal(p.error_description, 'Email link is invalid');
  assert.deepEqual(parseLinkParams('https://ugrak.app/'), {});
  assert.equal(parseLinkParams('x://?a=%E0%A4%A').a, '%E0%A4%A', 'bozuk kodlama çökertmez');
});

test('linkErrorText', () => {
  assert.equal(linkErrorText({}), null);
  assert.match(linkErrorText({ error_code: 'otp_expired' }), /süresi dolmuş/);
  assert.match(linkErrorText({ error: 'access_denied' }), /geçersiz/);
});
