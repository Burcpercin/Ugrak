import { Linking, Platform } from 'react-native';

// Yol tarifi: Google Maps'in herkese açık bağlantısı (anahtar/ücret yok).
// Bağlantıya SADECE mekanın koordinatı konur; başlangıç noktası boş bırakılır,
// kullanıcının konumunu Google Maps kendi izniyle kendi içinde bulur.
// Konum Uğrak'a ya da Uğrak üzerinden Google'a gitmez.
export const WALK_LIMIT_M = 3000;

export function directionsUrl(lat: number, lng: number, distanceM?: number | null) {
  const mode = distanceM != null && distanceM > WALK_LIMIT_M ? 'transit' : 'walking';
  const dest = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=${mode}`;
}

export async function openDirections(lat: number, lng: number, distanceM?: number | null) {
  const url = directionsUrl(lat, lng, distanceM);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    // Yeni sekme; açılan sayfa bizim sayfamıza erişemesin (noopener)
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await Linking.openURL(url); // telefonda Google Maps uygulaması (yoksa tarayıcı)
}
