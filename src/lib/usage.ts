import { useEffect } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { api } from './api';

// Kişisel veri tutmayan kullanım istatistiği: hangi ekran, günde kaç farklı kişi.
// Sadece giriş yapmış kullanıcılar sayılır (sunucu misafiri yok sayar).
// Ekran adı sunucudaki sabit listeyle aynı olmalı (supabase/2026-12-04-faz5c-kullanim.sql).
export const SCREEN_LABEL: Record<string, string> = {
  kesfet: 'Keşfet',
  kampanyalar: 'Kampanyalar',
  profil: 'Profil',
  mekan: 'Mekan sayfası',
  harita: 'Harita (tam ekran)',
  bildirimler: 'Bildirimler',
  avatar: 'Karakter',
  panel: 'Mekan paneli',
  admin: 'Admin paneli',
  dogrulama: 'Doğrulama',
  kvkk: 'KVKK',
};

export function screenOf(pathname: string): string | null {
  const first = pathname.split('/').filter(Boolean)[0] ?? 'kesfet';
  return first in SCREEN_LABEL ? first : null;
}

const sent = new Set<string>(); // bu oturumda bugün gönderilenler (gereksiz istek olmasın)

/** Ekranı kaydeder (aynı gün aynı ekran bir kez gönderilir). Rota olmayan görünümler (ör. tam ekran harita) için de kullanılır. */
export function trackScreenOnce(screen: string) {
  const key = `${new Date().toDateString()}|${screen}`;
  if (sent.has(key)) return;
  sent.add(key);
  const platform = Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android';
  api.trackScreen(screen, platform).catch(() => {});
}

/** Kök düzende bir kez çağrılır; sayfa değişince ekranı kaydeder. Hata asla kullanıcıya yansımaz. */
export function useScreenTracking(enabled: boolean) {
  const pathname = usePathname();
  useEffect(() => {
    if (!enabled) return;
    const screen = screenOf(pathname);
    if (screen) trackScreenOnce(screen);
  }, [enabled, pathname]);
}
