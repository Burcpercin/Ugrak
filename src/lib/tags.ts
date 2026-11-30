// Öğrenci etiketleri. Anahtarlar veritabanındaki kuralla aynı
// (supabase/2026-11-30-faz4b-etiketler.sql → reviews_tags_valid); sadece sona ekleme yapılır.
export const TAGS = [
  { key: 'priz', label: '🔌 Priz var' },
  { key: 'wifi', label: '📶 Hızlı wifi' },
  { key: 'sessiz', label: '🤫 Sessiz' },
  { key: 'grup', label: '👥 Grupla gidilir' },
  { key: 'gece', label: '🌙 Geç saate kadar' },
  { key: 'vejetaryen', label: '🥗 Vejetaryen seçenek' },
  { key: 'hizli', label: '⚡ Hızlı servis' },
  { key: 'bahce', label: '🌳 Açık alan' },
  { key: 'manzara', label: '🌅 Manzara' },
] as const;

export type TagKey = (typeof TAGS)[number]['key'];
export const MAX_TAGS = 5;
const KEYS = new Set<string>(TAGS.map((t) => t.key));

export const tagLabel = (k: string) => TAGS.find((t) => t.key === k)?.label ?? k;

/** Bilinmeyenleri at, tekrarları at, en fazla 5 (veritabanıyla aynı). */
export function cleanTags(raw: unknown): TagKey[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((t): t is TagKey => typeof t === 'string' && KEYS.has(t)))].sort().slice(0, MAX_TAGS);
}

/** Mekanın etiket sayıları, çoktan aza: [["priz", 3], ["sessiz", 1]] */
export function topTags(counts: Record<string, number> | undefined | null, limit = 9): [TagKey, number][] {
  return Object.entries(counts ?? {})
    .filter(([k, n]) => KEYS.has(k) && n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit) as [TagKey, number][];
}

/** Etiketleri listedeki sırayla yazar: "🔌 Priz var · 🤫 Sessiz" */
export const tagLabels = (keys: readonly string[]) =>
  TAGS.filter((t) => keys.includes(t.key))
    .map((t) => t.label)
    .join(' · ');
