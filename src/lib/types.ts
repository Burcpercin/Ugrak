import type { WeekHours } from './hours';
import type { PickedPhoto } from './photos';

export type University = {
  id: number;
  name: string;
  short_name: string;
  domains: string[];
  /** Ana kampüs (sadece yedek listede; asıl kampüsler campuses tablosunda) */
  campus_name?: string;
  lat?: number;
  lng?: number;
};

export type Campus = {
  id: number;
  university_id: number;
  name: string;
  district: string | null;
  lat: number;
  lng: number;
};

export type HairStyle =
  | 'kisa' | 'uzun' | 'bere' | 'kivircik' | 'atkuyrugu' | 'topuz' | 'yanayrik' | 'kep' | 'cokkisa'
  | 'dalgali' | 'kel';
export type EyeStyle = 'normal' | 'mutlu' | 'kirpma' | 'uykulu';
export type MouthStyle = 'gulumseme' | 'genis' | 'duz' | 'saskin' | 'dil';
export type BeardStyle = 'yok' | 'biyik' | 'sakal' | 'keci';
export type TopStyle = 'tisort' | 'kapusonlu' | 'gomlek' | 'kazak' | 'cizgili' | 'ceket';
export type GlassesStyle = 'yok' | 'kare' | 'yuvarlak' | 'gunes';

/**
 * Renk: hazır listedeki sıra numarası (eski kayıtlar) ya da serbest "#RRGGBB".
 * Listeler sadece sona eklenerek büyür; kayıtlı numaralar hep aynı rengi gösterir.
 */
export type AvatarColor = number | string;

export type AvatarConfig = {
  skin: AvatarColor;
  hairStyle: HairStyle;
  hairColor: AvatarColor;
  shirt: AvatarColor;
  glasses: boolean;
  glassesType?: GlassesStyle;
  eyes?: EyeStyle;
  mouth?: MouthStyle;
  freckles?: boolean;
  blush?: boolean;
  beard?: BeardStyle;
  top?: TopStyle;
  headphones?: boolean;
  earring?: boolean;
  scarf?: boolean;
  bg?: AvatarColor;
  /** Göz rengi (iris) */
  eyeColor?: AvatarColor;
  /** Bere / kep rengi (yoksa kıyafetin koyu tonu: eski karakterler aynı kalır) */
  hatColor?: AvatarColor;
  scarfColor?: AvatarColor;
  glassesColor?: AvatarColor;
  headphoneColor?: AvatarColor;
};

export type Profile = {
  id: string;
  email: string;
  display_name: string;
  university_id: number | null;
  avatar: AvatarConfig | null;
  role: 'student' | 'venue_owner' | 'admin';
  verified_at: string | null;
  kvkk_accepted_at: string | null;
  /** Favori mekanlardaki yeni kampanyalar için bildirim (varsayılan kapalı) */
  notify_campaigns?: boolean;
  /** Askı/yasak bitişi ('infinity' = kalıcı). Sadece admin değiştirebilir. */
  banned_until?: string | null;
  ban_reason?: string | null;
};

// ---- Yasaklama (21_bans_suspensions) ----
export type ModerationAction = 'uyari' | 'aski' | 'kalici' | 'kaldir';

/** Admin → Kullanıcılar listesindeki satır */
export type AdminUser = {
  id: string;
  display_name: string;
  email: string;
  role: 'student' | 'venue_owner' | 'admin';
  university: string | null;
  created_at: string;
  verified_at: string | null;
  /** Sadece şu an geçerliyse dolu ('infinity' = kalıcı) */
  banned_until: string | null;
  ban_reason: string | null;
  review_count: number;
  hidden_count: number;
  /** Son 30 günde şikayetle otomatik gizlenen yorum sayısı (3+ = dikkat) */
  auto_hidden_30d: number;
  /** Yorumları hakkındaki açık şikayetler */
  open_reports: number;
  warning_count: number;
  /** Mekan sahibiyse mekanlarının adları */
  venues: string[];
};

export type ModerationLogItem = {
  id: string;
  action: ModerationAction;
  reason: string;
  until: string | null;
  created_at: string;
  admin_name: string | null;
  seen_at: string | null;
  details: Record<string, unknown>;
};

/** Kullanıcının henüz görmediği uyarı / askı bildirimi */
export type ModerationNotice = {
  id: string;
  action: ModerationAction;
  reason: string;
  until: string | null;
  created_at: string;
};

