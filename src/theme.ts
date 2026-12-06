import { tr } from '@/i18n';
// Uğrak görsel dili: retro-pixel. Kalın çerçeve, sert gölge; lacivert + limon.
//
// Renk adları eski paletten kaldı (blue/orange…), anlamları:
//   blue        → ana renk (lacivert): düğmeler, seçili öğeler
//   orange      → vurgu (limon): kampanyalar, "Kayıt ol", seçili sekme ZEMİNİ
//                 (üstüne her zaman ink yazılır; yazı/ikon rengi olarak accentText kullan)
//   yellow      → puan ve durum için amber (3-4 arası puan, "beklemede" vb.)
//   amberSoft   → uyarı kutuları (süresi dolan doğrulama, uyarı bildirimi…); paletle uyumlu açık limon

const LIGHT = {
  bg: '#E6EAF5',
  paper: '#F3F5FB',
  card: '#FFFFFF',
  ink: '#14182B',
  muted: '#5B6178',
  line: '#14182B',
  blue: '#1E3A8A',
  blueSoft: '#E0E7FF',
  orange: '#C6F432',
  orangeSoft: '#EEFAC8',
  /** Vurgu rengi yazı/ikon olarak (açık zeminde okunur zeytin yeşili) */
  accentText: '#4D7C0F',
  green: '#2E9E4F',
  greenSoft: '#D9F2DF',
  red: '#D9443A',
  redSoft: '#FBDCD9',
  yellow: '#F0B429',
  /** Demo/sunum kutuları */
  yellowSoft: '#EEFAC8',
  amberSoft: '#EDF9C9',
  grey: '#DCE1EE',
  /** İnce ayraç çizgileri */
  divider: '#D8DDEA',
  /** Her iki temada da koyu kalan yüzey (panel kenar çubuğu, tablo başlığı) */
  night: '#14182B',
  /** Bağlantı / tıklanabilir yazı rengi */
  link: '#2846A8',
};

// Koyu tema: aynı pixel dili, ters çevrilmiş. "ink" hem yazı hem çerçeve/gölge rengi
// olduğu için açık; vurgu (limon) koyu zeytine çekildi ki üstündeki açık yazı okunsun.
// Yazı/zemin karşıtlığı en az 4.5:1.
const DARK: typeof LIGHT = {
  bg: '#252F4C',
  paper: '#1A2139',
  card: '#151B2E',
  ink: '#EEF1FA',
  muted: '#A3A9C2',
  line: '#EEF1FA',
  blue: '#3451B2',
  blueSoft: '#1D2A52',
  orange: '#4F6E0C',
  orangeSoft: '#243114',
  accentText: '#C6F432',
  green: '#23793C',
  greenSoft: '#1C3A26',
  red: '#B8362D',
  redSoft: '#47201D',
  yellow: '#8A6410',
  yellowSoft: '#243114',
  amberSoft: '#2F3D14',
  grey: '#2F3854',
  divider: '#343E5C',
  night: '#0A0E1A',
  link: '#9DB4FF',
};

/** Her iki temada aynı kalan parlak limon (koyu yüzeylerde yazı/ikon için) */
export const LIME = '#C6F432';

export type ThemeName = 'acik' | 'koyu';

/**
 * Uygulamanın renkleri. Ekranlar bu nesneyi her çizimde okur; tema değişince
 * applyTheme içeriği değiştirir ve kök ağaç yeniden çizilir (src/lib/themePref.tsx).
 */
export const colors = { ...LIGHT };
export let activeTheme: ThemeName = 'acik';

export function applyTheme(t: ThemeName) {
  activeTheme = t;
  Object.assign(colors, t === 'koyu' ? DARK : LIGHT);
}

// Pixel yazı tipi: Jersey 10 (rakamları net; Pixelify Sans'ta 5 ile S aynı görünüyordu).
// Jersey 10 aynı punto değerinde Pixelify'dan ~%20 küçük göründüğü için pixel
// yazıların punto değerleri 1,2 ile çarpılarak ayarlandı.
export const fonts = {
  pixel: 'Jersey10_400Regular',
  pixelRegular: 'Jersey10_400Regular',
};

export const radius = 0; // pixel tarzı: köşe yok
export const border = 3;
export const shadow = 4;

// Kriterler: veritabanındaki sütun adları ile eşleşir.
export const CRITERIA = [
  { key: 'price', label: 'Fiyat', hint: 'Fiyat / performans' },
  { key: 'study', label: 'Ders', hint: 'Ders çalışmaya uygunluk (priz, wifi, sessizlik)' },
  { key: 'portion', label: 'Porsiyon', hint: 'Porsiyon büyüklüğü' },
  { key: 'vibe', label: 'Ortam', hint: 'Ortam ve atmosfer' },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]['key'];

const CATEGORY_TR: Record<string, string> = {
  kafe: 'Kafe',
  restoran: 'Restoran',
  fastfood: 'Fast food',
  tatli: 'Tatlıcı',
  bar: 'Bar',
  'kutuphane-kafe': 'Çalışma kafe',
};
/** Kategori adları; okunurken seçili dile çevrilir (metin içinde birleştirildiğinde de doğru dil). */
export const CATEGORY_LABEL: Record<string, string> = new Proxy(CATEGORY_TR, {
  get: (o, k) => (typeof k === 'string' && k in o ? tr(o[k]) : undefined),
});

export function scoreColor(v: number | null | undefined) {
  if (v == null) return colors.grey;
  if (v >= 4) return colors.green;
  if (v >= 3) return colors.yellow;
  return colors.red;
}
