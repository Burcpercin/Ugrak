// Dil desteği: kaynak koddaki her Türkçe metnin İngilizce karşılığı var mı?
// Kaynak dil Türkçe; metinler ekrana yazılırken src/i18n/en.ts sözlüğüyle çevrilir.
// Yeni bir ekran metni eklenip sözlüğe eklenmezse bu test kırmızı olur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { setLang, tr, t, upper, getLang } from '../../src/i18n/index.ts';
import { openLabel, openState } from '../../src/lib/hours.ts';

const ROOT = new URL('../../src/', import.meta.url).pathname;
const SKIP_FILES = [/lib\/avatarArt\.ts$/, /components\/Icon\.tsx$/, /theme\.ts$/, /map\/mapHtml\.ts$/, /\/i18n\//, /lib\/seed\.ts$/, /lib\/universities\.ts$/, /lib\/profanity\.ts$/];
// Bilerek çevrilmeyenler: marka, örnek veri, teknik dizgeler, geliştirici hataları
const KEEP = new Set([
  'Uğrak', 'uğrak', 'Uğrakçı', 'Türkçe', 'English', 'Panel', 'Admin', '1 km', '3 km', '10 km', '· web', '· Admin:',
  'Arial, Helvetica, sans-serif', 'System', 'DEMO', 'USED', 'FORMAT', 'DELETE', 'ADMIN', 'TR', 'EN', 'WEB', 'Web', 'Escape', 'LINK', 'NETWORK', 'UNKNOWN', 'UGRAK', 'NFD', '05xx xxx xx xx', 'K7MQ2X', 'Menlo', 'ui-monospace, Menlo, Consolas, monospace', 'V2 · {0}', 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  'useAuth, AuthProvider içinde kullanılmalı', 'useLocation, LocationProvider içinde kullanılmalı', '[Uğrak] Oturum okunamadı:',
  'Ugrak/1.0 (+https://github.com/Burcpercin/Ugrak)', 'window.UGRAK_MAP && window.UGRAK_MAP.receive({0}); true;',
  // demo örnek başvuru notları (kullanıcı içeriği gibi)
  'Arel Tepekent’e 5 dakika, öğrencilere %15 indirim düşünüyoruz.', 'Telefonla görüşüldü, menü fotoğraflarını bekliyoruz.', '24 saat açığız.',
]);
const TR = /[çğıöşüÇĞİÖŞÜ]/;
const looksText = (s) => {
  const x = s.trim();
  if (!x || !/[A-Za-zçğıöşüÇĞİÖŞÜ]/.test(x)) return false;
  if (/^(\/|#|\.|@|https?:|ugrak:|exp:|window\.)/.test(x) && !/\s/.test(x)) return false;
  if (/^[a-z0-9_\-.]+$/.test(x) && !TR.test(x)) return false;
  if (/^[A-Z_]+$/.test(x) && (x.includes('_') || x.length < 3)) return false; // HATA_KODU; büyük harfli kelimeler (KAYDET) metindir
  return TR.test(x) || /\s/.test(x) || /^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$/.test(x) || /^[A-ZÇĞİÖŞÜ0-9 ]{3,}$/.test(x);
};

function sourceTexts() {
  const files = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !SKIP_FILES.some((r) => r.test(p))) files.push(p);
    }
  })(ROOT);
  const out = new Map();
  for (const f of files) {
    const src = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (s) => {
      const k = s.replace(/\s+/g, ' ').trim();
      if (!out.has(k)) out.set(k, path.relative(ROOT, f));
    };
    const visit = (n) => {
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isLiteralTypeNode(n)) return;
      if (ts.isJsxText(n)) {
        if (looksText(n.text)) add(n.text);
      } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        const p = n.parent;
        if (p && ts.isPropertyAssignment(p) && p.name === n) return;
        if (p && ts.isElementAccessExpression(p)) return;
        if (looksText(n.text)) add(n.text);
      } else if (ts.isTemplateExpression(n)) {
        let s = n.head.text;
        n.templateSpans.forEach((sp, i) => (s += `{${i}}` + sp.literal.text));
        if (looksText(s.replace(/\{\d+\}/g, 'X'))) add(s);
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return out;
}

