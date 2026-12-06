// Dil desteği (Türkçe / İngilizce).
//
// Kaynak dil Türkçe: koddaki metinler Türkçe yazılır ve sözlükte anahtar olarak
// kullanılır (src/i18n/en.ts). Çeviri, metin ekrana yazılırken yapılır
// (src/components/native.tsx içindeki Text / TextInput / Pressable). Böylece
// sunucudan ya da demo modundan gelen hata mesajları da çevrilir.
//
// Sözlükte "{0}", "{1}" içeren anahtarlar kalıptır: "{0} yorum" → "3 yorum"u yakalar.
// Yakalanan parçalar da (sözlükte varsa) çevrilir: "Kapalı · açılış {0} {1}" içindeki
// "yarın" → "tomorrow".
//
// Kullanıcıların yazdığı metinler (yorum, mekan adı, kampanya başlığı...) çevrilmez:
// ilgili Text bileşenine `raw` verilir.
import { EN } from './en';

export type Lang = 'tr' | 'en';
type Entry = string | ((...args: string[]) => string);

let lang: Lang = 'tr';
const exact = new Map<string, Entry>();
const byKey = new Map<string, Entry>(); // kalıplar dahil, anahtarın kendisiyle (t() için)
const patterns: { re: RegExp; entry: Entry; size: number }[] = [];
const cache = new Map<string, string>();

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [key, entry] of Object.entries(EN)) {
  const k = key.replace(/\s+/g, ' ').trim();
  byKey.set(k, entry);
  if (/\{\d\}/.test(k)) {
    const re = new RegExp('^' + esc(k).replace(/\\\{\d\\\}/g, '(.*?)') + '$', 's');
    patterns.push({ re, entry, size: k.replace(/\{\d\}/g, '').length });
  } else {
    exact.set(k, entry);
  }
}
// En çok sabit metin içeren kalıp önce denenir (daha özel olan kazanır)
patterns.sort((a, b) => b.size - a.size);

const fill = (entry: Entry, args: string[]) =>
  typeof entry === 'function' ? entry(...args) : entry.replace(/\{(\d)\}/g, (_, i) => args[Number(i)] ?? '');

function lookup(core: string, depth = 0): string | null {
  const hit = exact.get(core);
  if (hit !== undefined) return fill(hit, []);
  if (depth > 2) return null;
  for (const p of patterns) {
    const m = core.match(p.re);
    if (m) return fill(p.entry, m.slice(1).map((g) => lookup(g, depth + 1) ?? g));
  }
  return null;
}

/** Ekrana yazılacak metni seçili dile çevirir; sözlükte yoksa olduğu gibi döner. */
export function tr(s: string): string {
  if (lang === 'tr' || !s) return s;
  const cached = cache.get(s);
  if (cached !== undefined) return cached;
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  const core = m[2].replace(/\s+/g, ' ');
  const out = core ? (lookup(core) ?? null) : null;
  const res = out == null ? s : m[1] + out + m[3];
  cache.set(s, res);
  return res;
}

/** Kodda açıkça çevirmek için: t('{0} yorum', n) → "3 reviews". */
export function t(s: string, ...args: (string | number)[]): string {
  const filled = s.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
  if (lang === 'tr') return filled;
  const hit = byKey.get(s.replace(/\s+/g, ' ').trim());
  if (hit !== undefined) return fill(hit, args.map((a) => tr(String(a))));
  return tr(filled);
}

export const getLang = () => lang;

export function setLang(l: Lang) {
  lang = l;
  cache.clear();
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

/** Tarih/sayı biçimleri için dil kodu */
export const dateLocale = () => (lang === 'en' ? 'en-GB' : 'tr-TR');

/** Çevirip büyük harfe çevirir (Türkçede i → İ kuralıyla). */
export const upper = (s: string) => tr(s).toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en');

/** Yüzde: Türkçede %91, İngilizcede 91% */
export const pct = (n: number | string) => (lang === 'tr' ? `%${n}` : `${n}%`);

/** İlk harfi büyütür (dile göre). */
export const capFirst = (s: string) => (s ? s[0].toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en') + s.slice(1) : s);

/** Cihaz dili Türkçe değilse ilk açılışta İngilizce önerilir. */
export function deviceLang(): Lang {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale ?? 'tr';
    return loc.toLowerCase().startsWith('tr') ? 'tr' : 'en';
  } catch {
    return 'tr';
  }
}

/** Testler için: sözlükteki anahtarlar */
export const _dictionaryKeys = () => [...exact.keys(), ...patterns.map((p) => p.re.source)];