/** Uygulama içi bildirim (şimdilik sadece kampanya). Sadece sunucu oluşturur. */
export type AppNotification = {
  id: string;
  kind: 'campaign';
  venue_id: string | null;
  campaign_id: string | null;
  title: string;
  body: string | null;
  created_at: string;
  read_at: string | null;
};

/** Son 7 günün hareketliliği (haftanın mekanları). Kişisel veri yok, sadece sayılar. */
export type WeeklyVenue = { venue_id: string; reviews_7d: number; codes_7d: number; score: number };

/** Kullanım istatistiği satırı: o gün o ekranı açan farklı kişi sayısı (kimlik tutulmaz). */
export type AdminUniversity = University & { is_active: boolean; students: number; campuses: number };

export type StatsVenue = { id: string; name: string; n: number };
/** admin_stats: sadece toplu sayılar */
export type AdminStats = {
  days: number;
  from: string;
  to: string;
  kpi: {
    dau: number; dau_prev: number;
    signups: number; signups_prev: number;
    reviews: number; reviews_prev: number;
    codes: number; codes_prev: number;
    used: number; used_prev: number;
    taken_used: number; taken_used_prev: number;
    live_campaigns: number; pending_applications: number; open_reports: number; students: number;
  };
  series: { day: string; active: number; signups: number }[];
  top_reviews: StatsVenue[];
  top_codes: StatsVenue[];
  top_favorites: StatsVenue[];
  universities: { id: number; name: string; n: number }[];
  platforms: { web: number; mobile: number };
};

export type UsageRow = { day: string; screen: string; platform: string; users: number };

/** Rozetlerin hesaplandığı sayılar (sadece kişinin kendisi görür). */
export type BadgeStats = {
  reviews: number;
  venues: number;
  codes_used: number;
  helpful_received: number;
  tagged_reviews: number;
};

export type Venue = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  district: string;
  address: string | null;
  lat: number;
  lng: number;
  price_level: 1 | 2 | 3;
  university_id: number | null;
  /** Çalışma saatleri (src/lib/hours.ts); null = bilgi yok */
  hours?: WeekHours | null;
  /** Fotoğraflar, kapak ilk sırada */
  photos?: VenuePhoto[];
};

export type VenuePhoto = { id: string; url: string; position: number };

export type VenueStats = {
  venue_id: string;
  review_count: number;
  avg_price: number | null;
  avg_study: number | null;
  avg_portion: number | null;
  avg_vibe: number | null;
  avg_overall: number | null;
  /** Etiket sayıları: { priz: 3, sessiz: 1 } (src/lib/tags.ts) */
  tag_counts?: Record<string, number>;
};

export type Campaign = {
  id: string;
  venue_id: string;
  title: string;
  description: string | null;
  discount_text: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
};

export type Scores = { price: number; study: number; portion: number; vibe: number };

export type ReviewItem = Scores & {
  id: string;
  venue_id: string;
  /** Giriş yapan kullanıcının kendi yorumu mu? (Yazarın kimliği istemciye gönderilmez.) */
  is_mine: boolean;
  comment: string | null;
  created_at: string;
  updated_at: string;
  display_name: string;
  avatar: AvatarConfig | null;
  university_short: string | null;
  /** Giriş yapan öğrenci bu yorumu şikayet etti mi? (Şikayet edenlerin kimliği gönderilmez.) */
  reported_by_me?: boolean;
  /** Öğrencinin seçtiği etiketler (src/lib/tags.ts) */
  tags?: string[];
  /** Kaç öğrenci faydalı buldu (kimler olduğu gönderilmez) */
  helpful_count?: number;
  /** Giriş yapan öğrenci faydalı buldu mu? */
  voted_by_me?: boolean;
  /** Kaç öğrenci "faydalı değil" dedi (herkese açık; kimler olduğu gönderilmez) */
  unhelpful_count?: number;
  /** Giriş yapan öğrencinin oyu: 1 faydalı, -1 faydalı değil, 0 oy yok */
  my_vote?: number;
  /** faydalı - faydalı değil (sıralama için) */
  vote_score?: number;
  /** Mekan sahibinin cevabı (yorum başına tek) */
  owner_reply?: string | null;
  owner_reply_at?: string | null;
  /** Uğrak ekibinin (admin) notu: mekanın cevabından ayrı */
  team_note?: string | null;
  team_note_at?: string | null;
};

