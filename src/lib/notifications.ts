import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { api } from './api';
import { dateLocale } from '@/i18n';

// Okunmamış bildirim sayısı (üst menüdeki zil). Sayfa değişince, uygulama öne gelince
// ve dakikada bir yenilenir. Ekranlar okundu işaretleyince `bumpUnread()` ile hemen güncellenir.
const listeners = new Set<() => void>();
export function bumpUnread() {
  listeners.forEach((f) => f());
}

export function useUnreadCount(enabled: boolean) {
  const [n, setN] = useState(0);
  const pathname = usePathname();
  useEffect(() => {
    if (!enabled) {
      setN(0);
      return;
    }
    let alive = true;
    const refresh = () =>
      api
        .unreadNotificationCount()
        .then((c) => alive && setN(c))
        .catch(() => {});
    refresh();
    listeners.add(refresh);
    const t = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      alive = false;
      listeners.delete(refresh);
      clearInterval(t);
      sub.remove();
    };
  }, [enabled, pathname]);
  return n;
}

/** "3 dk önce", "dün" gibi kısa zaman */
export function timeAgo(isoDate: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(isoDate).getTime()) / 1000));
  if (s < 60) return 'az önce';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} sa önce`;
  const d = Math.round(h / 24);
  if (d === 1) return 'dün';
  if (d < 7) return `${d} gün önce`;
  return new Date(isoDate).toLocaleDateString(dateLocale());
}
