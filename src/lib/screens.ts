// Kişisel veri tutmayan kullanım istatistiği: hangi ekran, günde kaç farklı kişi.
// Sadece giriş yapmış kullanıcılar sayılır (sunucu misafiri yok sayar).
// Ekran adı sunucudaki sabit listeyle aynı olmalı (supabase/migrations/18_usage_stats.sql).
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
