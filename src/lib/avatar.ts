// Pixel karakterin seçenekleri, renkleri ve doğrulaması. Çizim: src/lib/avatarArt.ts
// (ızgara) + src/components/Avatar.tsx (SVG). Ekranlar ve veri katmanı (Supabase,
// demo, misafir) buradan kullanır. Kurallar veritabanındaki profiles_avatar_valid
// ile aynıdır (supabase/2026-12-05-faz5g-karakter.sql).
import type {
  AvatarColor,
  AvatarConfig,
  BeardStyle,
  EyeStyle,
  GlassesStyle,
  HairStyle,
  MouthStyle,
  TopStyle,
} from './types';

// ---------------------------------------------------------------- renk listeleri
// Sadece SONA ekleme yapılır: eski kayıtlar sıra numarasıyla saklanıyor.
export const SKINS = [
  '#F6D3B3', '#E3AE83', '#C08359', '#8A5536', '#FBE3CF', '#5C3A22',
  '#EBC29A', '#D19A6A', '#A86B43', '#3E2615',
];
export const HAIR_COLORS = [
  '#2A1A10', '#6B3E1F', '#C9852B', '#E8D27A', '#B23A48', '#B9B4AC', '#3B6FD8', '#E77FB0',
  '#E25B2E', '#F1EDE4', '#6C45A8', '#2E9E7A', '#14182B',
];
export const SHIRTS = [
  '#2F6FDE', '#F28C28', '#2E9E4F', '#8E44AD', '#D9443A', '#3A4252',
  '#F2C14E', '#E77FB0', '#1F8A8A', '#8B5A2B',
  '#1E3A8A', '#C6F432', '#FFFFFF', '#23232A', '#9ED3B8', '#C9B8F0', '#E9DCC4', '#8E2D3C',
];
export const EYE_COLORS = ['#5B3A1E', '#2A1A10', '#8A6A2E', '#3E8E5A', '#3B7DD8', '#7D8A99', '#C98A1B', '#7A4FB8'];
export const FRAME_COLORS = ['#14182B', '#8B5A2B', '#D9443A', '#1E3A8A', '#C9A227', '#FFFFFF', '#E77FB0', '#2E9E4F'];
export const AVATAR_BGS = [
  '#DCE8FF', '#FFE6CC', '#D9F2DF', '#FBDCE8', '#FFF1C2', '#E8DDF7', '#E7E1D6', '#D3F0EE',
  '#E6EAF5', '#EDF9C9', '#FFD9D4', '#CDE9FF',
];

/** "Daha fazla renk": 12 ton x 4 açıklık; serbest renk olarak (#RRGGBB) kaydedilir. */
export const EXTRA_COLORS: string[] = (() => {
  const out: string[] = [];
  const hues = [0, 20, 35, 50, 75, 110, 150, 180, 200, 225, 260, 300];
  for (const [s, l] of [[70, 82], [70, 62], [65, 45], [55, 28]] as const) {
    for (const h of hues) out.push(hsl(h, s, l));
  }
  out.push('#FFFFFF', '#D5D8E2', '#9AA0B4', '#5B6178', '#2C3044', '#14182B');
  return out;
})();