export type Redemption = {
  id: string;
  campaign_id: string;
  code: string;
  expires_at: string;
  used_at: string | null;
};

export type VenueListItem = Venue & {
  stats: VenueStats;
  campaigns: Campaign[];
};

export type VenueDetail = {
  venue: Venue;
  stats: VenueStats;
  campaigns: Campaign[];
  reviews: ReviewItem[];
};

// ---------------- 03_owner_admin_panels: paneller ----------------

export type VenueInput = {
  name: string;
  category: string;
  district: string;
  address: string | null;
  description: string | null;
  lat: number;
  lng: number;
  price_level: number;
};

/** Mekan sahibinin kendi mekanı (kapalı olabilir) */
export type OwnerVenue = Venue & { is_active: boolean };

export type CampaignInput = {
  title: string;
  discount_text: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
};

/** Mekan sahibinin gördüğü kod kullanımı — öğrencinin kimliği yok */
export type VenueRedemption = {
  id: string;
  campaign_id: string;
  campaign_title: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
};

export type OwnerDashboard = {
  venue: OwnerVenue;
  stats: VenueStats;
  favorites: number;
  campaigns: Campaign[];
  redemptions: VenueRedemption[];
  reviews: ReviewItem[];
};

export type RedeemReason = 'OK' | 'USED' | 'EXPIRED' | 'NOT_FOUND' | 'FORMAT' | 'STOPPED' | 'LIMIT';
export type RedeemResult = { ok: boolean; reason: RedeemReason; campaign_title: string | null; used_at: string | null };

export type ApplicationStatus = 'beklemede' | 'gorusuldu' | 'onaylandi' | 'reddedildi';

export type ApplicationInput = {
  venue_name: string;
  contact_name: string;
  phone: string;
  email: string;
  district: string | null;
  note: string | null;
};

export type Application = ApplicationInput & {
  id: string;
  status: ApplicationStatus;
  created_at: string;
  admin_note: string | null;
  venue_id: string | null;
  decided_at: string | null;
};

export type AdminVenue = OwnerVenue & {
  owner_email: string | null;
  owner_name: string | null;
  /** Sahip şifresini belirleyip en az bir kez giriş yaptı mı? */
  owner_joined: boolean;
  live_campaigns: number;
  review_count: number;
};

export type AdminReview = Scores & {
  id: string;
  venue_id: string;
  venue_name: string;
  display_name: string;
  comment: string | null;
  updated_at: string;
  hidden_at: string | null;
};

export type ReviewReportReason = 'hakaret' | 'spam' | 'alakasiz' | 'kisisel' | 'yaniltici' | 'diger';
export type VenueReportReason = 'kapandi' | 'konum' | 'bilgi' | 'kampanya' | 'diger';
export type ReportKind = 'review' | 'venue';

/** Admin şikayet listesi: aynı yorum / mekan için gelen şikayetler tek satırda. */
export type AdminReport = {
  kind: ReportKind;
  target_id: string;
  venue_id: string | null;
  venue_name: string | null;
  review_comment: string | null;
  review_author: string | null;
  review_hidden_at: string | null;
  hidden_reason: 'admin' | 'sikayet' | 'ban' | null;
  open_count: number;
  total_count: number;
  reasons: string[];
  notes: string[];
  last_at: string;
};

export type AdminCampus = Campus & { is_active: boolean };

export type InviteResult = { newAccount: boolean; mailSent: boolean; mailError: string | null };

export type SignUpInput = {
  email: string;
  password: string;
  displayName: string;
  kvkkAccepted: boolean;
};

export type SessionInfo = { userId: string; email: string } | null;

// Uygulamanın kullandığı tüm veri işlemleri. Demo ve Supabase
// uygulamaları aynı arayüzü uygular; ekranlar hangisinin çalıştığını bilmez.
export type ReviewVote = -1 | 0 | 1;

export interface Api {
  mode: 'demo' | 'supabase';

