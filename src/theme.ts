// Uğrak görsel dili: retro-pixel. Kalın siyah çerçeve, sert gölge, mavi + turuncu.

const LIGHT = {
  bg: '#FFF4DE',
  paper: '#FFFBF2',
  card: '#FFFFFF',
  ink: '#1B1B1B',
  muted: '#6A6257',
  line: '#1B1B1B',
  blue: '#2F6FDE',
  blueSoft: '#DCE8FF',
  orange: '#F28C28',
  orangeSoft: '#FFE6CC',
  green: '#2E9E4F',
  greenSoft: '#D9F2DF',
  red: '#D9443A',
  redSoft: '#FBDCD9',
  yellow: '#F7C548',
  /** Demo/sunum kutuları */
  yellowSoft: '#FFF0A8',
  /** İnce ayraç çizgileri */
  divider: '#E2DACB',
  grey: '#E7E1D6',
  /** Her iki temada da koyu kalan yüzey (panel kenar çubuğu, tablo başlığı) */
  night: '#1B1B1B',
  /** Bağlantı / tıklanabilir yazı rengi (koyu temada daha açık mavi) */
  link: '#2F6FDE',
};

// Koyu tema: aynı pixel dili, ters çevrilmiş. "ink" hem yazı hem çerçeve/gölge rengi
// olduğu için açık krem; yumuşak renkler (Soft) koyulaştırıldı. Yazı/zemin karşıtlığı
// en az 4.5:1 olacak şekilde seçildi (turuncu üstüne krem yazı dahil).
const DARK: typeof LIGHT = {
  bg: '#15151C',
  paper: '#1E1E28',
  card: '#262632',
  ink: '#F3EEE4',
  muted: '#B4ACA2',
  line: '#F3EEE4',
  blue: '#2F62C9',
  blueSoft: '#22304F',
  orange: '#B4500E',
  orangeSoft: '#40291A',
  green: '#23793C',
  greenSoft: '#1C3A26',
  red: '#B8362D',
  redSoft: '#47201D',
  yellow: '#6E5714',
  yellowSoft: '#3A3216',
  divider: '#3A3A48',
  grey: '#34343F',
  night: '#0B0B10',
  link: '#8DB3FF',
};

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

export const CATEGORY_LABEL: Record<string, string> = {
  kafe: 'Kafe',
  restoran: 'Restoran',
  fastfood: 'Fast food',
  tatli: 'Tatlıcı',
  bar: 'Bar',
  'kutuphane-kafe': 'Çalışma kafe',
};

export function scoreColor(v: number | null | undefined) {
  if (v == null) return colors.grey;
  if (v >= 4) return colors.green;
  if (v >= 3) return colors.yellow;
  return colors.red;
}