function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`.toUpperCase();
}

// ---------------------------------------------------------------- seçenekler
export type Opt<T> = { key: T; label: string }[];
export const HAIR_STYLES: Opt<HairStyle> = [
  { key: 'kisa', label: 'Kısa' },
  { key: 'yanayrik', label: 'Yan ayrık' },
  { key: 'cokkisa', label: 'Çok kısa' },
  { key: 'kivircik', label: 'Kıvırcık' },
  { key: 'uzun', label: 'Uzun düz' },
  { key: 'dalgali', label: 'Uzun dalgalı' },
  { key: 'atkuyrugu', label: 'At kuyruğu' },
  { key: 'topuz', label: 'Topuz' },
  { key: 'kel', label: 'Kel' },
  { key: 'bere', label: 'Bere' },
  { key: 'kep', label: 'Kep' },
];
export const EYE_STYLES: Opt<EyeStyle> = [
  { key: 'normal', label: 'Açık' },
  { key: 'mutlu', label: 'Mutlu' },
  { key: 'kirpma', label: 'Göz kırpma' },
  { key: 'uykulu', label: 'Uykulu' },
];
export const MOUTH_STYLES: Opt<MouthStyle> = [
  { key: 'gulumseme', label: 'Gülümseme' },
  { key: 'genis', label: 'Kahkaha' },
  { key: 'duz', label: 'Düz' },
  { key: 'saskin', label: 'Şaşkın' },
  { key: 'dil', label: 'Dil çıkarma' },
];
export const BEARD_STYLES: Opt<BeardStyle> = [
  { key: 'yok', label: 'Yok' },
  { key: 'biyik', label: 'Bıyık' },
  { key: 'keci', label: 'Keçi sakalı' },
  { key: 'sakal', label: 'Sakal' },
];
export const TOP_STYLES: Opt<TopStyle> = [
  { key: 'tisort', label: 'Tişört' },
  { key: 'cizgili', label: 'Çizgili' },
  { key: 'kapusonlu', label: 'Kapüşonlu' },
  { key: 'gomlek', label: 'Gömlek' },
  { key: 'kazak', label: 'Kazak' },
  { key: 'ceket', label: 'Ceket' },
];
export const GLASSES_STYLES: Opt<GlassesStyle> = [
  { key: 'yok', label: 'Yok' },
  { key: 'kare', label: 'Kare' },
  { key: 'yuvarlak', label: 'Yuvarlak' },
  { key: 'gunes', label: 'Güneş' },
];

export const DEFAULT_AVATAR: AvatarConfig = { skin: 0, hairStyle: 'kisa', hairColor: 0, shirt: 0, glasses: false };

// ---------------------------------------------------------------- doğrulama
const HEX = /^#[0-9A-Fa-f]{6}$/;
const keysOf = <T,>(o: Opt<T>) => o.map((x) => x.key);
const pickEnum = <T,>(v: unknown, opts: Opt<T>, fallback: T): T => (keysOf(opts).includes(v as T) ? (v as T) : fallback);

/** Geçerli renk: listedeki sıra numarası ya da #RRGGBB. Değilse fallback (undefined olabilir). */
function pickColor(v: unknown, n: number): AvatarColor | undefined;
function pickColor(v: unknown, n: number, fallback: AvatarColor): AvatarColor;
function pickColor(v: unknown, n: number, fallback?: AvatarColor): AvatarColor | undefined {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n) return v;
  if (typeof v === 'string' && HEX.test(v)) return v.toUpperCase();
  return fallback;
}

/** Sıra numarası ya da serbest renk → #RRGGBB */
export function resolveColor(v: AvatarColor | undefined, list: string[], fallback: string): string {
  if (typeof v === 'number') return list[v] ?? fallback;
  if (typeof v === 'string' && HEX.test(v)) return v.toUpperCase();
  return fallback;
}

/**
 * Dışarıdan gelen (veritabanı, cihaz, eski sürüm) karakter verisini güvenli ve
 * eksiksiz hâle getirir: bilinmeyen alanlar atılır, geçersiz değerler varsayılana döner.
 * İsteğe bağlı renkler (göz, şapka…) seçilmemişse hiç yazılmaz.
 */
export function normalizeAvatar(raw: unknown): AvatarConfig {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const glassesType = pickEnum(a.glassesType, GLASSES_STYLES, a.glasses === true ? 'kare' : 'yok');
  const out: AvatarConfig = {
    skin: pickColor(a.skin, SKINS.length, 0),
    hairStyle: pickEnum(a.hairStyle, HAIR_STYLES, 'kisa'),
    hairColor: pickColor(a.hairColor, HAIR_COLORS.length, 0),
    shirt: pickColor(a.shirt, SHIRTS.length, 0),
    glasses: glassesType !== 'yok',
    glassesType,
    eyes: pickEnum(a.eyes, EYE_STYLES, 'normal'),
    mouth: pickEnum(a.mouth, MOUTH_STYLES, 'gulumseme'),
    freckles: a.freckles === true,
    beard: pickEnum(a.beard, BEARD_STYLES, 'yok'),
    top: pickEnum(a.top, TOP_STYLES, 'tisort'),
    headphones: a.headphones === true,
    earring: a.earring === true,
    scarf: a.scarf === true,
  };
  if (a.blush === true) out.blush = true;
  const opt = (k: 'bg' | 'eyeColor' | 'hatColor' | 'scarfColor' | 'glassesColor' | 'headphoneColor', n: number) => {
    const v = pickColor(a[k], n);
    if (v !== undefined) out[k] = v;
  };
  opt('bg', AVATAR_BGS.length);
  opt('eyeColor', EYE_COLORS.length);
  opt('hatColor', SHIRTS.length);
  opt('scarfColor', SHIRTS.length);
  opt('glassesColor', FRAME_COLORS.length);
  opt('headphoneColor', SHIRTS.length);
  return out;
}

// ---------------------------------------------------------------- renk paleti
/** Kodlanmış koyu çizgi rengi: karakter iki temada da aynı görünür. */
export const AVATAR_INK = '#14182B';

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v + amt));
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`.toUpperCase();
}
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`.toUpperCase();
}
/** Çok açık renklerde gölge daha belirgin olsun (beyaz tişört, platin saç). */
function luma(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}
const dark = (hex: string, amt: number) => shade(hex, luma(hex) > 225 ? amt - 15 : amt);

/** Izgara harfi → renk (avatarArt.ts anahtarına göre). */
export function avatarPalette(c: AvatarConfig): Record<string, string> {
  const skin = resolveColor(c.skin, SKINS, SKINS[0]);
  const hair = resolveColor(c.hairColor, HAIR_COLORS, HAIR_COLORS[0]);
  const shirt = resolveColor(c.shirt, SHIRTS, SHIRTS[0]);
  const hat = c.hatColor !== undefined ? resolveColor(c.hatColor, SHIRTS, shirt) : shade(shirt, -40);
  const scarf = c.scarfColor !== undefined ? resolveColor(c.scarfColor, SHIRTS, '#D9443A') : shirt === '#D9443A' ? '#F2C14E' : '#D9443A';
  const phones = resolveColor(c.headphoneColor, SHIRTS, '#3A4252');
  const frame = resolveColor(c.glassesColor, FRAME_COLORS, FRAME_COLORS[0]);
  return {
    O: AVATAR_INK,
    E: AVATAR_INK,
    S: skin,
    s: shade(skin, -38),
    z: shade(skin, 30),
    K: mix(skin, '#E8506A', 0.45),
    w: '#FFFFFF',
    I: resolveColor(c.eyeColor, EYE_COLORS, EYE_COLORS[0]),
    b: shade(hair, luma(hair) > 200 ? -70 : -25),
    M: '#B0443F',
    W: '#FFFFFF',
    H: hair,
    h: dark(hair, -35),
    j: shade(hair, 40),
    B: shade(hair, -18),
    T: shirt,
    t: dark(shirt, -38),
    C: hat,
    c: dark(hat, -38),
    G: frame,
    L: '#20232E',
    l: '#7983A3',
    P: phones,
    p: dark(phones, -38),
    Y: '#F2C14E',
    F: scarf,
    f: dark(scarf, -38),
  };
}

export function avatarBg(c: AvatarConfig): string | undefined {
  return c.bg !== undefined ? resolveColor(c.bg, AVATAR_BGS, AVATAR_BGS[0]) : undefined;
}

// ---------------------------------------------------------------- rastgele
export function randomAvatar(): AvatarConfig {
  const pick = (n: number) => Math.floor(Math.random() * n);
  const one = <T,>(o: Opt<T>) => o[pick(o.length)].key;
  const chance = (p: number) => Math.random() < p;
  const glassesType = chance(0.35) ? GLASSES_STYLES[1 + pick(3)].key : 'yok';
  return normalizeAvatar({
    skin: pick(SKINS.length),
    hairStyle: one(HAIR_STYLES),
    hairColor: chance(0.8) ? pick(5) : pick(HAIR_COLORS.length), // çoğunlukla doğal renkler
    shirt: pick(SHIRTS.length),
    glassesType,
    glassesColor: chance(0.6) ? 0 : pick(FRAME_COLORS.length),
    eyes: chance(0.7) ? 'normal' : one(EYE_STYLES),
    eyeColor: chance(0.6) ? pick(3) : pick(EYE_COLORS.length),
    mouth: chance(0.6) ? 'gulumseme' : one(MOUTH_STYLES),
    freckles: chance(0.2),
    blush: chance(0.3),
    beard: chance(0.75) ? 'yok' : one(BEARD_STYLES),
    top: one(TOP_STYLES),
    hatColor: pick(SHIRTS.length),
    headphones: chance(0.15),
    headphoneColor: pick(SHIRTS.length),
    earring: chance(0.2),
    scarf: chance(0.12),
    scarfColor: pick(SHIRTS.length),
    bg: pick(AVATAR_BGS.length),
  });
}
