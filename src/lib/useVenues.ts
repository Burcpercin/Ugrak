import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, errorMessage } from './api';
import { useAuth } from './auth';
import { loadFavorites, toggleFavorite as toggleFav } from './favorites';
import type { VenueListItem } from './types';
import { isNetworkError, readCache, saveCache } from './offline';

/** Mekan listesini ve favorileri yükler; ekrana her dönüldüğünde tazeler. */
export function useVenues() {
  const { access } = useAuth();
  const guest = access === 'guest';
  const [venues, setVenues] = useState<VenueListItem[] | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Çevrimdışıyken gösterilen kayıtlı listenin tarihi; çevrimiçiyken null */
  const [offlineAt, setOfflineAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [v, f] = await Promise.all([api.listVenues(), loadFavorites(guest).catch(() => [] as string[])]);
      setVenues(v);
      setFavorites(f);
      setError(null);
      setOfflineAt(null);
      void saveCache('venues', v);
      if (!guest) void saveCache('favorites', f);
    } catch (e) {
      // İnternet yoksa son kayıtlı liste (süresi geçmiş kampanyalar ayıklanır)
      const cached = isNetworkError(e) ? await readCache<VenueListItem[]>('venues') : null;
      if (cached) {
        const now = Date.now();
        setVenues(cached.data.map((v) => ({ ...v, campaigns: v.campaigns.filter((c) => new Date(c.ends_at).getTime() > now) })));
        // Misafirin favorileri zaten cihazda; hesabınkiler son kayıtlı kopyadan
        setFavorites(guest ? await loadFavorites(true).catch(() => []) : ((await readCache<string[]>('favorites'))?.data ?? []));
        setOfflineAt(cached.at);
        setError(null);
      } else {
        setError(errorMessage(e));
      }
    }
  }, [guest]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const flip = (f: string[]) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]);
      setFavorites(flip);
      try {
        await toggleFav(guest, id);
      } catch {
        setFavorites(flip); // geri al
      }
    },
    [guest],
  );

  return { venues, favorites, error, offlineAt, reload: load, toggleFavorite };
}
