// Öğrenci etiketleri. Anahtarlar veritabanındaki kuralla aynı
// (supabase: reviews_tags_valid); sadece sona ekleme yapılır. Aynı olduklarını
// tests/unit/sql-parity.test.mjs denetler.
// kind: 'pos' = artı (Keşfet filtresinde ve mekan kartında görünür), 'neg' = eksi
// (sadece yorum formunda ve mekan sayfasında ayrı grupta).
// icon: src/components/Icon.tsx içindeki ikon adı.
import { tr } from '@/i18n';

export const TAGS = [
  { key: 'priz', label: 'Priz var', icon: 'plug', kind: 'pos' },
  { key: 'wifi', label: 'Hızlı wifi', icon: 'wifi', kind: 'pos' },
  { key: 'sessiz', label: 'Sessiz', icon: 'volume-x', kind: 'pos' },
  { key: 'grup', label: 'Grupla gidilir', icon: 'users', kind: 'pos' },
  { key: 'gece', label: 'Geç saate kadar', icon: 'moon', kind: 'pos' },
  { key: 'vejetaryen', label: 'Vejetaryen seçenek', icon: 'salad', kind: 'pos' },
  { key: 'hizli', label: 'Hızlı servis', icon: 'zap', kind: 'pos' },
  { key: 'bahce', label: 'Açık alan', icon: 'trees', kind: 'pos' },
  { key: 'manzara', label: 'Manzara', icon: 'sunset', kind: 'pos' },
  { key: 'gurultulu', label: 'Çok sesli', icon: 'volume-2', kind: 'neg' },
  { key: 'pahali', label: 'Fiyatlar pahalı', icon: 'banknote', kind: 'neg' },
  { key: 'kalabalik', label: 'Hep kalabalık', icon: 'users-round', kind: 'neg' },
  { key: 'yavas', label: 'Servis yavaş', icon: 'hourglass', kind: 'neg' },
  { key: 'prizyok', label: 'Priz yok', icon: 'unplug', kind: 'neg' },
  { key: 'wifizayif', label: 'Wifi zayıf', icon: 'wifi-off', kind: 'neg' },
  { key: 'kucukporsiyon', label: 'Porsiyon küçük', icon: 'utensils-crossed', kind: 'neg' },
] as const;

export type TagKey = (typeof TAGS)[number]['key'];
export type TagKind = 'pos' | 'neg';
export const MAX_TAGS = 5;
const KEYS = new Set<string>(TAGS.map((t) => t.key));

export const POSITIVE_TAGS = TAGS.filter((t) => t.kind === 'pos');
export const NEGATIVE_TAGS = TAGS.filter((t) => t.kind === 'neg');

/** Aynı yorumda birlikte seçilemeyen zıt etiketler (veritabanıyla aynı). */
export const TAG_CONFLICTS: readonly (readonly [TagKey, TagKey])[] = [
  ['sessiz', 'gurultulu'],
  ['priz', 'prizyok'],
  ['wifi', 'wifizayif'],
  ['hizli', 'yavas'],
];

export const tagLabel = (k: string) => tr(TAGS.find((t) => t.key === k)?.label ?? k);
export const tagIcon = (k: string) => TAGS.find((t) => t.key === k)?.icon;
export const tagKind = (k: string): TagKind | undefined => TAGS.find((t) => t.key === k)?.kind;
export const isNegativeTag = (k: string) => tagKind(k) === 'neg';

/** Bu etiketin zıttı (varsa). */
export function oppositeTag(k: string): TagKey | null {
  for (const [a, b] of TAG_CONFLICTS) {
    if (a === k) return b;
    if (b === k) return a;
  }
  return null;
}

/** Bilinmeyenleri at, tekrarları at, en fazla 5 (veritabanıyla aynı). */
export function cleanTags(raw: unknown): TagKey[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((t): t is TagKey => typeof t === 'string' && KEYS.has(t)))].sort().slice(0, MAX_TAGS);
}

/** Veritabanının reddedeceği bir etiket seçimi varsa açıklaması; yoksa null. */
export function tagsProblem(tags: readonly string[]): string | null {
  if (tags.length > MAX_TAGS) return `En fazla ${MAX_TAGS} etiket seçebilirsin.`;
  for (const [a, b] of TAG_CONFLICTS) {
    if (tags.includes(a) && tags.includes(b)) return `"${tagLabel(a)}" ile "${tagLabel(b)}" birlikte seçilemez.`;
  }
  return null;
}

/** Mekanın etiket sayıları, çoktan aza: [["priz", 3], ["sessiz", 1]]. kind verilirse sadece o grup. */
export function topTags(counts: Record<string, number> | undefined | null, limit = 9, kind?: TagKind): [TagKey, number][] {
  return Object.entries(counts ?? {})
    .filter(([k, n]) => KEYS.has(k) && n > 0 && (!kind || tagKind(k) === kind))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit) as [TagKey, number][];
}

/** Etiketleri listedeki sırayla yazar: "Priz var · Sessiz" */
export const tagLabels = (keys: readonly string[]) =>
  TAGS.filter((t) => keys.includes(t.key))
    .map((t) => tr(t.label))
    .join(' · ');

/** Etiket anahtarlarını listedeki (TAGS) sıraya dizer. */
export const orderTags = (keys: readonly string[]) => TAGS.filter((t) => keys.includes(t.key)).map((t) => t.key);
