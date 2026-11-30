// Mekan fotoğrafı hazırlama: seç → küçült → JPEG olarak yeniden kaydet.
// Yeniden kaydetme fotoğraftaki konum (EXIF) gibi bilgileri de siler.
// Kurallar veritabanında da var: supabase/2026-11-30-faz4d-fotograflar.sql
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { AppError } from './api/errors';

export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type PickedPhoto = { uri: string; width: number; height: number };

/** Galeriden tek fotoğraf seçtirir; vazgeçilirse null. */
export async function pickPhoto(): Promise<PickedPhoto | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.mimeType && !a.mimeType.startsWith('image/')) throw new AppError('PHOTO', 'Sadece fotoğraf seçebilirsin.');
  return { uri: a.uri, width: a.width, height: a.height };
}

/** En uzun kenarı maxSide olacak şekilde küçültür, JPEG + base64 döndürür. */
export async function preparePhoto(p: PickedPhoto, maxSide = 1280, quality = 0.72) {
  const ctx = ImageManipulator.manipulate(p.uri);
  if (Math.max(p.width, p.height) > maxSide) {
    ctx.resize(p.width >= p.height ? { width: maxSide } : { height: maxSide });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
  if (!out.base64) throw new AppError('PHOTO', 'Fotoğraf hazırlanamadı.');
  const bytes = base64ToBytes(out.base64);
  if (bytes.length > MAX_PHOTO_BYTES) throw new AppError('PHOTO', 'Fotoğraf çok büyük (en fazla 2 MB).');
  return { base64: out.base64, bytes, mime: 'image/jpeg' as const };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** base64 → bayt dizisi (her platformda çalışır; atob'a güvenmez). */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
    out[o++] = (n >> 16) & 255;
    if (clean[i + 2] !== undefined && o < out.length) out[o++] = (n >> 8) & 255;
    if (clean[i + 3] !== undefined && o < out.length) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

/** Dosya adı için rastgele kimlik (güvenlik amaçlı değil; klasör zaten herkese açık). */
export function randomId() {
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${h()}${h()}-${h()}-4${h().slice(1)}-${'89ab'[Math.floor(Math.random() * 4)]}${h().slice(1)}-${h()}${h()}${h()}`;
}
