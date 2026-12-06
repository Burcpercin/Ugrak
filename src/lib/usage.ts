import { useEffect } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { api } from './api';

import { SCREEN_LABEL, screenOf } from './screens';

export { SCREEN_LABEL, screenOf };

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
