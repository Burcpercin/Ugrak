import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AdminStats,
  AdminUniversity,
  University,
  VenuePhoto,
  AdminUser,
  ModerationAction,
  ModerationLogItem,
  AppNotification,
  UsageRow,
  WeeklyVenue,
  AdminReport,
  ReportKind,
  AdminCampus,
  Api,
  Application,
  AvatarConfig,
  Campaign,
  InviteResult,
  OwnerVenue,
  Profile,
  Redemption,
  RedeemResult,
  ReviewItem,
  Scores,
  SessionInfo,
  SignUpInput,
  VenueStats,
} from '../types';
import {
  MAX_CAMPAIGN_DAYS,
  MAX_LIVE_CAMPAIGNS,
  REDEEM_FAIL_LIMIT,
  inIstanbul,
  normalizeCode,
  validateCampaign,
  validateVenue,
} from '../rules';
import { STATIC_CAMPUSES, STATIC_UNIVERSITIES, checkStudentEmail, normalizeDomains, universityById, universityProblem } from '../universities';
import { normalizeAvatar } from '../avatar';
import { hoursProblem, normalizeHours } from '../hours';
import { cleanTags, tagsProblem } from '../tags';
import { MAX_PHOTOS, preparePhoto } from '../photos';
import { DEMO_AUTHORS, SEED_REVIEWS, SEED_VENUES, seedCampaigns } from '../seed';
import { AppError } from './errors';
import { BANNED_LOGIN_MESSAGE } from './supabaseErrors';
import { REPORT_DAILY_LIMIT, REPORT_NOTE_MAX, REVIEW_REPORT_REASONS, VENUE_REPORT_REASONS } from '../reports';
import { DEFAULT_BLOCKED_TERMS, PROFANITY_MESSAGE, findBlocked, normalizeText, type BlockedTerm } from '../profanity';

// =====================================================================
// DEMO MODU
// Supabase anahtarı girilmediğinde çalışır. Veriler cihazda (web'de
// localStorage) tutulur. Mailler gerçekten gönderilmez; uygulama içindeki
// "Demo gelen kutusu" kartında görünür.
// Akış ve kurallar Supabase modundakiyle aynıdır (bkz. lib/rules.ts ve
// supabase/*.sql). Sunum için hazır hesaplar:
//   Mekan sahibi: mekan@tepecay.com / ugrak1234 (Tepe Çay Ocağı)
//   Admin:        admin@istanbularel.edu.tr / ugrak1234
// =====================================================================

const KEY = 'ugrak-demo-v1';
const YEAR = 365 * 24 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;

export const DEMO_ACCOUNTS = {
  owner: { email: 'mekan@tepecay.com', password: 'ugrak1234' },
  admin: { email: 'admin@istanbularel.edu.tr', password: 'ugrak1234' },
};

type Role = Profile['role'];

type DemoUser = {
  id: string;
  email: string;
  password: string; // sadece demo içindir; gerçek sistemde şifreyi Supabase Auth saklar. '' = henüz belirlenmedi
  display_name: string;
  university_id: number | null;
  avatar: AvatarConfig | null;
  role: Role;
  verified_at: string | null;
  email_confirmed: boolean;
  kvkk_accepted_at: string | null;
  /** Hesabın açıldığı an (istatistik için; eski demo verisinde yok) */
  created_at?: string;
  /** Doğrulama hatırlatma maili gönderildiği an (Supabase: profiles.verify_reminder_sent_at) */
  verify_reminder_sent_at?: string | null;
  /** Kampanya bildirimleri (varsayılan kapalı) */
  notify_campaigns?: boolean;
  /** 21_bans_suspensions: askı/yasak ('infinity' = kalıcı) */
  banned_until?: string | null;
  ban_reason?: string | null;
};

type DemoModeration = ModerationLogItem & { user_id: string; admin_id: string | null };

type DemoReview = Scores & {
  id: string;
  user_id: string;
  venue_id: string;
  comment: string | null;
  created_at: string;
  updated_at: string;
  hidden_at?: string | null;
  hidden_reason?: 'admin' | 'sikayet' | 'ban' | null;
  tags?: string[];
  owner_reply?: string | null;
  owner_reply_at?: string | null;
  team_note?: string | null;
  team_note_at?: string | null;
  /** Admin "sorun yok" dedi; yazar metni değiştirince boşalır. */
  reports_cleared_at?: string | null;
};

type DemoReport = {
  id: string;
  reporter_id: string | null;
  kind: ReportKind;
  review_id: string | null;
  venue_id: string | null;
  reason: string;
  note: string | null;
  status: 'acik' | 'kabul' | 'red';
  created_at: string;
};

type DemoVenue = OwnerVenue & { owner_id: string | null };
type DemoCampaign = Campaign & { created_at: string };

export type DemoMail = {
  id: string;
  to: string;
  kind: 'signup' | 'otp' | 'reset' | 'reminder';
  subject: string;
  code?: string;
  /** Hatırlatma mailinde doğrulamanın bittiği an */
  expires_at?: string;
  created_at: string;
  opened?: boolean;
};

type Store = {
  v: 2;
  users: DemoUser[];
  sessionUserId: string | null;
  reviews: DemoReview[];
  favorites: { user_id: string; venue_id: string }[];
  /** user_id: hesap silinince null olur (kayıt kimliksiz kalır, mekan istatistiği bozulmaz). */
  redemptions: (Redemption & { user_id: string | null; created_at?: string })[];
  outbox: DemoMail[];
  venues: DemoVenue[];
  campaigns: DemoCampaign[];
  applications: Application[];
  attempts: { owner_id: string; at: number; ok: boolean }[];
  campuses: AdminCampus[];
  /** Sonradan eklendi: eski demo verisinde yok, ilk kullanımda oluşur. */
  reports?: DemoReport[];
  /** value yoksa eski kayıt: faydalı (+1) */
  votes?: { review_id: string; user_id: string; value?: 1 | -1 }[];
  /** Fotoğraflar demoda bu cihazda (küçültülmüş, data: bağlantısı olarak) tutulur */
  photos?: { id: string; venue_id: string; url: string; position: number }[];
  /** 16_campaign_notifications: uygulama içi bildirimler */
  notifications?: (AppNotification & { user_id: string })[];
  /** 18_usage_stats: kullanım sayıları (kimlik yok) ve aynı gün çift saymayı önleyen geçici kayıt */
  usage?: UsageRow[];
  usage_seen?: { day: string; user_id: string; screen: string }[];
  /** 20_profanity_filter: yasaklı ifadeler (admin değiştirebilir) */
  blocked_terms?: BlockedTerm[];
  /** 21_bans_suspensions: yasaklama kayıtları ve yeniden kayıt engeli */
  moderation?: DemoModeration[];
  banned_emails?: { email: string; until: string }[];
  /** 24_universities_stats: admin üniversite ekleyip kapatabilir (eski demo verisinde yok) */
  universities?: (University & { is_active: boolean })[];
};

const uid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const iso = (ms = Date.now()) => new Date(ms).toISOString();

function seedAccounts(): DemoUser[] {
  return [
    {
      id: 'demo-owner-1',
      email: DEMO_ACCOUNTS.owner.email,
      password: DEMO_ACCOUNTS.owner.password,
      display_name: 'Tepe Çay',
      university_id: null,
      avatar: null,
      role: 'venue_owner',
      verified_at: null,
      email_confirmed: true,
      kvkk_accepted_at: null,
    },
    {
      id: 'demo-admin-1',
      email: DEMO_ACCOUNTS.admin.email,
      password: DEMO_ACCOUNTS.admin.password,
      display_name: 'Admin',
      university_id: 1,
      avatar: { skin: 1, hairStyle: 'kisa', hairColor: 0, shirt: 2, glasses: true },
      role: 'admin',
      verified_at: iso(),
      email_confirmed: true,
      kvkk_accepted_at: iso(),
    },
  ];
}

function seedApplications(): Application[] {
  const now = Date.now();
  const base = { admin_note: null, venue_id: null, decided_at: null };
  return [
    { id: uid(), venue_name: 'Kampüs Kitap Kafe', contact_name: 'Selin Aydın', phone: '05321234567', email: 'selin@kitapkafe.com', district: 'Büyükçekmece', note: 'Arel Tepekent’e 5 dakika, öğrencilere %15 indirim düşünüyoruz.', status: 'beklemede', created_at: iso(now - 2 * 3600 * 1000), ...base },
    { id: uid(), venue_name: 'Cevizlibağ Pide Salonu', contact_name: 'Murat Kaya', phone: '05339876543', email: 'murat@pidesalonu.com', district: 'Zeytinburnu', note: null, status: 'gorusuldu', created_at: iso(now - 2 * DAY), ...base, admin_note: 'Telefonla görüşüldü, menü fotoğraflarını bekliyoruz.' },
    { id: uid(), venue_name: 'Gece Kahvesi', contact_name: 'Ali Demir', phone: '05551112233', email: 'ali@gecekahvesi.com', district: 'Beşiktaş', note: '24 saat açığız.', status: 'beklemede', created_at: iso(now - 5 * DAY), ...base },
  ];
}

function seedStoreParts(): Pick<Store, 'venues' | 'campaigns' | 'applications' | 'attempts' | 'campuses'> {
  return {
    venues: SEED_VENUES.map((v) => ({
      ...v,
      is_active: true,
      owner_id: v.id === '00000000-0000-4000-8000-000000000101' ? 'demo-owner-1' : null,
    })),
    campaigns: seedCampaigns().map((c) => ({ ...c, created_at: c.starts_at })),
    applications: seedApplications(),
    attempts: [],
    campuses: STATIC_CAMPUSES.map((c) => ({ ...c, is_active: true })),
  };
}

function freshStore(): Store {
  const now = Date.now();
  return {
    v: 2,
    users: seedAccounts(),
    sessionUserId: null,
    reviews: SEED_REVIEWS.map((r) => {
      const t = iso(now - r.daysAgo * DAY);
      return {
        id: uid(),
        user_id: r.user_id,
        venue_id: r.venue_id,
        price: r.price,
        study: r.study,
        portion: r.portion,
        vibe: r.vibe,
        tags: r.tags ?? [],
        comment: r.comment,
        created_at: t,
        updated_at: t,
      };
    }),
    // Sunumda mekan paneli boş görünmesin: demo mekanına temsili favori ve kod hareketleri
    favorites: ['demo-u1', 'demo-u2', 'demo-u3', 'demo-u5'].map((user_id) => ({ user_id, venue_id: '00000000-0000-4000-8000-000000000101' })),
    redemptions: seedRedemptions(now),
    outbox: [],
    ...seedStoreParts(),
  };
}

