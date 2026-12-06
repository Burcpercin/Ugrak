import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppError } from './api/errors';
import { dateLocale } from '@/i18n';

// Çevrimdışı kullanım: son başarıyla yüklenen mekan listesi ve son açılan mekanlar
// cihazda saklanır. İnternet yoksa bunlar "çevrimdışı" uyarısıyla gösterilir.
// Çıkış yapınca silinir (aynı cihazı başkası kullanabilir).
const PREFIX = 'ugrak.cache.v1.';
const MAX_VENUES = 20; // en fazla bu kadar mekan sayfası saklanır

type Cached<T> = { at: string; data: T };

/** Bağlantı hatası mı? (Sunucu "yetkin yok" dediyse önbellek gösterilmez.) */
export function isNetworkError(e: unknown) {
  if (e instanceof AppError) return e.code === 'NETWORK';
  const msg = e instanceof Error ? e.message : String(e);
  return /network|failed to fetch|fetch failed|timeout/i.test(msg);
}

export async function saveCache<T>(key: string, data: T) {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify({ at: new Date().toISOString(), data }));
    if (key.startsWith('venue.')) await trimVenues(key);
  } catch {
    // depolama dolu / kapalı: önbelleksiz devam
  }
}

export async function readCache<T>(key: string): Promise<Cached<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as Cached<T>) : null;
  } catch {
    return null;
  }
}

export async function clearOfflineCache() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // önemli değil
  }
}

async function trimVenues(latest: string) {
  const order = (await readCache<string[]>('venue-order'))?.data ?? [];
  const next = [latest, ...order.filter((k) => k !== latest)];
  const drop = next.slice(MAX_VENUES);
  await AsyncStorage.setItem(PREFIX + 'venue-order', JSON.stringify({ at: new Date().toISOString(), data: next.slice(0, MAX_VENUES) }));
  if (drop.length) await AsyncStorage.multiRemove(drop.map((k) => PREFIX + k));
}

/** "4 Ara 14:05" gibi */
export function cacheTime(iso: string) {
  return new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
