// Pixel karakterin seçenekleri ve doğrulaması. Çizim src/components/Avatar.tsx'te.
// Hem ekranlar hem veri katmanı (Supabase, demo, misafir) buradan kullanır.
import type { AvatarConfig, BeardStyle, EyeStyle, GlassesStyle, HairStyle, MouthStyle, TopStyle } from './types';

// Renk listelerinde sadece SONA ekleme yapılır: kayıtlı karakterler indeksle saklanıyor.
export const SKINS = ['#F6D3B3', '#E3AE83', '#C08359', '#8A5536', '#FBE3CF', '#5C3A22'];
export const HAIR_COLORS = ['#2A1A10', '#6B3E1F', '#C9852B', '#E8D27A', '#B23A48', '#B9B4AC', '#3B6FD8', '#E77FB0'];
export const SHIRTS = [
  '#2F6FDE', '#F28C28', '#2E9E4F', '#8E44AD', '#D9443A', '#3A4252',
  '#F2C14E', '#E77FB0', '#1F8A8A', '#8B5A2B',
];
export const AVATAR_BGS = ['#DCE8FF', '#FFE6CC', '#D9F2DF', '#FBDCE8', '#FFF1C2', '#E8DDF7', '#E7E1D6', '#D3F0EE'];

export type Opt<T> = { key: T; label: string }[];
export const HAIR_STYLES: Opt<HairStyle> = [
  { key: 'kisa', label: 'Kısa' },
  { key: 'uzun', label: 'Uzun' },
  { key: 'kivircik', label: 'Kıvırcık' },
  { key: 'atkuyrugu', label: 'At kuyruğu' },
  { key: 'topuz', label: 'Topuz' },
  { key: 'yanayrik', label: 'Yan ayrık' },
  { key: 'cokkisa', label: 'Çok kısa' },
  { key: 'bere', label: 'Bere' },
  { key: 'kep', label: 'Kep' },
];
export const EYE_STYLES: Opt<EyeStyle> = [
  { key: 'normal', label: 'Normal' },
  { key: 'mutlu', label: 'Mutlu' },
  { key: 'kirpma', label: 'Göz kırpma' },
];
export const MOUTH_STYLES: Opt<MouthStyle> = [
  { key: 'gulumseme', label: 'Gülümseme' },
  { key: 'genis', label: 'Kahkaha' },
  { key: 'duz', label: 'Düz' },
  { key: 'saskin', label: 'Şaşkın' },
];
export const BEARD_STYLES: Opt<BeardStyle> = [
  { key: 'yok', label: 'Yok' },
  { key: 'biyik', label: 'Bıyık' },
  { key: 'sakal', label: 'Sakal' },
  { key: 'keci', label: 'Keçi sakalı' },
];
export const TOP_STYLES: Opt<TopStyle> = [
  { key: 'tisort', label: 'Tişört' },
  { key: 'kapusonlu', label: 'Kapüşonlu' },
  { key: 'gomlek', label: 'Gömlek' },
  { key: 'kazak', label: 'Kazak' },
  { key: 'cizgili', label: 'Çizgili' },
];
export const GLASSES_STYLES: Opt<GlassesStyle> = [
  { key: 'yok', label: 'Yok' },
  { key: 'kare', label: 'Kare' },
  { key: 'yuvarlak', label: 'Yuvarlak' },
  { key: 'gunes', label: 'Güneş' },
];

export const DEFAULT_AVATAR: AvatarConfig = { skin: 0, hairStyle: 'kisa', hairColor: 0, shirt: 0, glasses: false };

const keysOf = <T,>(o: Opt<T>) => o.map((x) => x.key);
const pickEnum = <T,>(v: unknown, opts: Opt<T>, fallback: T): T => (keysOf(opts).includes(v as T) ? (v as T) : fallback);
const pickIndex = (v: unknown, n: number, fallback = 0) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : fallback;

/**
 * Dışarıdan gelen (veritabanı, cihaz, eski sürüm) karakter verisini güvenli ve
 * eksiksiz hâle getirir: bilinmeyen alanlar atılır, geçersiz değerler varsayılana döner.
 */
export function normalizeAvatar(raw: unknown): AvatarConfig {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const glassesType = pickEnum(a.glassesType, GLASSES_STYLES, a.glasses === true ? 'kare' : 'yok');
  const out: AvatarConfig = {
    skin: pickIndex(a.skin, SKINS.length),
    hairStyle: pickEnum(a.hairStyle, HAIR_STYLES, 'kisa'),
    hairColor: pickIndex(a.hairColor, HAIR_COLORS.length),
    shirt: pickIndex(a.shirt, SHIRTS.length),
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
  if (typeof a.bg === 'number') out.bg = pickIndex(a.bg, AVATAR_BGS.length);
  return out;
}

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
    eyes: chance(0.7) ? 'normal' : one(EYE_STYLES),
    mouth: chance(0.6) ? 'gulumseme' : one(MOUTH_STYLES),
    freckles: chance(0.2),
    beard: chance(0.75) ? 'yok' : one(BEARD_STYLES),
    top: one(TOP_STYLES),
    headphones: chance(0.15),
    earring: chance(0.2),
    scarf: chance(0.12),
    bg: pick(AVATAR_BGS.length),
  });
}

