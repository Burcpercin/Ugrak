import '../polyfills';
import { AppState, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminCampus,
  AdminUser,
  ModerationLogItem,
  ModerationNotice,
  AdminReport,
  VenuePhoto,
  AdminReview,
  AdminVenue,
  Api,
  AppNotification,
  BadgeStats,
  UsageRow,
  WeeklyVenue,
  Application,
  InviteResult,
  OwnerVenue,
  Profile,
  Redemption,
  RedeemResult,
  ReviewItem,
  Scores,
  SessionInfo,
  VenueListItem,
  VenueRedemption,
  VenueStats,
} from '../types';
import { normalizeCode, validateCampaign, validateVenue } from '../rules';
import { STATIC_CAMPUSES, checkStudentEmail } from '../universities';
import { normalizeAvatar } from '../avatar';
import { hoursProblem, normalizeHours } from '../hours';
import { cleanTags } from '../tags';
import { preparePhoto, randomId } from '../photos';
import { AppError } from './errors';

// =====================================================================
// SUPABASE MODU
// .env dosyasında EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_KEY
// tanımlıysa bu katman çalışır. Kurallar (edu kontrolü, yıllık doğrulama,
// tek yorum, kod süresi) veritabanında da uygulanır: supabase/schema.sql
// =====================================================================

