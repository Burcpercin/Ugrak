import type { BadgeStats } from './types';
import type { IconName } from '@/components/Icon';

// Rozetler: öğrencinin kendi hareketlerinden hesaplanır (sayılar: my_badge_stats).
// Başkasının rozetleri listelenmez. Yeni rozet eklemek için listeye bir satır yeter.
export type BadgeDef = {
  key: string;
  label: string;
  /** Nasıl kazanılır */
  hint: string;
  icon: IconName;
  stat: keyof BadgeStats;
  goal: number;
};

export const BADGES: BadgeDef[] = [
  { key: 'ilk-soz', label: 'İlk Söz', hint: 'İlk yorumunu yaz', icon: 'message-square', stat: 'reviews', goal: 1 },
  { key: 'kasif', label: 'Kaşif', hint: '5 farklı mekana yorum yaz', icon: 'compass', stat: 'venues', goal: 5 },
  { key: 'gezgin', label: 'Gezgin', hint: '10 farklı mekana yorum yaz', icon: 'map-pin', stat: 'venues', goal: 10 },
  { key: 'ilk-kod', label: 'İlk Kod', hint: 'Bir kampanya kodunu kasada kullan', icon: 'ticket', stat: 'codes_used', goal: 1 },
  { key: 'mudavim', label: 'Müdavim', hint: '10 kampanya kodu kullan', icon: 'award', stat: 'codes_used', goal: 10 },
  { key: 'yardimsever', label: 'Yardımsever', hint: 'Yorumların 5 kez “faydalı” bulunsun', icon: 'thumbs-up', stat: 'helpful_received', goal: 5 },
  { key: 'etiketci', label: 'Etiket Ustası', hint: '5 yorumda etiket seç', icon: 'sparkles', stat: 'tagged_reviews', goal: 5 },
];

export function badgeProgress(stats: BadgeStats | null) {
  return BADGES.map((b) => {
    const have = stats ? Math.min(stats[b.stat] ?? 0, b.goal) : 0;
    return { ...b, have, earned: have >= b.goal };
  });
}