/** Eski (02_security_guest_campuses) demo verisini kaybetmeden yeni yapıya taşı. */
function migrate(raw: any): Store {
  if (raw?.v === 2) return raw as Store;
  const fresh = freshStore();
  if (!raw || typeof raw !== 'object') return fresh;
  const users: DemoUser[] = (raw.users ?? []).map((u: any) => ({ role: 'student', ...u }));
  for (const acc of seedAccounts()) if (!users.some((u) => u.email === acc.email)) users.push(acc);
  return {
    ...fresh,
    users,
    sessionUserId: raw.sessionUserId ?? null,
    reviews: raw.reviews ?? fresh.reviews,
    favorites: raw.favorites ?? [],
    redemptions: raw.redemptions ?? [],
    outbox: raw.outbox ?? [],
  };
}

let cache: Store | null = null;
const listeners = new Set<(s: SessionInfo, event?: string) => void>();
const mailListeners = new Set<() => void>();

async function load(): Promise<Store> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = migrate(raw ? JSON.parse(raw) : null);
  } catch {
    cache = freshStore();
  }
  return cache!;
}

async function save(s: Store) {
  cache = s;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // depolama kapalıysa (gizli sekme vb.) bellekte devam et
  }
}

function sessionOf(s: Store): SessionInfo {
  const u = s.users.find((x) => x.id === s.sessionUserId);
  return u ? { userId: u.id, email: u.email } : null;
}

function emit(s: Store, event?: string) {
  const sess = sessionOf(s);
  listeners.forEach((cb) => cb(sess, event));
}

function emitMail() {
  mailListeners.forEach((cb) => cb());
}

async function currentUser(): Promise<{ s: Store; u: DemoUser }> {
  const s = await load();
  const u = s.users.find((x) => x.id === s.sessionUserId);
  if (!u) throw new AppError('AUTH', 'Oturum bulunamadı, tekrar giriş yap.');
  return { s, u };
}

async function requireRole(role: Role) {
  const ctx = await currentUser();
  if (ctx.u.role !== role) throw new AppError('FORBIDDEN', 'Bu işlem için yetkin yok.');
  return ctx;
}

/** Mekan sahibi öğrenci sayılmaz (veritabanındaki is_verified ile aynı). */
function isVerified(u: DemoUser) {
  // Sadece öğrenci (admin ve mekan sahibi öğrenci sayılmaz) — Supabase'deki is_verified ile aynı.
  // Askıdaki/yasaklı öğrenci "salt okunur"dur (21_bans_suspensions).
  return u.role === 'student' && !!u.verified_at && Date.now() - new Date(u.verified_at).getTime() < YEAR && !isBanned(u);
}

function untilActive(until: string | null | undefined) {
  return !!until && (until === 'infinity' || new Date(until).getTime() > Date.now());
}
function isBanned(u: DemoUser) {
  return untilActive(u.banned_until);
}
/** Supabase'deki owns_venue'nun yasak kısmı: askıdaki mekan sahibi yazamaz (kasada kod onayı açık). */
function assertOwnerActive(u: DemoUser) {
  if (u.role === 'venue_owner' && isBanned(u)) {
    throw new AppError('BANNED', 'Hesabın askıda olduğu için bu işlem şu an yapılamaz.');
  }
}

function toProfile(u: DemoUser): Profile {
  return {
    id: u.id,
    email: u.email,
    display_name: u.display_name,
    university_id: u.university_id,
    avatar: u.avatar,
    role: u.role,
    verified_at: u.verified_at,
    kvkk_accepted_at: u.kvkk_accepted_at,
    notify_campaigns: !!u.notify_campaigns,
    banned_until: u.banned_until ?? null,
    ban_reason: u.ban_reason ?? null,
  };
}

// ---- Bildirimler (Supabase'deki notify_campaign_favoriters tetikleyicisinin aynısı) ----
function notifyFavoriters(s: Store, c: DemoCampaign) {
  const v = s.venues.find((x) => x.id === c.venue_id);
  if (!v || !v.is_active || !c.is_active || new Date(c.ends_at).getTime() <= Date.now()) return;
  s.notifications ??= [];
  const since = Date.now() - DAY;
  for (const f of s.favorites.filter((x) => x.venue_id === c.venue_id)) {
    const u = s.users.find((x) => x.id === f.user_id);
    if (!u || u.role !== 'student' || !u.notify_campaigns) continue;
    if (s.notifications.some((n) => n.user_id === u.id && n.campaign_id === c.id)) continue;
    if (s.notifications.filter((n) => n.user_id === u.id && new Date(n.created_at).getTime() > since).length >= 5) continue;
    s.notifications.push({
      id: uid(),
      user_id: u.id,
      kind: 'campaign',
      venue_id: c.venue_id,
      campaign_id: c.id,
      title: `${v.name}: ${c.discount_text}`.slice(0, 120),
      body: c.title.slice(0, 240),
      created_at: iso(),
      read_at: null,
    });
  }
}

// ---- Küfür filtresi (Supabase'deki guard_text tetikleyicisinin aynısı) ----
function guardText(s: Store, ...texts: (string | null | undefined)[]) {
  const terms = s.blocked_terms ?? DEFAULT_BLOCKED_TERMS;
  for (const t of texts) if (findBlocked(t, terms)) throw new AppError('PROFANITY', PROFANITY_MESSAGE);
}

const TRACKED_SCREENS = ['kesfet', 'kampanyalar', 'profil', 'mekan', 'harita', 'bildirimler', 'avatar', 'panel', 'admin', 'dogrulama', 'kvkk'];
/** İstanbul saatine göre bugünün tarihi (YYYY-AA-GG) */
const istanbulDay = (t = Date.now()) => new Date(t + 3 * 3600 * 1000).toISOString().slice(0, 10);

const visible = (r: DemoReview) => !r.hidden_at;

// ---- Şikayet (Supabase'deki report_* fonksiyonlarının aynısı) ----

function reportGuard(s: Store, u: DemoUser) {
  if (!isVerified(u)) throw new AppError('VERIFY', 'Şikayet için öğrenci doğrulaman güncel olmalı.');
  s.reports ??= [];
  const since = Date.now() - DAY;
  if (s.reports.filter((x) => x.reporter_id === u.id && new Date(x.created_at).getTime() > since).length >= REPORT_DAILY_LIMIT) {
    throw new AppError('RATE', 'Bugün çok fazla bildirim gönderdin. Yarın tekrar deneyebilirsin.');
  }
  return u.id;
}

function cleanReportNote(reason: string, note: string) {
  const text = note.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() || null;
  if (text && text.length > REPORT_NOTE_MAX) throw new AppError('REPORT', `Açıklama en fazla ${REPORT_NOTE_MAX} karakter olabilir.`);
  if (reason === 'diger' && (text ?? '').length < 5) throw new AppError('REPORT', '"Diğer" seçtiysen kısaca ne olduğunu yaz.');
  return text;
}

function resolveReports(s: Store, kind: ReportKind, targetId: string, action: 'gizle' | 'sorun_yok' | 'ilgilenildi') {
  let status: 'kabul' | 'red';
  if (kind === 'review' && (action === 'gizle' || action === 'sorun_yok')) {
    const r = s.reviews.find((x) => x.id === targetId);
    if (!r) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    if (action === 'gizle') {
      Object.assign(r, { hidden_at: r.hidden_at ?? iso(), hidden_reason: 'admin' });
      status = 'kabul';
    } else {
      r.reports_cleared_at = iso();
      if (r.hidden_reason === 'sikayet') Object.assign(r, { hidden_at: null, hidden_reason: null });
      status = 'red';
    }
  } else if (kind === 'venue' && (action === 'ilgilenildi' || action === 'sorun_yok')) {
    status = action === 'ilgilenildi' ? 'kabul' : 'red';
  } else {
    throw new AppError('REPORT', 'Geçersiz işlem.');
  }
  for (const x of s.reports ?? []) {
    if (x.status === 'acik' && (kind === 'review' ? x.review_id === targetId : x.venue_id === targetId)) x.status = status;
  }
}

function statsFor(reviews: DemoReview[], venueId: string): VenueStats {
  const rs = reviews.filter((r) => r.venue_id === venueId && visible(r));
  const avg = (k: keyof Scores) =>
    rs.length ? Math.round((rs.reduce((a, r) => a + r[k], 0) / rs.length) * 10) / 10 : null;
  const overall = rs.length
    ? Math.round((rs.reduce((a, r) => a + (r.price + r.study + r.portion + r.vibe) / 4, 0) / rs.length) * 10) / 10
    : null;
  return {
    venue_id: venueId,
    review_count: rs.length,
    avg_price: avg('price'),
    avg_study: avg('study'),
    avg_portion: avg('portion'),
    avg_vibe: avg('vibe'),
    avg_overall: overall,
    tag_counts: rs.reduce<Record<string, number>>((acc, r) => {
      for (const t of cleanTags(r.tags)) acc[t] = (acc[t] ?? 0) + 1;
      return acc;
    }, {}),
  };
}

function author(s: Store, userId: string) {
  const u = s.users.find((x) => x.id === userId);
  if (u) return { display_name: u.display_name, avatar: u.avatar, university_id: u.university_id };
  const d = DEMO_AUTHORS.find((x) => x.id === userId);
  return d
    ? { display_name: d.display_name, avatar: d.avatar, university_id: d.university_id }
    : { display_name: 'Uğrakçı', avatar: null, university_id: null };
}

const voteValue = (v: { value?: 1 | -1 }) => v.value ?? 1;
/** Supabase'deki review_feed ile aynı oy alanları */
function voteCounts(s: Store, reviewId: string) {
  const all = (s.votes ?? []).filter((x) => x.review_id === reviewId);
  const mine = s.sessionUserId ? all.find((x) => x.user_id === s.sessionUserId) : undefined;
  const helpful = all.filter((x) => voteValue(x) === 1).length;
  const unhelpful = all.length - helpful;
  return {
    helpful_count: helpful,
    unhelpful_count: unhelpful,
    vote_score: helpful - unhelpful,
    voted_by_me: !!mine && voteValue(mine) === 1,
    my_vote: mine ? voteValue(mine) : 0,
  };
}