const probe = (k) => k.replace(/\{(\d)\}/g, (_, i) => ['7', 'X', 'Y', 'Z'][i]);
// "{0} · {1}" gibi sadece yer tutucu ve noktalama içeren şablonlar çevrilecek metin değildir
const onlyGlue = (k) => !/[A-Za-zçğıöşüÇĞİÖŞÜ]{2,}/.test(k.replace(/\{\d\}/g, ''));

test('kaynak koddaki her ekran metninin İngilizcesi var', () => {
  setLang('en');
  const missing = [];
  for (const [k, file] of sourceTexts()) {
    if (KEEP.has(k) || onlyGlue(k)) continue;
    if (file === 'lib/api/demo.ts' && !/[.!?:]$/.test(k)) continue; // demo örnek verisi (ad, semt...)
    if (tr(probe(k)) === probe(k)) missing.push(`${file}: ${k}`);
  }
  setLang('tr');
  assert.deepEqual(missing, [], `Sözlükte olmayan metinler (src/i18n/en.ts):\n${missing.join('\n')}`);
});

test('veritabanının hata mesajlarının İngilizcesi var', () => {
  setLang('en');
  const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;
  const msgs = new Set();
  for (const f of fs.readdirSync(dir)) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/UGRAK_[A-Z_]+: ([^'%]+?)'/g)) msgs.add(m[1].trim());
  }
  const missing = [...msgs].filter((m) => tr(m) === m);
  setLang('tr');
  assert.deepEqual(missing, []);
});

test('çeviri mekanizması: kalıp, iç içe parça, çoğul, boşluk', () => {
  setLang('en');
  assert.equal(tr('Puan'), 'Rating');
  assert.equal(tr('  Puan '), '  Rating ', 'baştaki/sondaki boşluk korunur');
  assert.equal(tr('Kapalı · açılış yarın 09:00'), 'Closed · opens tomorrow 09:00', 'yakalanan parça da çevrilir');
  // 2026-12-07 Pazartesi 18:00 (İstanbul), sadece pazartesi açık mekan
  const at = new Date(Date.UTC(2026, 11, 7, 15, 0));
  assert.equal(openLabel(openState({ pzt: ['09:00', '17:00'] }, at)), 'Closed · opens next Monday 09:00');
  assert.equal(openLabel(openState({ pzt: ['09:00', '19:00'] }, at)), 'Open · closes 19:00');
  assert.equal(tr('1 doğrulanmış yorum'), '1 verified review');
  assert.equal(tr('3 doğrulanmış yorum'), '3 verified reviews');
  assert.equal(t('Hoş geldin, {0}!', 'Deniz'), 'Welcome, Deniz!');
  assert.equal(tr('Sözlükte olmayan bir cümle'), 'Sözlükte olmayan bir cümle', 'bilinmeyen metin olduğu gibi kalır');
  assert.equal(upper('Şimdi açık'), 'OPEN NOW');
  setLang('tr');
  assert.equal(getLang(), 'tr');
  assert.equal(tr('Puan'), 'Puan', 'Türkçede dokunulmaz');
  assert.equal(upper('istanbul'), 'İSTANBUL', 'Türkçe büyük harf kuralı');
});

test('İngilizce karşılıklarda Türkçe karakter kalmamış (özel adlar hariç)', () => {
  const src = fs.readFileSync(new URL('../../src/i18n/en.ts', import.meta.url), 'utf8');
  const values = [...src.matchAll(/^\s+"(?:[^"\\]|\\.)*": (?:"((?:[^"\\]|\\.)*)"|plural\("((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\))/gm)].flatMap((m) => [m[1], m[2], m[3]].filter(Boolean));
  const allowed = /Uğrak|UĞRAK|Büyükçekmece|ş\/ç\/ğ\/ü\/ö|Türkçe/;
  const bad = values.filter((v) => TR.test(v.replace(/Uğrak|Büyükçekmece|ş\/ç\/ğ\/ü\/ö|Türkçe|İstanbul Arel/g, '')) && !allowed.test(v));
  assert.deepEqual(bad, []);
});