function mapAuthError(e: { message?: string } | null): never {
  const msg = e?.message ?? '';
  if (/database error saving new user/i.test(msg) || /UGRAK_DOMAIN/.test(msg)) {
    throw new AppError('DOMAIN', 'Bu adres desteklenen bir İstanbul üniversitesine ait değil.');
  }
  if (/email not confirmed/i.test(msg)) {
    throw new AppError('NOT_CONFIRMED', 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki linke tıkla.');
  }
  if (/invalid login credentials/i.test(msg)) throw new AppError('CREDENTIALS', 'E-posta ya da şifre hatalı.');
  if (/already registered/i.test(msg)) throw new AppError('EXISTS', 'Bu e-posta ile zaten bir hesap var.');
  if (/rate limit|security purposes/i.test(msg)) {
    throw new AppError('RATE', 'Çok sık deneme yapıldı. Biraz bekleyip tekrar dene.');
  }
  if (/token has expired|invalid/i.test(msg)) throw new AppError('OTP', 'Kod hatalı ya da süresi dolmuş.');
  throw new AppError('UNKNOWN', msg || 'Sunucuya ulaşılamadı.');
}

function mapDbError(e: { message?: string } | null): never {
  const msg = e?.message ?? '';
  const m = msg.match(/UGRAK_[A-Z_]+:\s*(.*)$/);
  if (m) throw new AppError('DB', m[1]);
  if (/row-level security/i.test(msg)) {
    throw new AppError('VERIFY', 'Bu işlem için yetkin yok ya da öğrenci doğrulaman güncel değil.');
  }
  if (/permission denied/i.test(msg)) throw new AppError('FORBIDDEN', 'Bu işlem için yetkin yok.');
  if (/venue_applications_len/.test(msg)) {
    throw new AppError('DB', 'Başvuru bilgileri çok kısa ya da çok uzun. Alanları kontrol et.');
  }
  if (/venues_fields/.test(msg)) {
    throw new AppError('DB', 'Mekan bilgileri geçersiz: ad 2-80, semt 2-40 karakter ve konum İstanbul içinde olmalı.');
  }
  if (/venues_hours_valid/.test(msg)) throw new AppError('DB', 'Saatler geçersiz. Her gün için SS:DD biçiminde açılış ve kapanış gir.');
  if (/reviews_tags_valid/.test(msg)) throw new AppError('DB', 'En fazla 5 etiket seçebilirsin.');
  if (/campaigns_fields/.test(msg)) throw new AppError('DB', 'Kampanya başlığı ya da indirim metni geçersiz.');
  if (/failed to fetch|network/i.test(msg)) throw new AppError('NETWORK', 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  throw new AppError('DB', msg || 'Veritabanı hatası.');
}

/** Bir linkin hem ?sorgu hem #parça parametrelerini tek nesnede toplar. */
function parseLinkParams(link: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts: string[] = [];
  const q = link.indexOf('?');
  const h = link.indexOf('#');
  if (q >= 0) parts.push(link.slice(q + 1, h > q ? h : undefined));
  if (h >= 0) parts.push(link.slice(h + 1));
  for (const part of parts) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const [k, v = ''] = pair.split('=');
      try {
        out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

// Okunacak sütunlar açıkça yazılır: veritabanı owner_id gibi gizli sütunları
// zaten vermez, select('*') bu yüzden hata döner.
const VENUE_COLS = 'id,name,category,description,district,address,lat,lng,price_level,university_id,hours';
const PHOTO_BUCKET = 'venue-photos';

// Saat verisi her okumada temizlenir (bozuk gün = kapalı)
const withHours = <T extends { hours?: unknown }>(v: T) => ({ ...v, hours: normalizeHours(v.hours) });
const CAMPAIGN_COLS = 'id,venue_id,title,description,discount_text,starts_at,ends_at,is_active';
const REVIEW_COLS =
  'id,venue_id,is_mine,price,study,portion,vibe,comment,created_at,updated_at,display_name,avatar,university_short,reported_by_me,tags,helpful_count,voted_by_me,owner_reply,owner_reply_at,team_note,team_note_at';

const num = (v: unknown) => (v == null ? null : Number(v));

function normStats(row: any, venueId: string): VenueStats {
  return {
    venue_id: venueId,
    review_count: row?.review_count ?? 0,
    avg_price: num(row?.avg_price),
    avg_study: num(row?.avg_study),
    avg_portion: num(row?.avg_portion),
    avg_vibe: num(row?.avg_vibe),
    avg_overall: num(row?.avg_overall),
    tag_counts: row?.tag_counts && typeof row.tag_counts === 'object' ? row.tag_counts : {},
  };
}

/** Mail linkinin hata parametrelerini Türkçe mesaja çevirir. */
function linkErrorText(p: Record<string, string>): string | null {
  if (!p.error && !p.error_description && !p.error_code) return null;
  const all = `${p.error_code ?? ''} ${p.error_description ?? ''}`;
  if (/expired|otp_expired/i.test(all)) {
    return 'Linkin süresi dolmuş ya da daha önce kullanılmış. Yeni bir link iste (şifre için: Giriş → Şifremi unuttum).';
  }
  return 'Link geçersiz. Yeni bir link isteyebilir ya da giriş yapmayı deneyebilirsin.';
}

export function createSupabaseApi(url: string, key: string): Api {
  // Web: sayfa açılır açılmaz adresi oku. Supabase birazdan adresi temizler ve
  // "şifre belirleme" olayını uygulama dinlemeye başlamadan yayınlayabilir.
  const startHref = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : '';
  const startParams = startHref ? parseLinkParams(startHref) : {};
  let startup: { recovery: boolean; error: string | null } | null = {
    recovery: startParams.type === 'recovery' && !!(startParams.access_token || startParams.code),
    error: linkErrorText(startParams),
  };

  const sb: SupabaseClient = createClient(url, key, {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      // Web'de doğrulama linkinden dönünce oturumu adres çubuğundan kendisi açar.
      // Telefonda link uygulamayı ugrak:// ile açar; oturumu handleAuthRedirect kurar.
      detectSessionInUrl: Platform.OS === 'web',
    },
  });

  // Telefonda: uygulama öne gelince oturum yenilemeyi başlat, arka plandayken durdur
  // (Supabase'in React Native için önerdiği ayar).
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') sb.auth.startAutoRefresh();
      else sb.auth.stopAutoRefresh();
    });
  }

  async function requireUser() {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) throw new AppError('AUTH', 'Oturum bulunamadı, tekrar giriş yap.');
    return user;
  }

  // Okul mailindeki linkin döneceği adres. Web: sitenin kendisi. Telefon: uygulamanın
  // kendi adresi (ugrak://, Expo Go'da exp://…). Bu adresler Supabase panelinde
  // Authentication → URL Configuration → Redirect URLs listesine eklenmeli.
  // Mail linkinin döneceği adres:
  //  - Web: sitenin kendisi.
  //  - Kurulu uygulama (APK / iOS): ugrak:// → link telefonda uygulamayı açar.
  //  - Expo Go (geliştirme): adres verilmez, Supabase "Site URL"e (web sayfasına)
  //    döner. Expo Go'nun exp://… adresi sadece geliştirme bilgisayarına bağlı
  //    emülatörde anlamlı; maili başka yerde açan kişi boş sayfa görürdü.
  const redirectUrl = () =>
    Platform.OS === 'web'
      ? typeof window !== 'undefined'
        ? `${window.location.origin}/`
        : undefined
      : Constants.executionEnvironment === ExecutionEnvironment.StoreClient
        ? undefined
        : Linking.createURL('/');

  /** Sunucu fonksiyonunu (Edge Function) çağır; hata mesajını Türkçe olarak çıkar. */
  async function callFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let msg = '';
      try {
        const ctx = (error as any).context;
        if (ctx && typeof ctx.json === 'function') msg = (await ctx.json())?.error ?? '';
      } catch {
        // gövde okunamadı
      }
      if (!msg && /not found|404/i.test(error.message)) {
        msg = `Sunucu fonksiyonu "${name}" kurulmamış. README → Supabase kurulumu → Edge Functions.`;
      }
      throw new AppError('FN', msg || 'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.');
    }
    return data as T;
  }

  // Fotoğraf yolu → herkese açık bağlantı
  const toPhoto = (x: any): VenuePhoto => ({
    id: x.id,
    position: x.position,
    url: sb.storage.from(PHOTO_BUCKET).getPublicUrl(x.path).data.publicUrl,
  });

  const toSession = (s: any): SessionInfo => (s?.user ? { userId: s.user.id, email: s.user.email ?? '' } : null);

  return {
    mode: 'supabase',

    async getSession() {
      const { data } = await sb.auth.getSession();
      return toSession(data.session);
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((ev, session) => cb(toSession(session), ev));
      return () => data.subscription.unsubscribe();
    },

    async signUp({ email, password, displayName, kvkkAccepted }) {
      const check = checkStudentEmail(email);
      if (!check.ok) throw new AppError('DOMAIN', check.reason);
      if (!kvkkAccepted) throw new AppError('KVKK', 'Devam etmek için aydınlatma metnini onaylamalısın.');
      if (password.length < 8) throw new AppError('PASSWORD', 'Şifre en az 8 karakter olmalı.');
      const redirect = redirectUrl();
      const { data, error } = await sb.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { display_name: displayName.trim(), kvkk_accepted: 'true' },
          emailRedirectTo: redirect,
        },
      });
      if (error) {
        // Adres alan adı kontrolünü zaten geçti; veritabanı yine de reddettiyse
        // sebep, bu e-postanın askıda/yasaklı listesinde olmasıdır (faz5f).
        if (/UGRAK_BANNED|database error saving new user/i.test(error.message ?? '')) {
          throw new AppError('BANNED', 'Bu e-posta adresiyle şu an hesap açılamaz. Bir hata olduğunu düşünüyorsan Uğrak ekibine yaz.');
        }
        mapAuthError(error);
      }
      return { needsVerification: !data.session };
    },

    async handleAuthRedirect(link) {
      // Doğrulama linki uygulamayı açtığında gelen adresten oturumu kur.
      // Supabase jetonları adresin # kısmında (ya da ?code= olarak) gönderir.
      const params = parseLinkParams(link);
      const linkError = linkErrorText(params);
      if (linkError) throw new AppError('LINK', linkError);
      if (params.access_token && params.refresh_token) {
        const { error } = await sb.auth.setSession({
          access_token: params.access_token,
          refresh_token: params.refresh_token,
        });
        if (error) mapAuthError(error);
        return params.type === 'recovery' ? 'recovery' : 'session';
      }
      if (params.code) {
        const { error } = await sb.auth.exchangeCodeForSession(params.code);
        if (error) mapAuthError(error);
        return params.type === 'recovery' ? 'recovery' : 'session';
      }
      return false;
    },

    takeStartupLink() {
      const s = startup ?? { recovery: false, error: null };
      startup = null; // sadece bir kez
      return s;
    },

    async requestPasswordReset(email) {
      const mail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new AppError('EMAIL', 'Geçerli bir e-posta adresi gir.');
      // Supabase, adresin kayıtlı olup olmadığını söylemez (hesap avcılığına karşı).
      const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: redirectUrl() });
      if (error) mapAuthError(error);
    },

    async updatePassword(password) {
      if (password.length < 8) throw new AppError('PASSWORD', 'Şifre en az 8 karakter olmalı.');
      const { error } = await sb.auth.updateUser({ password });
      if (error) {
        if (/different from the old/i.test(error.message)) throw new AppError('PASSWORD', 'Yeni şifre eskisiyle aynı olamaz.');
        if (/weak|pwned|leaked/i.test(error.message)) throw new AppError('PASSWORD', 'Bu şifre çok zayıf ya da sızdırılmış listelerde var. Başka bir şifre seç.');
        if (/session/i.test(error.message)) throw new AppError('AUTH', 'Linkin süresi dolmuş. Şifre belirleme linkini yeniden iste.');
        mapAuthError(error);
      }
    },

    async deleteAccount(password) {
      await callFn('hesap-sil', { confirm: 'SİL', password });
      // Hesap sunucuda silindi; cihazdaki oturumu da temizle.
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) mapAuthError(error);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async resendVerification(email) {
      const { error } = await sb.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
      if (error) mapAuthError(error);
    },

    async getProfile() {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return null;
      const { data, error } = await sb.from('profiles').select('*').eq('id', s.session.user.id).maybeSingle();
      if (error) mapDbError(error);
      return (data as Profile) ?? null;
    },

    async updateProfile(patch) {
      const user = await requireUser();
      const row = patch.avatar !== undefined ? { ...patch, avatar: normalizeAvatar(patch.avatar) } : patch;
      const { data, error } = await sb.from('profiles').update(row).eq('id', user.id).select('*').single();
      if (error) mapDbError(error);
      return data as Profile;
    },

    async requestReverify(email) {
      const user = await requireUser();
      if (email.trim().toLowerCase() !== user.email) {
        throw new AppError('EMAIL', 'Kod sadece hesabındaki edu adresine gönderilebilir.');
      }
      // Mailde hem kod hem de tek dokunuşla yenileme linki olur.
      const { error } = await sb.auth.signInWithOtp({
        email: user.email!,
        options: { shouldCreateUser: false, emailRedirectTo: redirectUrl() },
      });
      if (error) mapAuthError(error);
    },

    async confirmReverify(email, code) {
      const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
      if (error) mapAuthError(error);
      const { error: rpcError } = await sb.rpc('refresh_verification');
      if (rpcError) mapDbError(rpcError);
    },

    async tryRefreshVerification() {
      const { error } = await sb.rpc('refresh_verification');
      return !error;
    },

    async listCampuses() {
      const { data, error } = await sb
        .from('campuses')
        .select('id,university_id,name,district,lat,lng')
        .eq('is_active', true)
        .order('university_id');
      if (error || !data?.length) return STATIC_CAMPUSES;
      return data as any;
    },

    async listVenues() {
      const nowIso = new Date().toISOString();
      const [v, st, c, ph] = await Promise.all([
        sb.from('venues').select(VENUE_COLS).eq('is_active', true),
        sb.from('venue_stats').select('*'),
        sb.from('campaigns').select(CAMPAIGN_COLS).eq('is_active', true).lte('starts_at', nowIso).gt('ends_at', nowIso),
        sb.from('venue_photos').select('id,venue_id,path,position').order('position'),
      ]);
      if (v.error) mapDbError(v.error);
      if (st.error) mapDbError(st.error);
      if (c.error) mapDbError(c.error);
      // Fotoğraf tablosu henüz kurulmadıysa liste yine çalışsın
      const photos = ph.error ? [] : (ph.data ?? []);
      return (v.data ?? []).map(
        (venue: any): VenueListItem => ({
          ...withHours(venue),
          photos: photos.filter((x: any) => x.venue_id === venue.id).map(toPhoto),
          stats: normStats(st.data?.find((x: any) => x.venue_id === venue.id), venue.id),
          campaigns: (c.data ?? []).filter((x: any) => x.venue_id === venue.id),
        }),
      );
    },

    async getVenue(id) {
      const nowIso = new Date().toISOString();
      const [v, st, c, r, ph] = await Promise.all([
        sb.from('venues').select(VENUE_COLS).eq('id', id).maybeSingle(),
        sb.from('venue_stats').select('*').eq('venue_id', id).maybeSingle(),
        sb.from('campaigns').select(CAMPAIGN_COLS).eq('venue_id', id).eq('is_active', true).lte('starts_at', nowIso).gt('ends_at', nowIso),
        // En faydalı yorumlar üstte, eşitse en yeni
        sb.from('review_feed').select(REVIEW_COLS).eq('venue_id', id).order('helpful_count', { ascending: false }).order('updated_at', { ascending: false }),
        sb.from('venue_photos').select('id,venue_id,path,position').eq('venue_id', id).order('position'),
      ]);
      if (v.error) mapDbError(v.error);
      if (!v.data) return null;
      return {
        venue: { ...withHours(v.data as any), photos: ph.error ? [] : (ph.data ?? []).map(toPhoto) } as any,
        stats: normStats(st.data, id),
        campaigns: (c.data ?? []) as any,
        reviews: (r.data ?? []) as ReviewItem[],
      };
    },

    async saveReview(venueId, scores: Scores, comment, tags = []) {
      const user = await requireUser();
      const text = comment.trim().slice(0, 500) || null;
      const clean = cleanTags(tags);
      // Önce kendi yorumunu güncellemeyi dene; yoksa yeni ekle. (upsert kullanılmıyor:
      // veritabanı user_id ve venue_id'nin sonradan değiştirilmesine izin vermiyor.)
      const upd = await sb
        .from('reviews')
        .update({ ...scores, comment: text, tags: clean })
        .eq('user_id', user.id)
        .eq('venue_id', venueId)
        .select('id');
      if (upd.error) mapDbError(upd.error);
      if ((upd.data ?? []).length > 0) return;
      const { error } = await sb.from('reviews').insert({ user_id: user.id, venue_id: venueId, ...scores, comment: text, tags: clean });
      if (error) mapDbError(error);
    },

    async replyToReview(reviewId, text) {
      const { error } = await sb.rpc('reply_to_review', { p_review: reviewId, p_text: text?.trim() || null });
      if (error) mapDbError(error);
    },

    async teamNoteReview(reviewId, text) {
      const { error } = await sb.rpc('team_note_review', { p_review: reviewId, p_text: text?.trim() || null });
      if (error) mapDbError(error);
    },

    // ---- Bildirimler: tabloyu sadece sunucu yazar; RLS kişiye kendi bildirimlerini gösterir ----
    async listNotifications() {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return [];
      const { data, error } = await sb
        .from('notifications')
        .select('id,kind,venue_id,campaign_id,title,body,created_at,read_at')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) mapDbError(error);
      return (data ?? []) as AppNotification[];
    },

    async unreadNotificationCount() {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return 0;
      const { count, error } = await sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null);
      if (error) return 0; // zil sayısı için hata göstermeye değmez
      return count ?? 0;
    },

    async markNotificationsRead(ids) {
      const { error } = await sb.rpc('mark_notifications_read', { p_ids: ids });
      if (error) mapDbError(error);
    },

    async setNotifyCampaigns(on) {
      const { data, error } = await sb.rpc('set_notify_campaigns', { p_on: on });
      if (error) mapDbError(error);
      return data === true;
    },

    async weeklyVenues() {
      const { data, error } = await sb.from('weekly_venues').select('venue_id,reviews_7d,codes_7d,score');
      if (error) return []; // şerit gösterilmez; asıl liste etkilenmez
      return (data ?? []) as WeeklyVenue[];
    },

    async trackScreen(screen, platform) {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return; // misafir sayılmaz
      await sb.rpc('track_screen', { p_screen: screen, p_platform: platform }); // hata yutulur
    },

    async adminUsage(days) {
      const { data, error } = await sb.rpc('admin_usage', { p_days: days });
      if (error) mapDbError(error);
      return (data ?? []) as UsageRow[];
    },

    async adminUsers(query, reviewId) {
      const { data, error } = await sb.rpc('admin_users', { p_query: query, p_review: reviewId ?? null });
      if (error) mapDbError(error);
      return (data ?? []) as AdminUser[];
    },

    async adminModerate(userId, action, reason, days) {
      const { data, error } = await sb.rpc('admin_moderate', {
        p_user: userId,
        p_action: action,
        p_reason: reason,
        p_days: days ?? null,
      });
      if (error) mapDbError(error);
      return (data as string | null) ?? null;
    },

    async adminModerationLog(userId) {
      const { data, error } = await sb.rpc('admin_moderation_log', { p_user: userId });
      if (error) mapDbError(error);
      return (data ?? []) as ModerationLogItem[];
    },

    async myModerationNotices() {
      const { data, error } = await sb.rpc('my_moderation_notices');
      if (error) mapDbError(error);
      return (data ?? []) as ModerationNotice[];
    },

    async ackModerationNotices() {
      const { error } = await sb.rpc('ack_moderation_notices');
      if (error) mapDbError(error);
    },

    async adminBlockedTerms() {
      const { data, error } = await sb.rpc('admin_blocked_terms');
      if (error) mapDbError(error);
      return ((data ?? []) as any[]).map((r) => ({ term: r.term, mode: r.mode }));
    },

    async adminSetBlockedTerm(term, mode, on) {
      const { data, error } = await sb.rpc('admin_set_blocked_term', { p_term: term, p_mode: mode, p_on: on });
      if (error) mapDbError(error);
      return String(data ?? term);
    },

    async myBadgeStats() {
      const { data, error } = await sb.rpc('my_badge_stats');
      if (error) mapDbError(error);
      const r = (Array.isArray(data) ? data[0] : data) as BadgeStats | undefined;
      return r ?? { reviews: 0, venues: 0, codes_used: 0, helpful_received: 0, tagged_reviews: 0 };
    },

    async voteReview(reviewId, on) {
      const { data, error } = await sb.rpc('vote_review', { p_review: reviewId, p_on: on });
      if (error) mapDbError(error);
      return Number(data ?? 0);
    },

    async deleteReview(venueId) {
      const user = await requireUser();
      const { error } = await sb.from('reviews').delete().eq('user_id', user.id).eq('venue_id', venueId);
      if (error) mapDbError(error);
    },

    async myReviews() {
      await requireUser();
      // my_reviews görünümü sadece giriş yapan kişinin yorumlarını döndürür.
      const { data, error } = await sb.from('my_reviews').select('*').order('updated_at', { ascending: false });
      if (error) mapDbError(error);
      return (data ?? []).map((r: any) => ({
        id: r.id,
        venue_id: r.venue_id,
        is_mine: true,
        price: r.price,
        study: r.study,
        portion: r.portion,
        vibe: r.vibe,
        comment: r.comment,
        created_at: r.created_at,
        updated_at: r.updated_at,
        display_name: '',
        avatar: null,
        university_short: null,
        venue_name: r.venue_name ?? '—',
        is_hidden: !!r.is_hidden,
      }));
    },

    async listFavorites() {
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return [];
      const { data, error } = await sb.from('favorites').select('venue_id');
      if (error) mapDbError(error);
      return (data ?? []).map((f: any) => f.venue_id);
    },

    async toggleFavorite(venueId) {
      const user = await requireUser();
      const { data } = await sb.from('favorites').select('venue_id').eq('venue_id', venueId).maybeSingle();
      if (data) {
        const { error } = await sb.from('favorites').delete().eq('user_id', user.id).eq('venue_id', venueId);
        if (error) mapDbError(error);
        return false;
      }
      const { error } = await sb.from('favorites').insert({ user_id: user.id, venue_id: venueId });
      if (error) mapDbError(error);
      return true;
    },

    async submitApplication(input) {
      const clean = {
        venue_name: input.venue_name.trim(),
        contact_name: input.contact_name.trim(),
        phone: input.phone.replace(/[^\d+]/g, ''),
        email: input.email.trim().toLowerCase(),
        district: input.district?.trim() || null,
        note: input.note?.trim() || null,
      };
      const { error } = await sb.from('venue_applications').insert(clean);
      if (error) mapDbError(error);
    },

    // ---------------- Mekan sahibi ----------------

    async myVenues() {
      const { data, error } = await sb.rpc('my_venues');
      if (error) mapDbError(error);
      return ((data ?? []) as any[]).map((v) => ({ ...withHours(v), university_id: null })) as OwnerVenue[];
    },

    async ownerDashboard(venueId) {
      const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      const [mine, st, fav, c, r, rv] = await Promise.all([
        sb.rpc('my_venues'),
        sb.from('venue_stats').select('*').eq('venue_id', venueId).maybeSingle(),
        sb.rpc('venue_favorite_count', { p_venue: venueId }),
        sb.from('campaigns').select(CAMPAIGN_COLS).eq('venue_id', venueId).order('created_at', { ascending: false }).limit(50),
        sb
          .from('venue_redemptions')
          .select('id,campaign_id,campaign_title,created_at,expires_at,used_at')
          .eq('venue_id', venueId)
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(500),
        sb.from('review_feed').select(REVIEW_COLS).eq('venue_id', venueId).order('updated_at', { ascending: false }).limit(30),
      ]);
      for (const x of [mine, c, r, rv]) if (x.error) mapDbError(x.error);
      if (fav.error) mapDbError(fav.error);
      const venue = ((mine.data ?? []) as any[]).find((v) => v.id === venueId);
      if (!venue) throw new AppError('FORBIDDEN', 'Bu mekan senin hesabına bağlı değil.');
      return {
        venue: { ...withHours(venue), university_id: null },
        stats: normStats(st.data, venueId),
        favorites: Number(fav.data ?? 0),
        campaigns: (c.data ?? []) as any,
        redemptions: (r.data ?? []) as VenueRedemption[],
        reviews: (rv.data ?? []) as ReviewItem[],
      };
    },

    async createCampaign(venueId, input) {
      const problem = validateCampaign(input);
      if (problem) throw new AppError('CAMPAIGN', problem);
      const { error } = await sb.from('campaigns').insert({
        venue_id: venueId,
        title: input.title.trim(),
        discount_text: input.discount_text.trim(),
        description: input.description?.trim() || null,
        starts_at: input.starts_at,
        ends_at: input.ends_at,
      });
      if (error) mapDbError(error);
    },

    async updateCampaign(id, patch) {
      const { data, error } = await sb.from('campaigns').update(patch).eq('id', id).select('id');
      if (error) mapDbError(error);
      if (!data?.length) throw new AppError('FORBIDDEN', 'Kampanya bulunamadı ya da senin mekanına ait değil.');
    },

    async redeemCode(code) {
      const clean = normalizeCode(code);
      if (!clean) return { ok: false, reason: 'FORMAT', campaign_title: null, used_at: null };
      const { data, error } = await sb.rpc('redeem_code', { p_code: clean });
      if (error) mapDbError(error);
      const row = (Array.isArray(data) ? data[0] : data) as RedeemResult | undefined;
      if (!row) throw new AppError('DB', 'Kod doğrulanamadı.');
      return row;
    },

    // ---------------- Admin ----------------

    async adminApplications() {
      const { data, error } = await sb
        .from('venue_applications')
        .select('id,venue_name,contact_name,phone,email,district,note,status,created_at,admin_note,venue_id,decided_at')
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) mapDbError(error);
      return (data ?? []) as Application[];
    },

    async adminUpdateApplication(id, patch) {
      const body: Record<string, unknown> = {};
      if (patch.status) body.status = patch.status;
      if (patch.admin_note !== undefined) body.admin_note = patch.admin_note?.trim().slice(0, 500) || null;
      const { data, error } = await sb.from('venue_applications').update(body).eq('id', id).select('id');
      if (error) mapDbError(error);
      if (!data?.length) throw new AppError('FORBIDDEN', 'Başvuru bulunamadı ya da yetkin yok.');
    },

    async adminApprove(applicationId, venue, owner) {
      const problem = validateVenue(venue);
      if (problem) throw new AppError('VENUE', problem);
      // Şifre linki Supabase'deki "Site URL" adresine döner (admin'in kendi
      // cihazına değil): sahibin linki hangi cihazda açacağı bilinmez.
      return callFn<InviteResult>('admin-mekan', {
        action: 'approve',
        applicationId,
        venue,
        ownerEmail: owner.email,
        ownerName: owner.name,
      });
    },

    async adminVenues() {
      const { data, error } = await sb.rpc('admin_venues');
      if (error) mapDbError(error);
      return ((data ?? []) as any[]).map((v) => ({ ...withHours(v), university_id: null })) as AdminVenue[];
    },

    async venuePhotos(venueId) {
      const { data, error } = await sb.from('venue_photos').select('id,venue_id,path,position').eq('venue_id', venueId).order('position');
      if (error) mapDbError(error);
      return (data ?? []).map(toPhoto);
    },

    async addVenuePhoto(venueId, picked) {
      const prepared = await preparePhoto(picked);
      const path = `${venueId}/${randomId()}.jpg`;
      const up = await sb.storage.from(PHOTO_BUCKET).upload(path, prepared.bytes, { contentType: prepared.mime, upsert: false });
      if (up.error) {
        if (/row-level security|unauthorized|403/i.test(up.error.message)) throw new AppError('FORBIDDEN', 'Bu mekana fotoğraf ekleme yetkin yok.');
        if (/bucket not found/i.test(up.error.message)) throw new AppError('PHOTO', 'Fotoğraf klasörü kurulmamış (faz4d SQL dosyasını çalıştır).');
        throw new AppError('PHOTO', 'Fotoğraf yüklenemedi: ' + up.error.message);
      }
      const { error } = await sb.rpc('add_venue_photo', { p_venue: venueId, p_path: path });
      if (error) {
        // Listeye eklenemediyse (ör. 6 sınırı) yüklenen dosya kalmasın
        await sb.storage.from(PHOTO_BUCKET).remove([path]);
        mapDbError(error);
      }
    },

    async deleteVenuePhoto(photoId) {
      const { data, error } = await sb.rpc('delete_venue_photo', { p_photo: photoId });
      if (error) mapDbError(error);
      if (typeof data === 'string') await sb.storage.from(PHOTO_BUCKET).remove([data]);
    },

    async setVenueCover(photoId) {
      const { error } = await sb.rpc('set_venue_cover', { p_photo: photoId });
      if (error) mapDbError(error);
    },

    async setVenueHours(venueId, hours) {
      const problem = hoursProblem(hours);
      if (problem) throw new AppError('HOURS', problem);
      const { error } = await sb.rpc('set_venue_hours', { p_venue: venueId, p_hours: hours });
      if (error) mapDbError(error);
    },

    async adminUpdateVenue(id, patch) {
      const { data, error } = await sb.from('venues').update(patch).eq('id', id).select('id');
      if (error) mapDbError(error);
      if (!data?.length) throw new AppError('FORBIDDEN', 'Mekan bulunamadı ya da yetkin yok.');
    },

    async adminAssignOwner(venueId, owner) {
      return callFn<InviteResult>('admin-mekan', {
        action: 'assignOwner',
        venueId,
        ownerEmail: owner.email,
        ownerName: owner.name,
      });
    },

    async adminResendInvite(venueId) {
      await callFn('admin-mekan', { action: 'resendInvite', venueId });
    },

    async adminDetachOwner(venueId) {
      const { error } = await sb.rpc('admin_detach_owner', { p_venue: venueId });
      if (error) mapDbError(error);
    },

    async reportReview(reviewId, reason, note) {
      const { error } = await sb.rpc('report_review', { p_review: reviewId, p_reason: reason, p_note: note.trim() || null });
      if (error) mapDbError(error);
    },

    async reportVenue(venueId, reason, note) {
      const { error } = await sb.rpc('report_venue', { p_venue: venueId, p_reason: reason, p_note: note.trim() || null });
      if (error) mapDbError(error);
    },

    async adminReviews(onlyHidden) {
      const { data, error } = await sb.rpc('admin_reviews', { p_only_hidden: onlyHidden, p_limit: 200 });
      if (error) mapDbError(error);
      return (data ?? []) as AdminReview[];
    },

    async adminSetReviewHidden(id, hidden) {
      const { error } = await sb.rpc('admin_set_review_hidden', { p_review: id, p_hidden: hidden });
      if (error) mapDbError(error);
    },

    async adminReports(openOnly) {
      const { data, error } = await sb.rpc('admin_reports', { p_open_only: openOnly });
      if (error) mapDbError(error);
      return (data ?? []) as AdminReport[];
    },

    async adminResolveReports(kind, targetId, action) {
      const { error } = await sb.rpc('admin_resolve_reports', { p_kind: kind, p_target: targetId, p_action: action });
      if (error) mapDbError(error);
    },

    async adminCampuses() {
      const { data, error } = await sb
        .from('campuses')
        .select('id,university_id,name,district,lat,lng,is_active')
        .order('university_id')
        .order('name');
      if (error) mapDbError(error);
      return (data ?? []) as AdminCampus[];
    },

    async adminSaveCampus(c) {
      const row = {
        university_id: c.university_id,
        name: c.name.trim(),
        district: c.district?.trim() || null,
        lat: c.lat,
        lng: c.lng,
        is_active: c.is_active,
      };
      if (row.name.length < 2) throw new AppError('CAMPUS', 'Kampüs adı en az 2 karakter olmalı.');
      const q = c.id ? sb.from('campuses').update(row).eq('id', c.id) : sb.from('campuses').insert(row);
      const { error } = await q;
      if (error) {
        if (/duplicate|unique/i.test(error.message)) throw new AppError('CAMPUS', 'Bu üniversitede aynı adla bir kampüs var.');
        mapDbError(error);
      }
    },

    async createRedemption(campaignId) {
      const { data, error } = await sb.rpc('create_redemption', { p_campaign: campaignId });
      if (error) mapDbError(error);
      return data as Redemption;
    },
  };
}