function toReviewItem(s: Store, r: DemoReview): ReviewItem {
  const a = author(s, r.user_id);
  // Gerçek sistemdeki gibi: yorum yazarının kimliği ekrana gönderilmez,
  // sadece "bu benim yorumum mu" bilgisi gider.
  const { user_id, hidden_at: _h, hidden_reason: _hr, reports_cleared_at: _rc, ...rest } = r;
  return {
    ...rest,
    is_mine: !!s.sessionUserId && user_id === s.sessionUserId,
    reported_by_me: !!s.sessionUserId && (s.reports ?? []).some((x) => x.review_id === r.id && x.reporter_id === s.sessionUserId),
    ...voteCounts(s, r.id),
    display_name: a.display_name,
    avatar: a.avatar,
    university_short: universityById(a.university_id)?.short_name ?? null,
  };
}

const publicVenue = ({ owner_id: _o, is_active: _a, ...v }: DemoVenue) => v;

function liveCampaigns(s: Store) {
  const now = Date.now();
  const open = new Set(s.venues.filter((v) => v.is_active).map((v) => v.id));
  return s.campaigns.filter(
    (c) =>
      c.is_active && open.has(c.venue_id) && new Date(c.starts_at).getTime() <= now && new Date(c.ends_at).getTime() > now,
  );
}

function demoUniversities(s: Store): (University & { is_active: boolean })[] {
  return s.universities ?? STATIC_UNIVERSITIES.map(({ id, name, short_name, domains }) => ({ id, name, short_name, domains, is_active: true }));
}

/** admin_stats'ın demo eşi (24_universities_stats.sql ile aynı tanımlar) */
function demoStats(s: Store, rawDays: number): AdminStats {
  const days = Math.min(Math.max(Math.round(rawDays) || 7, 1), 90);
  const today = istanbulDay();
  const dayOf = (t: string | null | undefined) => (t ? istanbulDay(new Date(t).getTime()) : null);
  const shift = (n: number) => istanbulDay(Date.now() - n * DAY);
  const from = shift(days - 1);
  const pto = shift(days);
  const pfrom = shift(2 * days - 1);
  const inCur = (d: string | null) => !!d && d >= from && d <= today;
  const inPrev = (d: string | null) => !!d && d >= pfrom && d <= pto;
  const usage = s.usage ?? [];
  const activeOn = (d: string) => {
    const app = usage.filter((x) => x.day === d && x.screen === '_app');
    if (app.length) return app.reduce((a, x) => a + x.users, 0);
    const per = new Map<string, number>();
    for (const x of usage) if (x.day === d) per.set(x.screen, (per.get(x.screen) ?? 0) + x.users);
    return Math.max(0, ...per.values());
  };
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => shift(b - i));
  const cur = range(0, days - 1);
  const prev = range(days, 2 * days - 1);
  const avg = (list: string[]) => Math.round((list.reduce((a, d) => a + activeOn(d), 0) / list.length) * 10) / 10;
  const students = s.users.filter((u) => u.role === 'student');
  const signupDay = (u: DemoUser) => dayOf(u.created_at ?? null);
  const reds = s.redemptions.map((r) => ({ r, venue: s.campaigns.find((c) => c.id === r.campaign_id)?.venue_id, d: dayOf(r.created_at), u: dayOf(r.used_at) }));
  const count = <T,>(list: T[], f: (x: T) => boolean) => list.filter(f).length;
  const top = (ids: (string | undefined)[]) => {
    const m = new Map<string, number>();
    for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
    return [...m.entries()]
      .map(([id, n]) => ({ id, name: s.venues.find((v) => v.id === id)?.name ?? '?', n }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'tr'))
      .slice(0, 5);
  };
  const now = Date.now();
  const unis = new Map<number, number>();
  for (const u of students) if (u.university_id) unis.set(u.university_id, (unis.get(u.university_id) ?? 0) + 1);
  const appRows = usage.filter((x) => x.screen === '_app' && inCur(x.day));
  return {
    days,
    from,
    to: today,
    kpi: {
      dau: avg(cur),
      dau_prev: avg(prev),
      signups: count(students, (u) => inCur(signupDay(u))),
      signups_prev: count(students, (u) => inPrev(signupDay(u))),
      reviews: count(s.reviews, (r) => inCur(dayOf(r.created_at))),
      reviews_prev: count(s.reviews, (r) => inPrev(dayOf(r.created_at))),
      codes: count(reds, (x) => inCur(x.d)),
      codes_prev: count(reds, (x) => inPrev(x.d)),
      used: count(reds, (x) => inCur(x.u)),
      used_prev: count(reds, (x) => inPrev(x.u)),
      taken_used: count(reds, (x) => inCur(x.d) && !!x.u),
      taken_used_prev: count(reds, (x) => inPrev(x.d) && !!x.u),
      live_campaigns: count(s.campaigns, (c) => c.is_active && new Date(c.starts_at).getTime() <= now && new Date(c.ends_at).getTime() > now && !!s.venues.find((v) => v.id === c.venue_id)?.is_active),
      pending_applications: count(s.applications, (a) => a.status === 'beklemede'),
      open_reports: count(s.reports ?? [], (r) => r.status === 'acik'),
      students: students.length,
    },
    series: cur.map((d) => ({ day: d, active: activeOn(d), signups: count(students, (u) => signupDay(u) === d) })),
    top_reviews: top(s.reviews.filter((r) => inCur(dayOf(r.created_at))).map((r) => r.venue_id)),
    top_codes: top(reds.filter((x) => inCur(x.d)).map((x) => x.venue)),
    top_favorites: top(s.favorites.map((f) => f.venue_id)),
    universities: [...unis.entries()]
      .map(([id, n]) => ({ id, name: demoUniversities(s).find((u) => u.id === id)?.short_name ?? String(id), n }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'tr'))
      .slice(0, 12),
    platforms: {
      web: appRows.filter((x) => x.platform === 'web').reduce((a, x) => a + x.users, 0),
      mobile: appRows.filter((x) => x.platform !== 'web').reduce((a, x) => a + x.users, 0),
    },
  };
}

const publicCampaign = ({ created_at: _c, ...c }: DemoCampaign): Campaign => c;

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

function sendMail(s: Store, mail: Omit<DemoMail, 'id' | 'created_at'>) {
  s.outbox.unshift({ ...mail, id: uid(), created_at: iso() });
  s.outbox = s.outbox.slice(0, 30);
}

// Supabase'deki claim_verification_reminders + dogrulama-hatirlatma fonksiyonunun aynısı:
// süresi 14 gün içinde bitecek öğrencilere (mekan ve admin hariç) dönem başına bir hatırlatma.
function runReminderJob(s: Store) {
  const now = Date.now();
  for (const u of s.users) {
    if (u.role !== 'student' || !u.verified_at) continue;
    const ends = new Date(u.verified_at).getTime() + YEAR;
    const due = ends > now && ends <= now + 14 * DAY;
    const already = u.verify_reminder_sent_at && u.verify_reminder_sent_at >= u.verified_at;
    if (!due || already) continue;
    u.verify_reminder_sent_at = iso();
    sendMail(s, { to: u.email, kind: 'reminder', subject: 'Uğrak öğrenci doğrulaman yakında bitiyor', expires_at: iso(ends) });
  }
}

// ---- Fotoğraflar (Supabase'deki photo_guard / venue_photos ile aynı) ----
function photosOf(s: Store, venueId: string): VenuePhoto[] {
  return (s.photos ?? [])
    .filter((x) => x.venue_id === venueId)
    .sort((a, b) => a.position - b.position)
    .map(({ id, url, position }) => ({ id, url, position }));
}

function photoGuard(s: Store, u: DemoUser, venueId: string) {
  const v = s.venues.find((x) => x.id === venueId);
  if (!v) throw new AppError('NOT_FOUND', 'Mekan bulunamadı.');
  if (v.owner_id !== u.id && u.role !== 'admin') throw new AppError('FORBIDDEN', 'Sadece bu mekanın sahibi fotoğraf ekleyip silebilir.');
  assertOwnerActive(u);
}

