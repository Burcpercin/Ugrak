import { t } from '@/i18n';
// Mekan çalışma saatleri.
// Biçim (veritabanında venues.hours, jsonb):
//   { "pzt": ["09:00","23:00"], "sal": ["09:00","02:00"], "paz": null, ... }
//   - Gün yoksa ya da null ise o gün KAPALI.
//   - Kapanış açılıştan küçük/eşitse gece yarısını geçer (ör. 18:00 → 02:00).
//   - "00:00"-"24:00" 24 saat açık demektir.
//   - Sütunun tamamı null ise saat bilgisi YOK (açık/kapalı gösterilmez).
// Saatler her zaman İstanbul saatiyle yorumlanır; telefonun saat dilimi önemli değil.
// Aynı kurallar veritabanında da var: supabase/migrations/10_opening_hours.sql (hours_are_valid).

export const DAYS = ['pzt', 'sal', 'car', 'per', 'cum', 'cmt', 'paz'] as const;
export type DayKey = (typeof DAYS)[number];
export type DayHours = [string, string] | null;
export type WeekHours = Partial<Record<DayKey, DayHours>>;

export const DAY_LABEL: Record<DayKey, string> = {
  pzt: 'Pazartesi',
  sal: 'Salı',
  car: 'Çarşamba',
  per: 'Perşembe',
  cum: 'Cuma',
  cmt: 'Cumartesi',
  paz: 'Pazar',
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

export function isTime(s: unknown): s is string {
  return typeof s === 'string' && TIME.test(s);
}

const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** Uygulamaya gelen veriyi temizler; bozuk günleri "kapalı" sayar. */
export function normalizeHours(raw: unknown): WeekHours | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: WeekHours = {};
  for (const d of DAYS) {
    const v = (raw as any)[d];
    out[d] = Array.isArray(v) && v.length === 2 && isTime(v[0]) && isTime(v[1]) && v[0] !== v[1] && v[0] !== '24:00' ? [v[0], v[1]] : null;
  }
  return out;
}

/** İstanbul'da şu anki gün (0 = pzt) ve dakika. Türkiye 2016'dan beri sabit UTC+3. */
export function istanbulNow(now = new Date()) {
  const t = new Date(now.getTime() + 3 * 3600 * 1000);
  const day = (t.getUTCDay() + 6) % 7; // pazartesi = 0
  return { day, minute: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export type OpenState =
  | { known: false }
  | { known: true; open: true; until: string | null } // until null = 24 saat
  | { known: true; open: false; next: { day: DayKey; at: string; /** kaç gün sonra (0 = bugün, 7 = gelecek hafta aynı gün) */ inDays: number } | null };

/** Şu an açık mı? Kapalıysa bir sonraki açılış. */
export function openState(hours: WeekHours | null | undefined, now = new Date()): OpenState {
  if (!hours) return { known: false };
  const { day, minute } = istanbulNow(now);
  const today = hours[DAYS[day]];
  const yesterday = hours[DAYS[(day + 6) % 7]];

  // Dünden taşan saatler (ör. dün 18:00-02:00, şimdi 01:00)
  if (yesterday) {
    const [o, c] = yesterday.map(toMin);
    if (c <= o && minute < c) return { known: true, open: true, until: yesterday[1] };
  }
  if (today) {
    const [o, c] = today.map(toMin);
    if (o === 0 && c === 24 * 60) return { known: true, open: true, until: null };
    if (c > o ? minute >= o && minute < c : minute >= o) return { known: true, open: true, until: today[1] };
    if (minute < o) return { known: true, open: false, next: { day: DAYS[day], at: today[0], inDays: 0 } };
  }
  for (let i = 1; i <= 7; i++) {
    const d = DAYS[(day + i) % 7];
    const h = hours[d];
    if (h) return { known: true, open: false, next: { day: d, at: h[0], inDays: i } };
  }
  return { known: true, open: false, next: null };
}

/**
 * Kısa durum metni: "Açık · kapanış 23:00", "Kapalı · açılış yarın 09:00".
 * (Saatten sonra ek kullanılmaz: "23:00'e / 02:00'ye" gibi ekler saate göre değişir.)
 */
export function openLabel(s: OpenState): string | null {
  if (!s.known) return null;
  if (s.open) return s.until ? t('Açık · kapanış {0}', s.until) : t('Açık · 24 saat');
  if (!s.next) return t('Kapalı');
  // inDays kullanılır: haftada tek gün açık bir mekan kapandıktan sonra "bugün" değil
  // "gelecek Pazartesi" yazmalı.
  const { inDays, day } = s.next;
  const when = inDays === 0 ? t('bugün') : inDays === 1 ? t('yarın') : inDays === 7 ? t('gelecek {0}', DAY_LABEL[day]) : t(DAY_LABEL[day]);
  return t('Kapalı · açılış {0} {1}', when, s.next.at);
}

export function dayText(h: DayHours | undefined) {
  if (!h) return 'Kapalı';
  if (h[0] === '00:00' && h[1] === '24:00') return '24 saat açık';
  return `${h[0]} – ${h[1]}`;
}

/** Kaydetmeden önce kontrol (veritabanındaki venues_hours_valid kuralının aynısı). Sorun yoksa null. */
export function hoursProblem(h: WeekHours | null): string | null {
  if (h === null) return null;
  for (const d of DAYS) {
    const v = h[d];
    if (v == null) continue;
    if (!isTime(v[0]) || v[0] === '24:00') return `${DAY_LABEL[d]}: açılış saatini SS:DD biçiminde yaz (ör. 09:00).`;
    if (!isTime(v[1])) return `${DAY_LABEL[d]}: kapanış saatini SS:DD biçiminde yaz (ör. 23:00 ya da gece için 02:00).`;
    if (v[0] === v[1]) return `${DAY_LABEL[d]}: açılış ve kapanış aynı olamaz. 24 saat için 00:00 – 24:00 yaz.`;
  }
  return null;
}