  getSession(): Promise<SessionInfo>;
  /** event 'PASSWORD_RECOVERY': kişi şifre belirleme linkiyle geldi. */
  onAuthChange(cb: (s: SessionInfo, event?: string) => void): () => void;
  signUp(input: SignUpInput): Promise<{ needsVerification: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  resendVerification(email: string): Promise<void>;
  /**
   * Telefonda doğrulama linki uygulamayı açtığında gelen adresten oturumu kurar.
   * Adreste oturum bilgisi yoksa false döner.
   */
  handleAuthRedirect(link: string): Promise<false | 'session' | 'recovery'>;
  /**
   * Web: sayfa bir mail linkiyle açıldıysa (adres çubuğundaki #...type=recovery ya da
   * #error=...) bunu bir kez bildirir. Supabase'in kendi olayı uygulama dinlemeye
   * başlamadan gelebildiği için adresi sayfa açılır açılmaz okuyoruz.
   */
  takeStartupLink(): { recovery: boolean; error: string | null };
  /** "Şifremi unuttum" ve mekan sahibinin ilk şifresi: e-postaya şifre belirleme linki. */
  requestPasswordReset(email: string): Promise<void>;
  /** Şifre belirleme linkiyle açılan oturumda yeni şifreyi kaydet. */
  updatePassword(password: string): Promise<void>;
  /** KVKK: hesabı ve kişisel verileri kalıcı olarak sil (şifre tekrar sorulur). */
  deleteAccount(password: string): Promise<void>;

  getProfile(): Promise<Profile | null>;
  updateProfile(patch: { display_name?: string; avatar?: AvatarConfig }): Promise<Profile>;

  /** Yıllık yeniden doğrulama: edu adresine kod gönder. */
  requestReverify(email: string): Promise<void>;
  /** Gelen kodu doğrula ve doğrulama tarihini yenile. */
  confirmReverify(email: string, code: string): Promise<void>;
  /**
   * Oturum okul mailindeki linkle (son 15 dk içinde) açıldıysa doğrulamayı sessizce
   * yeniler. Şifreyle girilmişse veritabanı reddeder; o zaman false döner.
   */
  tryRefreshVerification(): Promise<boolean>;

  /** Konum izni verilmezse seçilebilecek kampüsler (herkese açık). */
  listCampuses(): Promise<Campus[]>;
  /** Aktif üniversiteler (herkese açık) */
  listUniversities(): Promise<University[]>;
  listVenues(): Promise<VenueListItem[]>;
  getVenue(id: string): Promise<VenueDetail | null>;
  saveReview(venueId: string, scores: Scores, comment: string, tags?: string[]): Promise<void>;
  /** Doğrulanmış öğrenci: başkasının yorumuna oy. 1 faydalı, -1 faydalı değil, 0 geri al. Güncel sayıları döner. */
  setReviewVote(reviewId: string, vote: ReviewVote): Promise<{ helpful: number; unhelpful: number }>;
  /** Mekan sahibi: kendi mekanındaki yoruma cevap (null = sil). Admin sadece silebilir. */
  replyToReview(reviewId: string, text: string | null): Promise<void>;
  /** Admin: herhangi bir yoruma "Uğrak ekibi" notu (null = sil). */
  teamNoteReview(reviewId: string, text: string | null): Promise<void>;

  // ---- Bildirimler (16_campaign_notifications) ----
  listNotifications(): Promise<AppNotification[]>;
  unreadNotificationCount(): Promise<number>;
  /** ids null → hepsini okundu yap */
  markNotificationsRead(ids: string[] | null): Promise<void>;
  /** Öğrenci: kampanya bildirimlerini aç/kapat. */
  setNotifyCampaigns(on: boolean): Promise<boolean>;

  // ---- Haftanın mekanları (17_weekly_top_venues) ----
  weeklyVenues(): Promise<WeeklyVenue[]>;

  // ---- Kullanım istatistiği (18_usage_stats) ----
  /** Giriş yapmış kullanıcının o gün açtığı ekran (kişi başı günde bir kez sayılır). Hata yutulur. */
  trackScreen(screen: string, platform: string): Promise<void>;
  /** Admin: son N günün ekran kullanımı. */
  adminUsage(days: number): Promise<UsageRow[]>;
  /** Admin: toplu istatistikler (7/30/90 gün, önceki dönemle) */
  adminStats(days: number): Promise<AdminStats>;
  adminUniversities(): Promise<AdminUniversity[]>;
  /** Ekler (id yoksa) ya da düzenler; kaydedilen kimliği döner */
  adminSaveUniversity(u: { id?: number; name: string; short_name: string; domains: string[]; is_active: boolean }): Promise<number>;

  // ---- Rozetler (19_badges) ----
  myBadgeStats(): Promise<BadgeStats>;

  // ---- Yasaklama (21_bans_suspensions) ----
  /** query boşsa dikkat gerektirenler önce; reviewId verilirse o yorumun yazarı. */
  adminUsers(query: string, reviewId?: string): Promise<AdminUser[]>;
  /** days sadece 'aski' için (7 ya da 30). Bitiş zamanını döner. */
  adminModerate(userId: string, action: ModerationAction, reason: string, days?: 7 | 30): Promise<string | null>;
  adminModerationLog(userId: string): Promise<ModerationLogItem[]>;
  myModerationNotices(): Promise<ModerationNotice[]>;
  ackModerationNotices(): Promise<void>;

  // ---- Küfür filtresi (20_profanity_filter) ----
  adminBlockedTerms(): Promise<{ term: string; mode: 'exact' | 'prefix' }[]>;
  /** on=false: listeden çıkar. Normalleştirilmiş ifadeyi döner. */
  adminSetBlockedTerm(term: string, mode: 'exact' | 'prefix', on: boolean): Promise<string>;
  deleteReview(venueId: string): Promise<void>;
  /** Doğrulanmış öğrenci: başkasının yorumunu şikayet eder. */
  reportReview(reviewId: string, reason: ReviewReportReason, note: string): Promise<void>;
  /** Doğrulanmış öğrenci: mekan bilgisi yanlış / kapandı bildirimi. */
  reportVenue(venueId: string, reason: VenueReportReason, note: string): Promise<void>;
  myReviews(): Promise<(ReviewItem & { venue_name: string; is_hidden?: boolean })[]>;

  listFavorites(): Promise<string[]>;
  toggleFavorite(venueId: string): Promise<boolean>;

  createRedemption(campaignId: string): Promise<Redemption>;

  /** Mekan başvurusu (herkes; giriş gerekmez) */
  submitApplication(input: ApplicationInput): Promise<void>;

  // ---- Mekan sahibi ----
  myVenues(): Promise<OwnerVenue[]>;
  ownerDashboard(venueId: string): Promise<OwnerDashboard>;
  createCampaign(venueId: string, input: CampaignInput): Promise<void>;
  updateCampaign(id: string, patch: { is_active?: boolean; ends_at?: string }): Promise<void>;
  redeemCode(code: string): Promise<RedeemResult>;

  // ---- Admin ----
  adminApplications(): Promise<Application[]>;
  adminUpdateApplication(id: string, patch: { status?: 'gorusuldu' | 'reddedildi' | 'beklemede'; admin_note?: string | null }): Promise<void>;
  /** Başvuruyu onayla: mekanı aç, sahip hesabını aç, şifre belirleme maili gönder. */
  adminApprove(applicationId: string, venue: VenueInput, owner: { email: string; name: string }): Promise<InviteResult>;
  adminVenues(): Promise<AdminVenue[]>;
  adminUpdateVenue(id: string, patch: Partial<VenueInput> & { is_active?: boolean }): Promise<void>;
  /** Mekan sahibi (sadece kendi mekanı) ya da admin: çalışma saatleri. null = bilgi yok. */
  setVenueHours(venueId: string, hours: WeekHours | null): Promise<void>;
  /** Mekan sahibi (kendi mekanı) / admin: fotoğraflar */
  venuePhotos(venueId: string): Promise<VenuePhoto[]>;
  addVenuePhoto(venueId: string, photo: PickedPhoto): Promise<void>;
  deleteVenuePhoto(photoId: string): Promise<void>;
  setVenueCover(photoId: string): Promise<void>;
  adminAssignOwner(venueId: string, owner: { email: string; name: string }): Promise<InviteResult>;
  adminResendInvite(venueId: string): Promise<void>;
  adminDetachOwner(venueId: string): Promise<void>;
  adminReviews(onlyHidden: boolean): Promise<AdminReview[]>;
  adminSetReviewHidden(id: string, hidden: boolean): Promise<void>;
  adminReports(openOnly: boolean): Promise<AdminReport[]>;
  /** Yorum: 'gizle' | 'sorun_yok'. Mekan: 'ilgilenildi' | 'sorun_yok'. */
  adminResolveReports(kind: ReportKind, targetId: string, action: 'gizle' | 'sorun_yok' | 'ilgilenildi'): Promise<void>;
  adminCampuses(): Promise<AdminCampus[]>;
  adminSaveCampus(c: Omit<AdminCampus, 'id'> & { id?: number }): Promise<void>;
}