// Demo mekanı (Tepe Çay Ocağı) için son 3 haftaya yayılmış temsili kod hareketleri.
// Öğle ve akşam yoğun; çoğu kullanılmış, bir kısmı süresi dolmuş. Sabit tohumla üretilir
// (her demo sıfırlamada aynı grafik çıkar).
function seedRedemptions(now: number): Store['redemptions'] {
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const hours = [9, 12, 12, 13, 13, 14, 15, 16, 17, 18, 20, 21, 21, 22];
  const users = ['demo-u1', 'demo-u2', 'demo-u3', 'demo-u4', 'demo-u5'];
  const out: Store['redemptions'] = [];
  for (let i = 0; i < 34; i++) {
    const day = Math.floor(rnd() * 21);
    const base = new Date(now - day * DAY);
    // İstanbul saati = UTC+3
    base.setUTCHours(hours[Math.floor(rnd() * hours.length)] - 3, Math.floor(rnd() * 60), 0, 0);
    const created = Math.min(base.getTime(), now - 60 * 60 * 1000);
    const used = rnd() < 0.76;
    out.push({
      id: `demo-r${i}`,
      campaign_id: '00000000-0000-4000-8000-000000001001',
      code: randomCode(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'),
      user_id: users[i % users.length],
      created_at: iso(created),
      expires_at: iso(created + 10 * 60 * 1000),
      used_at: used ? iso(created + Math.floor(1 + rnd() * 8) * 60 * 1000) : null,
    });
  }
  return out;
}

function randomCode(len: number, alphabet = '0123456789') {
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function ownedVenue(s: Store, u: DemoUser, venueId: string) {
  const v = s.venues.find((x) => x.id === venueId);
  if (!v || v.owner_id !== u.id) throw new AppError('FORBIDDEN', 'Bu mekan senin hesabına bağlı değil.');
  return v;
}

function countLive(s: Store, venueId: string, exceptId?: string) {
  const now = Date.now();
  return s.campaigns.filter(
    (c) => c.venue_id === venueId && c.is_active && new Date(c.ends_at).getTime() > now && c.id !== exceptId,
  ).length;
}

/** Sahip hesabını bul ya da aç (Edge Function admin-mekan ile aynı mantık). */
function ensureOwner(s: Store, email: string, name: string): { owner: DemoUser; created: boolean } {
  const mail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new AppError('OWNER', 'Sahibin e-postasını doğru gir.');
  const display = name.trim().slice(0, 24);
  if (!display) throw new AppError('OWNER', 'Sahibin adını gir.');
  const existing = s.users.find((u) => u.email === mail);
  if (existing) {
    if (existing.role === 'venue_owner') return { owner: existing, created: false };
    throw new AppError('OWNER', 'Bu e-posta bir öğrenci ya da admin hesabına ait. Mekan için işletme e-postası kullanılmalı.');
  }
  const owner: DemoUser = {
    id: uid(),
    email: mail,
    password: '',
    display_name: display,
    university_id: null,
    avatar: null,
    role: 'venue_owner',
    verified_at: null,
    email_confirmed: true,
    kvkk_accepted_at: null,
  };
  s.users.push(owner);
  return { owner, created: true };
}

function sendPasswordMail(s: Store, email: string, first: boolean) {
  sendMail(s, {
    to: email,
    kind: 'reset',
    subject: first ? 'Uğrak mekan hesabın hazır — şifreni belirle' : 'Uğrak şifreni belirle',
  });
}

export const demoApi: Api = {
  mode: 'demo',

  async getSession() {
    return sessionOf(await load());
  },

  onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },

  async signUp({ email, password, displayName, kvkkAccepted }: SignUpInput) {
    await delay();
    const check = checkStudentEmail(email);
    if (!check.ok) throw new AppError('DOMAIN', check.reason);
    if (!kvkkAccepted) throw new AppError('KVKK', 'Devam etmek için aydınlatma metnini onaylamalısın.');
    if (password.length < 8) throw new AppError('PASSWORD', 'Şifre en az 8 karakter olmalı.');
    const s = await load();
    const mail = email.trim().toLowerCase();
    if ((s.banned_emails ?? []).some((b) => b.email === mail && untilActive(b.until))) {
      throw new AppError('BANNED', 'Bu e-posta adresiyle şu an hesap açılamaz. Bir hata olduğunu düşünüyorsan Uğrak ekibine yaz.');
    }
    if (s.users.some((u) => u.email === mail)) {
      throw new AppError('EXISTS', 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.');
    }
    s.users.push({
      id: uid(),
      email: mail,
      password,
      display_name: findBlocked(displayName, s.blocked_terms ?? DEFAULT_BLOCKED_TERMS) ? 'Uğrakçı' : displayName.trim().slice(0, 24) || 'Uğrakçı',
      university_id: check.university.id,
      avatar: null,
      role: 'student',
      verified_at: null,
      email_confirmed: false,
      kvkk_accepted_at: iso(),
      created_at: iso(),
    });
    sendMail(s, { to: mail, kind: 'signup', subject: 'Uğrak — Öğrenci adresini doğrula' });
    await save(s);
    emitMail();
    return { needsVerification: true };
  },

  async signIn(email, password) {
    await delay();
    const s = await load();
    const u = s.users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || !u.password || u.password !== password) throw new AppError('CREDENTIALS', 'E-posta ya da şifre hatalı.');
    if (!u.email_confirmed) {
      throw new AppError('NOT_CONFIRMED', 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki linke tıkla.');
    }
    // Supabase Auth'taki gibi: kalıcı yasaklı hesap giriş yapamaz
    if (u.banned_until === 'infinity') throw new AppError('BANNED', BANNED_LOGIN_MESSAGE);
    s.sessionUserId = u.id;
    await save(s);
    emit(s, 'SIGNED_IN');
  },

  async signOut() {
    const s = await load();
    s.sessionUserId = null;
    await save(s);
    emit(s, 'SIGNED_OUT');
  },

  async resendVerification(email) {
    await delay();
    const s = await load();
    const mail = email.trim().toLowerCase();
    const u = s.users.find((x) => x.email === mail);
    if (u && !u.email_confirmed) {
      sendMail(s, { to: mail, kind: 'signup', subject: 'Uğrak — Öğrenci adresini doğrula' });
      await save(s);
      emitMail();
    }
  },

  async handleAuthRedirect() {
    // Demo modunda mail gerçekten gitmez; linkler uygulama içindeki demo gelen kutusunda.
    return false;
  },

  takeStartupLink() {
    return { recovery: false, error: null };
  },

  async requestPasswordReset(email) {
    await delay();
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new AppError('EMAIL', 'Geçerli bir e-posta adresi gir.');
    const s = await load();
    // Gerçek sistemdeki gibi: adres kayıtlı değilse de aynı yanıt (hesap avcılığına karşı).
    if (s.users.some((u) => u.email === mail)) {
      sendPasswordMail(s, mail, false);
      await save(s);
      emitMail();
    }
  },

  async updatePassword(password) {
    await delay();
    if (password.length < 8) throw new AppError('PASSWORD', 'Şifre en az 8 karakter olmalı.');
    const { s, u } = await currentUser();
    if (u.password && u.password === password) throw new AppError('PASSWORD', 'Yeni şifre eskisiyle aynı olamaz.');
    u.password = password;
    await save(s);
  },

  async deleteAccount(password) {
    await delay();
    const { s, u } = await currentUser();
    if (u.role !== 'student') throw new AppError('FORBIDDEN', 'Mekan ve admin hesapları uygulamadan silinemez. Bizimle iletişime geç.');
    if (u.password !== password) throw new AppError('PASSWORD', 'Şifre hatalı.');
    s.users = s.users.filter((x) => x.id !== u.id);
    const goneReviews = s.reviews.filter((r) => r.user_id === u.id).map((r) => r.id);
    s.reviews = s.reviews.filter((r) => r.user_id !== u.id);
    // Supabase ile aynı: silinen yorumun şikayetleri gider; kişinin yaptığı şikayetler kimliksiz kalır
    s.reports = (s.reports ?? [])
      .filter((x) => !x.review_id || !goneReviews.includes(x.review_id))
      .map((x) => (x.reporter_id === u.id ? { ...x, reporter_id: null } : x));
    s.votes = (s.votes ?? []).filter((x) => x.user_id !== u.id && !goneReviews.includes(x.review_id));
    s.favorites = s.favorites.filter((f) => f.user_id !== u.id);
    // Supabase ile aynı: kod kayıtları silinmez, kimliksiz kalır; kullanılmamış kodlar hemen geçersiz olur
    const nowIso = iso();
    s.redemptions = s.redemptions.map((r) =>
      r.user_id === u.id
        ? { ...r, user_id: null, expires_at: r.used_at || r.expires_at < nowIso ? r.expires_at : nowIso }
        : r,
    );
    s.outbox = s.outbox.filter((m) => m.to !== u.email);
    s.sessionUserId = null;
    await save(s);
    emit(s, 'SIGNED_OUT');
  },

  async getProfile() {
    const s = await load();
    const u = s.users.find((x) => x.id === s.sessionUserId);
    return u ? toProfile(u) : null;
  },

  async updateProfile(patch) {
    const { s, u } = await currentUser();
    if (patch.display_name !== undefined) {
      const name = patch.display_name.trim();
      if (name.length < 1 || name.length > 24) throw new AppError('NAME', 'Takma ad 1-24 karakter olmalı.');
      if (name !== u.display_name && findBlocked(name, s.blocked_terms ?? DEFAULT_BLOCKED_TERMS)) {
        throw new AppError('PROFANITY', 'Takma adında uygunsuz bir ifade var. Başka bir ad seç.');
      }
      u.display_name = name;
    }
    if (patch.avatar !== undefined) u.avatar = patch.avatar ? normalizeAvatar(patch.avatar) : null;
    await save(s);
    return toProfile(u);
  },

  async requestReverify(email) {
    await delay();
    const { s, u } = await currentUser();
    if (email.trim().toLowerCase() !== u.email) throw new AppError('EMAIL', 'Kod sadece hesabındaki edu adresine gönderilebilir.');
    sendMail(s, { to: u.email, kind: 'otp', subject: 'Uğrak — Yıllık doğrulama kodun', code: randomCode(6) });
    await save(s);
    emitMail();
  },

  async confirmReverify(_email, code) {
    await delay();
    const { s, u } = await currentUser();
    const mail = s.outbox.find(
      (m) => m.to === u.email && m.kind === 'otp' && Date.now() - new Date(m.created_at).getTime() < 15 * 60 * 1000,
    );
    if (!mail || mail.code !== code.trim()) throw new AppError('OTP', 'Kod hatalı ya da süresi dolmuş.');
    if (u.role === 'venue_owner') throw new AppError('FORBIDDEN', 'Mekan hesabı öğrenci doğrulaması yapamaz.');
    u.verified_at = iso();
    mail.opened = true;
    await save(s);
    emitMail();
  },

  async tryRefreshVerification() {
    // Demoda link yerine kod kullanılıyor (sahte gelen kutusu).
    return false;
  },

  async listCampuses() {
    const s = await load();
    return s.campuses.filter((c) => c.is_active).map(({ is_active: _a, ...c }) => c);
  },

  async listVenues() {
    const s = await load();
    const camps = liveCampaigns(s);
    return s.venues
      .filter((v) => v.is_active)
      .map((v) => ({
        ...publicVenue(v),
        photos: photosOf(s, v.id),
        stats: statsFor(s.reviews, v.id),
        campaigns: camps.filter((c) => c.venue_id === v.id).map(publicCampaign),
      }));
  },

  async getVenue(id) {
    const s = await load();
    const venue = s.venues.find((v) => v.id === id && v.is_active);
    if (!venue) return null;
    return {
      venue: { ...publicVenue(venue), photos: photosOf(s, id) },
      stats: statsFor(s.reviews, id),
      campaigns: liveCampaigns(s)
        .filter((c) => c.venue_id === id)
        .map(publicCampaign),
      // Supabase ile aynı: en faydalı yorumlar üstte, eşitse en yeni
      reviews: s.reviews
        .filter((r) => r.venue_id === id && visible(r))
        .map((r) => toReviewItem(s, r))
        .sort((a, b) => (b.vote_score ?? 0) - (a.vote_score ?? 0) || (b.helpful_count ?? 0) - (a.helpful_count ?? 0) || b.updated_at.localeCompare(a.updated_at)),
    };
  },

  async saveReview(venueId, scores, comment, tags = []) {
    await delay();
    const { s, u } = await currentUser();
    if (!isVerified(u)) throw new AppError('VERIFY', 'Yorum yapmak için öğrenci doğrulaman güncel olmalı.');
    if (!s.venues.some((v) => v.id === venueId && v.is_active)) throw new AppError('VENUE', 'Mekan kapalı.');
    for (const v of Object.values(scores)) {
      if (!(v >= 1 && v <= 5)) throw new AppError('SCORE', 'Dört kriterin hepsine 1-5 arası puan ver.');
    }
    const tagIssue = tagsProblem(cleanTags(tags));
    if (tagIssue) throw new AppError('DB', tagIssue);
    const text = comment.trim().slice(0, 500) || null;
    const now = iso();
    const existing = s.reviews.find((r) => r.user_id === u.id && r.venue_id === venueId);
    if (!existing || existing.comment !== text) guardText(s, text);
    if (existing) {
      if (existing.comment !== text) existing.reports_cleared_at = null;
      Object.assign(existing, scores, { comment: text, tags: cleanTags(tags), updated_at: now });
    } else {
      s.reviews.push({ id: uid(), user_id: u.id, venue_id: venueId, ...scores, comment: text, tags: cleanTags(tags), created_at: now, updated_at: now });
    }
    await save(s);
  },

  async replyToReview(reviewId, text) {
    await delay();
    const { s, u } = await currentUser();
    // Supabase'deki reply_to_review ile aynı kurallar
    const r = s.reviews.find((x) => x.id === reviewId && visible(x));
    if (!r) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    const t = (text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() || null;
    if (u.role === 'admin') {
      if (t) throw new AppError('FORBIDDEN', 'Admin cevap yazamaz, sadece silebilir.');
    } else if (s.venues.find((v) => v.id === r.venue_id)?.owner_id !== u.id) {
      throw new AppError('FORBIDDEN', 'Sadece bu mekanın sahibi cevap yazabilir.');
    } else {
      assertOwnerActive(u);
    }
    if (t && (t.length < 2 || t.length > 300)) throw new AppError('REPLY', 'Cevap 2-300 karakter olmalı.');
    if (t !== r.owner_reply) guardText(s, t);
    r.owner_reply = t;
    r.owner_reply_at = t ? iso() : null;
    await save(s);
  },

  async listNotifications() {
    const s = await load();
    return (s.notifications ?? [])
      .filter((n) => n.user_id === s.sessionUserId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 50)
      .map(({ user_id: _u, ...n }) => n);
  },

  async unreadNotificationCount() {
    const s = await load();
    return (s.notifications ?? []).filter((n) => n.user_id === s.sessionUserId && !n.read_at).length;
  },

  async markNotificationsRead(ids) {
    const { s, u } = await currentUser();
    for (const n of s.notifications ?? []) {
      if (n.user_id === u.id && !n.read_at && (!ids || ids.includes(n.id))) n.read_at = iso();
    }
    await save(s);
  },

  async setNotifyCampaigns(on) {
    const { s, u } = await currentUser();
    if (u.role !== 'student') throw new AppError('FORBIDDEN', 'Kampanya bildirimleri öğrencilere özel.');
    u.notify_campaigns = !!on;
    await save(s);
    return !!on;
  },

  async weeklyVenues() {
    const s = await load();
    const since = Date.now() - 7 * DAY;
    const out: WeeklyVenue[] = [];
    for (const v of s.venues.filter((x) => x.is_active)) {
      const reviews_7d = s.reviews.filter((r) => r.venue_id === v.id && visible(r) && new Date(r.created_at).getTime() > since).length;
      const camp = new Set(s.campaigns.filter((c) => c.venue_id === v.id).map((c) => c.id));
      const codes_7d = s.redemptions.filter(
        (d) => camp.has(d.campaign_id) && d.created_at && new Date(d.created_at).getTime() > since,
      ).length;
      if (reviews_7d + codes_7d > 0) out.push({ venue_id: v.id, reviews_7d, codes_7d, score: reviews_7d * 3 + codes_7d });
    }
    return out;
  },

  async trackScreen(screen, platform) {
    const s = await load();
    if (!s.sessionUserId || !TRACKED_SCREENS.includes(screen)) return;
    const day = istanbulDay();
    s.usage ??= [];
    s.usage_seen = (s.usage_seen ?? []).filter((x) => x.day === day);
    // ekran + "_app" (uygulamayı bugün açan farklı kişi)
    let changed = false;
    for (const key of [screen, '_app']) {
      if (s.usage_seen.some((x) => x.user_id === s.sessionUserId && x.screen === key)) continue;
      s.usage_seen.push({ day, user_id: s.sessionUserId, screen: key });
      const row = s.usage.find((x) => x.day === day && x.screen === key && x.platform === platform);
      if (row) row.users += 1;
      else s.usage.push({ day, screen: key, platform, users: 1 });
      changed = true;
    }
    if (changed) await save(s);
  },

  async adminUsage(days) {
    const { s, u } = await currentUser();
    if (u.role !== 'admin') throw new AppError('FORBIDDEN', 'Sadece admin görebilir.');
    const from = istanbulDay(Date.now() - (Math.min(Math.max(days, 1), 90) - 1) * DAY);
    return (s.usage ?? [])
      .filter((x) => x.day >= from && x.screen !== '_app')
      .sort((a, b) => b.day.localeCompare(a.day) || b.users - a.users);
  },

  async adminStats(days) {
    const { s } = await requireRole('admin');
    return demoStats(s, days);
  },

  async myBadgeStats() {
    const { s, u } = await currentUser();
    const mine = s.reviews.filter((r) => r.user_id === u.id && visible(r));
    const ids = new Set(mine.map((r) => r.id));
    return {
      reviews: mine.length,
      venues: new Set(mine.map((r) => r.venue_id)).size,
      codes_used: s.redemptions.filter((d) => d.user_id === u.id && d.used_at).length,
      helpful_received: (s.votes ?? []).filter((v) => ids.has(v.review_id) && voteValue(v) === 1).length,
      tagged_reviews: mine.filter((r) => (r.tags ?? []).length > 0).length,
    };
  },

  async adminUsers(query, reviewId) {
    const { s } = await requireRole('admin');
    const q = query.trim().toLocaleLowerCase('tr').slice(0, 60);
    const author = reviewId ? s.reviews.find((r) => r.id === reviewId)?.user_id : undefined;
    const monthAgo = Date.now() - 30 * DAY;
    const rows: AdminUser[] = s.users
      .filter((u) => (reviewId ? u.id === author : !q || u.display_name.toLocaleLowerCase('tr').includes(q) || u.email.includes(q)))
      .map((u) => {
        const mine = s.reviews.filter((r) => r.user_id === u.id);
        const ids = new Set(mine.map((r) => r.id));
        const banned = isBanned(u);
        return {
          id: u.id,
          display_name: u.display_name,
          email: u.email,
          role: u.role,
          university: universityById(u.university_id)?.name ?? null,
          created_at: (u as any).created_at ?? u.verified_at ?? iso(),
          verified_at: u.verified_at,
          banned_until: banned ? u.banned_until! : null,
          ban_reason: banned ? u.ban_reason ?? null : null,
          review_count: mine.length,
          hidden_count: mine.filter((r) => r.hidden_at).length,
          auto_hidden_30d: mine.filter((r) => r.hidden_reason === 'sikayet' && r.hidden_at && new Date(r.hidden_at).getTime() > monthAgo).length,
          open_reports: (s.reports ?? []).filter((x) => x.review_id && ids.has(x.review_id) && x.status === 'acik').length,
          warning_count: (s.moderation ?? []).filter((m) => m.user_id === u.id && m.action === 'uyari').length,
          venues: s.venues.filter((v) => v.owner_id === u.id).map((v) => v.name).sort((a, b) => a.localeCompare(b, 'tr')),
        };
      });
    const score = (r: AdminUser) => (r.banned_until ? 4 : 0) + (r.auto_hidden_30d >= 3 ? 2 : 0) + (r.open_reports > 0 ? 1 : 0);
    return rows.sort((a, b) => score(b) - score(a) || b.open_reports - a.open_reports).slice(0, 50);
  },

  async adminModerate(userId, action, reason, days) {
    const { s, u: admin } = await requireRole('admin');
    if (userId === admin.id) throw new AppError('FORBIDDEN', 'Kendi hesabına işlem yapamazsın.');
    const t = s.users.find((x) => x.id === userId);
    if (!t) throw new AppError('NOT_FOUND', 'Kullanıcı bulunamadı.');
    if (t.role === 'admin') throw new AppError('FORBIDDEN', 'Bir admin yasaklanamaz.');
    const why = reason.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (why.length < 5 || why.length > 300) throw new AppError('INPUT', 'Gerekçe 5-300 karakter olmalı.');
    let until: string | null = null;
    const details: Record<string, unknown> = {};
    if (action === 'aski') {
      if (days !== 7 && days !== 30) throw new AppError('INPUT', 'Askı süresi 7 ya da 30 gün olmalı.');
      if (t.banned_until === 'infinity') throw new AppError('INPUT', 'Kullanıcı zaten kalıcı yasaklı. Önce yasağı kaldır.');
      until = new Date(Date.now() + days * DAY).toISOString();
    } else if (action === 'kalici') {
      until = 'infinity';
      const mine = s.reviews.filter((r) => r.user_id === userId && !r.hidden_at);
      for (const r of mine) Object.assign(r, { hidden_at: iso(), hidden_reason: 'ban' });
      details.hidden_reviews = mine.length;
      const venueIds = new Set(s.venues.filter((v) => v.owner_id === userId).map((v) => v.id));
      const replied = s.reviews.filter((r) => venueIds.has(r.venue_id) && r.owner_reply);
      details.removed_replies = replied.map((r) => ({ review_id: r.id, text: r.owner_reply, at: r.owner_reply_at }));
      for (const r of replied) Object.assign(r, { owner_reply: null, owner_reply_at: null });
      const live = s.campaigns.filter((c) => venueIds.has(c.venue_id) && c.is_active);
      for (const c of live) c.is_active = false;
      details.stopped_campaigns = live.length;
    } else if (action === 'kaldir') {
      if (!isBanned(t)) throw new AppError('INPUT', 'Bu kullanıcının aktif bir askısı ya da yasağı yok.');
      const back = s.reviews.filter((r) => r.user_id === userId && r.hidden_reason === 'ban');
      for (const r of back) Object.assign(r, { hidden_at: null, hidden_reason: null });
      details.restored_reviews = back.length;
    } else if (action !== 'uyari') {
      throw new AppError('INPUT', 'Geçersiz işlem.');
    }
    s.banned_emails ??= [];
    s.banned_emails = s.banned_emails.filter((b) => b.email !== t.email);
    if (action === 'aski' || action === 'kalici') {
      Object.assign(t, { banned_until: until, ban_reason: why });
      s.banned_emails.push({ email: t.email, until: until! });
    } else if (action === 'kaldir') {
      Object.assign(t, { banned_until: null, ban_reason: null });
    }
    (s.moderation ??= []).unshift({
      id: uid(), user_id: userId, admin_id: admin.id, action, reason: why, until,
      created_at: iso(), admin_name: admin.display_name, seen_at: null, details,
    });
    await save(s);
    return until;
  },

  async adminModerationLog(userId) {
    const { s } = await requireRole('admin');
    return (s.moderation ?? []).filter((m) => m.user_id === userId).slice(0, 50)
      .map(({ user_id: _u, admin_id: _a, ...m }) => m);
  },

  async myModerationNotices() {
    const { s, u } = await currentUser();
    return (s.moderation ?? []).filter((m) => m.user_id === u.id && !m.seen_at).slice(0, 10)
      .map(({ id, action, reason, until, created_at }) => ({ id, action: action as ModerationAction, reason, until, created_at }));
  },

  async ackModerationNotices() {
    const { s, u } = await currentUser();
    for (const m of s.moderation ?? []) if (m.user_id === u.id && !m.seen_at) m.seen_at = iso();
    await save(s);
  },

  async adminBlockedTerms() {
    const { s } = await requireRole('admin');
    return [...(s.blocked_terms ?? DEFAULT_BLOCKED_TERMS)].sort((a, b) => a.term.localeCompare(b.term));
  },

  async adminSetBlockedTerm(term, mode, on) {
    const { s } = await requireRole('admin');
    const v = normalizeText(term.trim());
    if (!/^[a-zı]{2,30}$/.test(v)) throw new AppError('INPUT', 'İfade 2-30 harf olmalı, boşluk ve sembol içermemeli.');
    const list = (s.blocked_terms ??= [...DEFAULT_BLOCKED_TERMS]);
    const i = list.findIndex((x) => x.term === v);
    if (on) {
      if (i >= 0) list[i].mode = mode;
      else list.push({ term: v, mode });
    } else if (i >= 0) list.splice(i, 1);
    await save(s);
    return v;
  },

  async teamNoteReview(reviewId, text) {
    await delay();
    const { s, u } = await currentUser();
    // Supabase'deki team_note_review ile aynı kurallar
    if (u.role !== 'admin') throw new AppError('FORBIDDEN', 'Uğrak ekibi notunu sadece admin yazabilir.');
    const r = s.reviews.find((x) => x.id === reviewId && visible(x));
    if (!r) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    const t = (text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() || null;
    if (t && (t.length < 2 || t.length > 300)) throw new AppError('REPLY', 'Not 2-300 karakter olmalı.');
    r.team_note = t;
    r.team_note_at = t ? iso() : null;
    await save(s);
  },

  async setReviewVote(reviewId, vote) {
    await delay();
    const { s, u } = await currentUser();
    // Supabase'deki set_review_vote ile aynı kurallar
    if (![-1, 0, 1].includes(vote)) throw new AppError('INPUT', 'Geçersiz oy.');
    if (!isVerified(u)) throw new AppError('VERIFY', 'Oy vermek için öğrenci doğrulaman güncel olmalı.');
    const r = s.reviews.find((x) => x.id === reviewId && visible(x) && s.venues.some((v) => v.id === x.venue_id && v.is_active));
    if (!r) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    if (r.user_id === u.id) throw new AppError('VOTE', 'Kendi yorumuna oy veremezsin.');
    s.votes = (s.votes ?? []).filter((x) => !(x.review_id === reviewId && x.user_id === u.id));
    if (vote !== 0) s.votes.push({ review_id: reviewId, user_id: u.id, value: vote });
    await save(s);
    const all = s.votes.filter((x) => x.review_id === reviewId);
    const helpful = all.filter((x) => voteValue(x) === 1).length;
    return { helpful, unhelpful: all.length - helpful };
  },

  async deleteReview(venueId) {
    const { s, u } = await currentUser();
    const gone = s.reviews.filter((r) => r.user_id === u.id && r.venue_id === venueId).map((r) => r.id);
    s.reviews = s.reviews.filter((r) => !gone.includes(r.id));
    s.reports = (s.reports ?? []).filter((x) => !x.review_id || !gone.includes(x.review_id));
    s.votes = (s.votes ?? []).filter((x) => !gone.includes(x.review_id));
    await save(s);
  },

  async reportReview(reviewId, reason, note) {
    await delay();
    const { s, u } = await currentUser();
    const reporter = reportGuard(s, u);
    if (!REVIEW_REPORT_REASONS.some((r) => r.key === reason)) throw new AppError('REPORT', 'Bir şikayet nedeni seç.');
    const text = cleanReportNote(reason, note);
    guardText(s, text);
    const r = s.reviews.find((x) => x.id === reviewId && visible(x) && s.venues.some((v) => v.id === x.venue_id && v.is_active));
    if (!r) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    if (r.user_id === u.id) throw new AppError('REPORT', 'Kendi yorumunu şikayet edemezsin.');
    if (s.reports!.some((x) => x.reporter_id === reporter && x.review_id === reviewId)) {
      throw new AppError('DUPLICATE', 'Bu yorumu zaten şikayet ettin.');
    }
    s.reports!.push({ id: uid(), reporter_id: reporter, kind: 'review', review_id: reviewId, venue_id: null, reason, note: text, status: 'acik', created_at: iso() });
    if (!r.reports_cleared_at) {
      const open = new Set(s.reports!.filter((x) => x.review_id === reviewId && x.status === 'acik' && x.reporter_id).map((x) => x.reporter_id));
      if (open.size >= 3) Object.assign(r, { hidden_at: iso(), hidden_reason: 'sikayet' });
    }
    await save(s);
  },

  async reportVenue(venueId, reason, note) {
    await delay();
    const { s, u } = await currentUser();
    const reporter = reportGuard(s, u);
    if (!VENUE_REPORT_REASONS.some((r) => r.key === reason)) throw new AppError('REPORT', 'Bir bildirim nedeni seç.');
    const text = cleanReportNote(reason, note);
    guardText(s, text);
    if (!s.venues.some((v) => v.id === venueId && v.is_active)) throw new AppError('NOT_FOUND', 'Mekan bulunamadı.');
    if (s.reports!.some((x) => x.reporter_id === reporter && x.venue_id === venueId && x.status === 'acik')) {
      throw new AppError('DUPLICATE', 'Bu mekan için bildirimin zaten inceleniyor.');
    }
    s.reports!.push({ id: uid(), reporter_id: reporter, kind: 'venue', review_id: null, venue_id: venueId, reason, note: text, status: 'acik', created_at: iso() });
    await save(s);
  },

  async myReviews() {
    const { s, u } = await currentUser();
    return s.reviews
      .filter((r) => r.user_id === u.id)
      .map((r) => ({
        ...toReviewItem(s, r),
        venue_name: s.venues.find((v) => v.id === r.venue_id)?.name ?? '—',
        is_hidden: !!r.hidden_at,
      }));
  },

  async listFavorites() {
    const s = await load();
    return s.favorites.filter((f) => f.user_id === s.sessionUserId).map((f) => f.venue_id);
  },

  async toggleFavorite(venueId) {
    const { s, u } = await currentUser();
    const has = s.favorites.some((f) => f.user_id === u.id && f.venue_id === venueId);
    s.favorites = has
      ? s.favorites.filter((f) => !(f.user_id === u.id && f.venue_id === venueId))
      : [...s.favorites, { user_id: u.id, venue_id: venueId }];
    await save(s);
    return !has;
  },

  async createRedemption(campaignId) {
    await delay();
    const { s, u } = await currentUser();
    if (!isVerified(u)) throw new AppError('VERIFY', 'Kampanya kodu için doğrulanmış öğrenci olmalısın.');
    if (!liveCampaigns(s).some((c) => c.id === campaignId)) throw new AppError('CAMPAIGN', 'Kampanya aktif değil.');
    const existing = s.redemptions.find(
      (r) => r.user_id === u.id && r.campaign_id === campaignId && !r.used_at && new Date(r.expires_at).getTime() > Date.now(),
    );
    if (existing) {
      const { user_id: _u, created_at: _c, ...pub } = existing;
      return pub;
    }
    let code = '';
    do code = randomCode(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    while (s.redemptions.some((r) => r.code === code));
    const red = {
      id: uid(),
      user_id: u.id,
      campaign_id: campaignId,
      code,
      expires_at: iso(Date.now() + 10 * 60 * 1000),
      used_at: null,
      created_at: iso(),
    };
    s.redemptions.push(red);
    await save(s);
    const { user_id: _u, created_at: _c, ...pub } = red;
    return pub;
  },

  async submitApplication(input) {
    await delay();
    const a = {
      venue_name: input.venue_name.trim(),
      contact_name: input.contact_name.trim(),
      phone: input.phone.replace(/[^\d+]/g, ''),
      email: input.email.trim().toLowerCase(),
      district: input.district?.trim() || null,
      note: input.note?.trim() || null,
    };
    if (a.venue_name.length < 2 || a.venue_name.length > 80) throw new AppError('APPLY', 'Mekan adı 2-80 karakter olmalı.');
    if (a.contact_name.length < 2 || a.contact_name.length > 60) throw new AppError('APPLY', 'Adın 2-60 karakter olmalı.');
    if (a.phone.length < 7 || a.phone.length > 20) throw new AppError('APPLY', 'Telefon numarasını kontrol et.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) throw new AppError('APPLY', 'Geçerli bir e-posta adresi gir.');
    if ((a.district ?? '').length > 40) throw new AppError('APPLY', 'Semt en fazla 40 karakter.');
    if ((a.note ?? '').length > 500) throw new AppError('APPLY', 'Not en fazla 500 karakter.');
    const s = await load();
    guardText(s, a.venue_name, a.contact_name, a.note);
    const recent = s.applications.some(
      (x) => (x.phone === a.phone || x.email === a.email) && Date.now() - new Date(x.created_at).getTime() < DAY,
    );
    if (recent) throw new AppError('APPLY', 'Bu iletişim bilgisiyle son 24 saatte zaten başvuru yapılmış.');
    s.applications.unshift({ ...a, id: uid(), status: 'beklemede', created_at: iso(), admin_note: null, venue_id: null, decided_at: null });
    await save(s);
  },

  // ---------------- Mekan sahibi ----------------

  async myVenues() {
    const { s, u } = await currentUser();
    return s.venues
      .filter((v) => v.owner_id === u.id)
      .map(({ owner_id: _o, ...v }) => v)
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  },

  async ownerDashboard(venueId) {
    const { s, u } = await currentUser();
    const v = ownedVenue(s, u, venueId);
    const since = Date.now() - 30 * DAY;
    const camps = s.campaigns.filter((c) => c.venue_id === venueId);
    const campIds = new Set(camps.map((c) => c.id));
    return {
      venue: (({ owner_id: _o, ...rest }) => rest)(v),
      stats: statsFor(s.reviews, venueId),
      favorites: s.favorites.filter((f) => f.venue_id === venueId).length,
      campaigns: [...camps].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(publicCampaign),
      redemptions: s.redemptions
        .filter((r) => campIds.has(r.campaign_id) && new Date(r.created_at ?? r.expires_at).getTime() > since)
        .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
        .map((r) => ({
          id: r.id,
          campaign_id: r.campaign_id,
          campaign_title: camps.find((c) => c.id === r.campaign_id)?.title ?? '—',
          created_at: r.created_at ?? r.expires_at,
          expires_at: r.expires_at,
          used_at: r.used_at,
        })),
      reviews: s.reviews
        .filter((r) => r.venue_id === venueId && visible(r))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, 30)
        .map((r) => toReviewItem(s, r)),
    };
  },

  async createCampaign(venueId, input) {
    await delay();
    const { s, u } = await currentUser();
    const v = ownedVenue(s, u, venueId);
    assertOwnerActive(u);
    const problem = validateCampaign(input);
    if (problem) throw new AppError('CAMPAIGN', problem);
    guardText(s, input.title, input.description, input.discount_text);
    if (!v.is_active) throw new AppError('CAMPAIGN', 'Mekan kapalıyken kampanya açılamaz.');
    if (countLive(s, venueId) >= MAX_LIVE_CAMPAIGNS) {
      throw new AppError('CAMPAIGN', `Aynı anda en fazla ${MAX_LIVE_CAMPAIGNS} kampanya yürürlükte olabilir. Önce birini durdur.`);
    }
    s.campaigns.push({
      id: uid(),
      venue_id: venueId,
      title: input.title.trim(),
      discount_text: input.discount_text.trim(),
      description: input.description?.trim() || null,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      is_active: true,
      created_at: iso(),
    });
    notifyFavoriters(s, s.campaigns[s.campaigns.length - 1]);
    await save(s);
  },

  async updateCampaign(id, patch) {
    await delay();
    const { s, u } = await currentUser();
    const c = s.campaigns.find((x) => x.id === id);
    if (!c) throw new AppError('FORBIDDEN', 'Kampanya bulunamadı.');
    const v = ownedVenue(s, u, c.venue_id);
    assertOwnerActive(u);
    const next = { ...c, ...patch };
    const end = new Date(next.ends_at).getTime();
    if (patch.ends_at !== undefined) {
      if (end <= Date.now()) throw new AppError('CAMPAIGN', 'Bitiş tarihi geçmişte olamaz.');
      if (end <= new Date(next.starts_at).getTime()) throw new AppError('CAMPAIGN', 'Bitiş, başlangıçtan sonra olmalı.');
      if (end - new Date(next.starts_at).getTime() > MAX_CAMPAIGN_DAYS * DAY) {
        throw new AppError('CAMPAIGN', `Bir kampanya en fazla ${MAX_CAMPAIGN_DAYS} gün sürebilir.`);
      }
    }
    if (patch.is_active && !c.is_active) {
      if (end <= Date.now()) throw new AppError('CAMPAIGN', 'Süresi bitmiş kampanya yeniden başlatılamaz; yenisini aç.');
      if (!v.is_active) throw new AppError('CAMPAIGN', 'Mekan kapalıyken kampanya açılamaz.');
      if (countLive(s, c.venue_id, c.id) >= MAX_LIVE_CAMPAIGNS) {
        throw new AppError('CAMPAIGN', `Aynı anda en fazla ${MAX_LIVE_CAMPAIGNS} kampanya yürürlükte olabilir. Önce birini durdur.`);
      }
    }
    const restarted = !!patch.is_active && !c.is_active;
    Object.assign(c, patch);
    if (restarted) notifyFavoriters(s, c);
    await save(s);
  },

  async redeemCode(raw) {
    await delay(150);
    const { s, u } = await currentUser();
    const mine = s.venues.filter((v) => v.owner_id === u.id);
    if (!mine.length) throw new AppError('FORBIDDEN', 'Kod doğrulamak için mekan hesabıyla giriş yapmalısın.');
    const now = Date.now();
    s.attempts = s.attempts.filter((a) => now - a.at < DAY);
    const fails = s.attempts.filter((a) => a.owner_id === u.id && !a.ok && now - a.at < 10 * 60 * 1000).length;
    const result = (ok: boolean, reason: RedeemResult['reason'], title: string | null = null, used: string | null = null) => {
      if (reason !== 'LIMIT') s.attempts.push({ owner_id: u.id, at: now, ok });
      return { ok, reason, campaign_title: title, used_at: used } as RedeemResult;
    };
    let out: RedeemResult;
    const code = normalizeCode(raw);
    if (fails >= REDEEM_FAIL_LIMIT) out = result(false, 'LIMIT');
    else if (!code) out = result(false, 'FORMAT');
    else {
      const r = s.redemptions.find((x) => x.code === code);
      const c = r && s.campaigns.find((x) => x.id === r.campaign_id);
      const v = c && mine.find((x) => x.id === c.venue_id);
      if (!r || !c || !v) out = result(false, 'NOT_FOUND');
      else if (r.used_at) out = result(false, 'USED', c.title, r.used_at);
      else if (new Date(r.expires_at).getTime() < now) out = result(false, 'EXPIRED', c.title);
      else if (!c.is_active || !v.is_active) out = result(false, 'STOPPED', c.title);
      else {
        r.used_at = iso(now);
        out = result(true, 'OK', c.title, r.used_at);
      }
    }
    await save(s);
    return out;
  },

  // ---------------- Admin ----------------

  async adminApplications() {
    await requireRole('admin');
    const s = await load();
    return [...s.applications].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async adminUpdateApplication(id, patch) {
    const { s } = await requireRole('admin');
    const a = s.applications.find((x) => x.id === id);
    if (!a) throw new AppError('NOT_FOUND', 'Başvuru bulunamadı.');
    if (patch.status && a.status === 'onaylandi') throw new AppError('APP', 'Onaylanmış başvurunun durumu değiştirilemez.');
    if (patch.admin_note !== undefined) a.admin_note = patch.admin_note?.trim().slice(0, 500) || null;
    if (patch.status && patch.status !== a.status) {
      a.status = patch.status;
      a.decided_at = iso();
    }
    await save(s);
  },

  async adminApprove(applicationId, venue, owner): Promise<InviteResult> {
    await delay();
    const { s } = await requireRole('admin');
    const a = s.applications.find((x) => x.id === applicationId);
    if (!a) throw new AppError('NOT_FOUND', 'Başvuru bulunamadı.');
    if (a.status === 'onaylandi' || a.status === 'reddedildi') throw new AppError('APP', 'Bu başvuru zaten sonuçlanmış.');
    const problem = validateVenue(venue);
    if (problem) throw new AppError('VENUE', problem);
    const { owner: o, created } = ensureOwner(s, owner.email, owner.name);
    const id = uid();
    s.venues.push({
      id,
      name: venue.name.trim(),
      category: venue.category,
      description: venue.description?.trim() || null,
      district: venue.district.trim(),
      address: venue.address?.trim() || null,
      lat: venue.lat,
      lng: venue.lng,
      price_level: venue.price_level as 1 | 2 | 3,
      university_id: null,
      is_active: true,
      owner_id: o.id,
    });
    a.status = 'onaylandi';
    a.venue_id = id;
    a.decided_at = iso();
    if (created) sendPasswordMail(s, o.email, true);
    await save(s);
    emitMail();
    return { newAccount: created, mailSent: created, mailError: null };
  },

  async adminVenues() {
    const { s } = await requireRole('admin');
    const now = Date.now();
    return s.venues
      .map((v) => {
        const o = s.users.find((u) => u.id === v.owner_id);
        const { owner_id: _o, ...rest } = v;
        return {
          ...rest,
          owner_email: o?.email ?? null,
          owner_name: o?.display_name ?? null,
          owner_joined: !!o?.password,
          live_campaigns: s.campaigns.filter(
            (c) => c.venue_id === v.id && c.is_active && new Date(c.ends_at).getTime() > now,
          ).length,
          review_count: s.reviews.filter((r) => r.venue_id === v.id && visible(r)).length,
        };
      })
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name, 'tr'));
  },

  async adminUpdateVenue(id, patch) {
    const { s } = await requireRole('admin');
    const v = s.venues.find((x) => x.id === id);
    if (!v) throw new AppError('NOT_FOUND', 'Mekan bulunamadı.');
    const next = { ...v, ...patch } as DemoVenue;
    if (patch.name !== undefined || patch.description !== undefined) guardText(s, patch.name, patch.description);
    const problem = validateVenue({ ...next, address: next.address, description: next.description });
    if (problem) throw new AppError('VENUE', problem);
    Object.assign(v, patch);
    await save(s);
  },

  async venuePhotos(venueId) {
    const { s } = await currentUser();
    return photosOf(s, venueId);
  },

  async addVenuePhoto(venueId, picked) {
    const { s, u } = await currentUser();
    photoGuard(s, u, venueId);
    s.photos ??= [];
    if (s.photos.filter((x) => x.venue_id === venueId).length >= MAX_PHOTOS) {
      throw new AppError('PHOTO', 'Bir mekana en fazla 6 fotoğraf eklenebilir.');
    }
    // Demo verisi tarayıcıda tutulduğu için daha küçük kaydedilir
    const p = await preparePhoto(picked, 900, 0.6);
    const pos = Math.max(-1, ...s.photos.filter((x) => x.venue_id === venueId).map((x) => x.position)) + 1;
    s.photos.push({ id: uid(), venue_id: venueId, url: `data:image/jpeg;base64,${p.base64}`, position: pos });
    await save(s);
  },

  async deleteVenuePhoto(photoId) {
    const { s, u } = await currentUser();
    const ph = (s.photos ?? []).find((x) => x.id === photoId);
    if (!ph) throw new AppError('NOT_FOUND', 'Fotoğraf bulunamadı.');
    photoGuard(s, u, ph.venue_id);
    s.photos = (s.photos ?? []).filter((x) => x.id !== photoId);
    await save(s);
  },

  async setVenueCover(photoId) {
    const { s, u } = await currentUser();
    const ph = (s.photos ?? []).find((x) => x.id === photoId);
    if (!ph) throw new AppError('NOT_FOUND', 'Fotoğraf bulunamadı.');
    photoGuard(s, u, ph.venue_id);
    ph.position = Math.min(...(s.photos ?? []).filter((x) => x.venue_id === ph.venue_id).map((x) => x.position)) - 1;
    await save(s);
  },

  async setVenueHours(venueId, hours) {
    await delay();
    const { s, u } = await currentUser();
    const v = s.venues.find((x) => x.id === venueId);
    if (!v) throw new AppError('NOT_FOUND', 'Mekan bulunamadı.');
    // Supabase ile aynı: sadece kendi mekanı ya da admin
    if (v.owner_id !== u.id && u.role !== 'admin') throw new AppError('FORBIDDEN', 'Sadece bu mekanın sahibi saatleri değiştirebilir.');
    assertOwnerActive(u);
    const problem = hoursProblem(hours);
    if (problem) throw new AppError('HOURS', problem);
    v.hours = hours ? normalizeHours(hours) : null;
    await save(s);
  },

  async adminAssignOwner(venueId, owner) {
    await delay();
    const { s } = await requireRole('admin');
    const v = s.venues.find((x) => x.id === venueId);
    if (!v) throw new AppError('NOT_FOUND', 'Mekan bulunamadı.');
    const { owner: o, created } = ensureOwner(s, owner.email, owner.name);
    v.owner_id = o.id;
    if (created) sendPasswordMail(s, o.email, true);
    await save(s);
    emitMail();
    return { newAccount: created, mailSent: created, mailError: null };
  },

  async adminResendInvite(venueId) {
    const { s } = await requireRole('admin');
    const v = s.venues.find((x) => x.id === venueId);
    const o = v && s.users.find((u) => u.id === v.owner_id);
    if (!o) throw new AppError('NOT_FOUND', 'Bu mekanın sahibi yok.');
    sendPasswordMail(s, o.email, !o.password);
    await save(s);
    emitMail();
  },

  async adminDetachOwner(venueId) {
    const { s } = await requireRole('admin');
    const v = s.venues.find((x) => x.id === venueId);
    if (v) v.owner_id = null;
    await save(s);
  },

  async adminReviews(onlyHidden) {
    const { s } = await requireRole('admin');
    return s.reviews
      .filter((r) => !onlyHidden || r.hidden_at)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 200)
      .map((r) => ({
        id: r.id,
        venue_id: r.venue_id,
        venue_name: s.venues.find((v) => v.id === r.venue_id)?.name ?? '—',
        display_name: author(s, r.user_id).display_name,
        price: r.price,
        study: r.study,
        portion: r.portion,
        vibe: r.vibe,
        comment: r.comment,
        updated_at: r.updated_at,
        hidden_at: r.hidden_at ?? null,
      }));
  },

  async adminSetReviewHidden(id, hidden) {
    const { s } = await requireRole('admin');
    if (!s.reviews.some((x) => x.id === id)) throw new AppError('NOT_FOUND', 'Yorum bulunamadı.');
    // Supabase ile aynı: gizleme açık şikayetleri kabul eder, geri açma "sorun yok" sayılır
    resolveReports(s, 'review', id, hidden ? 'gizle' : 'sorun_yok');
    if (!hidden) Object.assign(s.reviews.find((x) => x.id === id)!, { hidden_at: null, hidden_reason: null });
    await save(s);
  },

  async adminReports(openOnly) {
    const { s } = await requireRole('admin');
    const groups = new Map<string, DemoReport[]>();
    for (const x of s.reports ?? []) {
      const key = `${x.kind}:${x.review_id ?? x.venue_id}`;
      groups.set(key, [...(groups.get(key) ?? []), x]);
    }
    const out: AdminReport[] = [];
    for (const list of groups.values()) {
      const first = list[0];
      const open = list.filter((x) => x.status === 'acik');
      if (openOnly && open.length === 0) continue;
      const shown = (openOnly ? open : list).slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
      const r = first.review_id ? s.reviews.find((x) => x.id === first.review_id) : undefined;
      const venueId = r?.venue_id ?? first.venue_id;
      out.push({
        kind: first.kind,
        target_id: (first.review_id ?? first.venue_id)!,
        venue_id: venueId,
        venue_name: s.venues.find((v) => v.id === venueId)?.name ?? null,
        review_comment: r?.comment ?? null,
        review_author: r ? author(s, r.user_id).display_name : null,
        review_hidden_at: r?.hidden_at ?? null,
        hidden_reason: r?.hidden_reason ?? null,
        open_count: open.length,
        total_count: list.length,
        reasons: [...new Set(shown.map((x) => x.reason))],
        notes: shown.map((x) => x.note).filter((n): n is string => !!n).slice(0, 5),
        last_at: shown[0]?.created_at ?? first.created_at,
      });
    }
    return out.sort((a, b) => b.open_count - a.open_count || b.last_at.localeCompare(a.last_at)).slice(0, 200);
  },

  async adminResolveReports(kind, targetId, action) {
    const { s } = await requireRole('admin');
    resolveReports(s, kind, targetId, action);
    await save(s);
  },

  async listUniversities() {
    const s = await load();
    return demoUniversities(s).filter((u) => u.is_active).map(({ is_active: _a, ...u }) => u);
  },

  async adminUniversities() {
    const { s } = await requireRole('admin');
    return demoUniversities(s)
      .map((u): AdminUniversity => ({
        ...u,
        students: s.users.filter((x) => x.role === 'student' && x.university_id === u.id).length,
        campuses: s.campuses.filter((c) => c.university_id === u.id).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  },

  async adminSaveUniversity(input) {
    const { s } = await requireRole('admin');
    const list = (s.universities = demoUniversities(s));
    const problem = universityProblem(input, list);
    if (problem) throw new AppError('INPUT', problem);
    const row = {
      name: input.name.trim().replace(/\s+/g, ' '),
      short_name: input.short_name.trim().replace(/\s+/g, ' '),
      domains: normalizeDomains(input.domains),
      is_active: input.is_active,
    };
    let id = input.id;
    if (id) {
      const x = list.find((u) => u.id === id);
      if (!x) throw new AppError('NOT_FOUND', 'Üniversite bulunamadı.');
      Object.assign(x, row);
    } else {
      id = Math.max(0, ...list.map((u) => u.id)) + 1;
      list.push({ id, ...row });
    }
    await save(s);
    return id;
  },

  async adminCampuses() {
    const { s } = await requireRole('admin');
    return [...s.campuses].sort((a, b) => a.university_id - b.university_id || a.name.localeCompare(b.name, 'tr'));
  },

  async adminSaveCampus(c) {
    const { s } = await requireRole('admin');
    const name = c.name.trim();
    if (name.length < 2) throw new AppError('CAMPUS', 'Kampüs adı en az 2 karakter olmalı.');
    if (!inIstanbul(c.lat, c.lng)) throw new AppError('CAMPUS', 'Konum İstanbul sınırları içinde olmalı.');
    if (s.campuses.some((x) => x.university_id === c.university_id && x.name === name && x.id !== c.id)) {
      throw new AppError('CAMPUS', 'Bu üniversitede aynı adla bir kampüs var.');
    }
    const row = { ...c, name, district: c.district?.trim() || null };
    if (c.id) {
      const x = s.campuses.find((y) => y.id === c.id);
      if (!x) throw new AppError('NOT_FOUND', 'Kampüs bulunamadı.');
      Object.assign(x, row);
    } else {
      s.campuses.push({ ...row, id: Math.max(0, ...s.campuses.map((y) => y.id)) + 1 });
    }
    await save(s);
  },
};

// ---------------------------------------------------------------------
// Sadece demo modunda kullanılan yardımcılar (sunumda akışı göstermek için)
// ---------------------------------------------------------------------

export const demoTools = {
  async inbox(email?: string) {
    const s = await load();
    const mail = email?.trim().toLowerCase();
    return mail ? s.outbox.filter((m) => m.to === mail) : s.outbox;
  },

  onInboxChange(cb: () => void) {
    mailListeners.add(cb);
    return () => mailListeners.delete(cb);
  },

  /** Doğrulama mailindeki linke tıklamayı taklit eder. */
  async openSignupLink(mailId: string) {
    const s = await load();
    const m = s.outbox.find((x) => x.id === mailId);
    if (!m) return;
    const u = s.users.find((x) => x.email === m.to);
    if (u) {
      u.email_confirmed = true;
      if (u.role !== 'venue_owner') u.verified_at = iso();
      s.sessionUserId = u.id; // Supabase'de de link oturumu açar
    }
    m.opened = true;
    await save(s);
    emitMail();
    emit(s, 'SIGNED_IN');
  },

  /** Şifre belirleme linkine tıklamayı taklit eder: oturum açılır, şifre ekranına gidilir. */
  async openResetLink(mailId: string) {
    const s = await load();
    const m = s.outbox.find((x) => x.id === mailId);
    const u = m && s.users.find((x) => x.email === m.to);
    if (!m || !u) return;
    u.email_confirmed = true;
    s.sessionUserId = u.id;
    m.opened = true;
    await save(s);
    emitMail();
    emit(s, 'PASSWORD_RECOVERY');
  },

  /**
   * Sunumda hatırlatmayı göstermek için: doğrulamanın bitmesine 10 gün kalmış gibi yapar ve
   * her sabah çalışan zamanlayıcıyı (dogrulama-hatirlatma) bir kez çalıştırır.
   */
  async nearExpiry() {
    const { s, u } = await currentUser();
    if (u.role !== 'student') throw new AppError('FORBIDDEN', 'Hatırlatma sadece öğrenci hesaplarına gider.');
    u.verified_at = iso(Date.now() - YEAR + 10 * DAY);
    u.verify_reminder_sent_at = null;
    runReminderJob(s);
    await save(s);
    emitMail();
  },

  /** Sunumda yıllık yeniden doğrulamayı göstermek için doğrulamayı 1 yıl geriye atar. */
  async expireVerification() {
    const { s, u } = await currentUser();
    u.verified_at = iso(Date.now() - YEAR - DAY);
    await save(s);
  },

  async reset() {
    const s = freshStore();
    await save(s);
    emit(s, 'SIGNED_OUT');
    emitMail();
  },
};
