// Şikayet / bildirim nedenleri. Anahtarlar veritabanındaki kuralla aynı
// (supabase/2026-11-26-faz3c-sikayet.sql); sadece sona ekleme yapılır.
import type { ReviewReportReason, VenueReportReason } from './types';

export const REVIEW_REPORT_REASONS: { key: ReviewReportReason; label: string }[] = [
  { key: 'hakaret', label: 'Hakaret / nefret söylemi' },
  { key: 'spam', label: 'Reklam / spam' },
  { key: 'alakasiz', label: 'Mekanla ilgisi yok' },
  { key: 'kisisel', label: 'Kişisel bilgi paylaşıyor' },
  { key: 'yaniltici', label: 'Sahte / yanıltıcı' },
  { key: 'diger', label: 'Diğer' },
];

export const VENUE_REPORT_REASONS: { key: VenueReportReason; label: string }[] = [
  { key: 'kapandi', label: 'Mekan kapandı' },
  { key: 'konum', label: 'Adres / konum yanlış' },
  { key: 'bilgi', label: 'Fiyat, saat vb. bilgi yanlış' },
  { key: 'kampanya', label: 'Kampanya uygulanmıyor' },
  { key: 'diger', label: 'Diğer' },
];

export const REPORT_NOTE_MAX = 300;
export const REPORT_DAILY_LIMIT = 10;

export function reportReasonLabel(key: string) {
  return [...REVIEW_REPORT_REASONS, ...VENUE_REPORT_REASONS].find((r) => r.key === key)?.label ?? key;
}
