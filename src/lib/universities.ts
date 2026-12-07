import { useSyncExternalStore } from 'react';
import type { Campus, University } from './types';

// Üniversite listesi veritabanından gelir (admin panelinden eklenir/düzenlenir).
// Aşağıdaki liste sadece YEDEK: uygulama açılır açılmaz kayıt ekranı çalışsın, demo
// modunda ve sunucuya ulaşılamazsa da liste boş kalmasın diye. Açılışta
// loadUniversities() veritabanındaki listeyle değiştirir.
// Asıl kontrolü (bu adres hangi üniversitenin?) veritabanındaki tetikleyici yapar.
// Kaynak: supabase/migrations/00_base_schema.sql (ilk 12) + 24_universities_stats.sql.
export const UNIVERSITIES: University[] = [
  // Koordinatlar ana giriş / ana bina civarı. Kaynak: Wikipedia ve üniversitelerin kendi sayfaları
  // (2026-11-29'da kontrol edildi; Arel Tepekent, Marmara, GSÜ ve Özyeğin düzeltildi).
  { id: 1, name: 'İstanbul Arel Üniversitesi', short_name: 'Arel', domains: ['istanbularel.edu.tr'], campus_name: 'Tepekent Yerleşkesi', lat: 41.0547, lng: 28.5003 },
  { id: 2, name: 'İstanbul Teknik Üniversitesi', short_name: 'İTÜ', domains: ['itu.edu.tr'], campus_name: 'Ayazağa Yerleşkesi', lat: 41.1055, lng: 29.0254 },
  { id: 3, name: 'Boğaziçi Üniversitesi', short_name: 'Boğaziçi', domains: ['bogazici.edu.tr', 'boun.edu.tr'], campus_name: 'Güney Kampüs', lat: 41.0839, lng: 29.051 },
  { id: 4, name: 'Yıldız Teknik Üniversitesi', short_name: 'YTÜ', domains: ['yildiz.edu.tr'], campus_name: 'Davutpaşa Kampüsü', lat: 41.0256, lng: 28.8897 },
  { id: 5, name: 'Marmara Üniversitesi', short_name: 'Marmara', domains: ['marmara.edu.tr', 'marun.edu.tr'], campus_name: 'Göztepe Kampüsü', lat: 40.9868, lng: 29.054 },
  { id: 6, name: 'İstanbul Üniversitesi', short_name: 'İÜ', domains: ['istanbul.edu.tr', 'iu.edu.tr'], campus_name: 'Beyazıt Kampüsü', lat: 41.0129, lng: 28.9637 },
  { id: 7, name: 'Bahçeşehir Üniversitesi', short_name: 'BAU', domains: ['bau.edu.tr', 'bahcesehir.edu.tr'], campus_name: 'Beşiktaş Kampüsü', lat: 41.042, lng: 29.0091 },
  { id: 8, name: 'İstanbul Bilgi Üniversitesi', short_name: 'Bilgi', domains: ['bilgi.edu.tr'], campus_name: 'santralistanbul', lat: 41.067, lng: 28.9466 },
  { id: 9, name: 'Kadir Has Üniversitesi', short_name: 'KHAS', domains: ['khas.edu.tr'], campus_name: 'Cibali Kampüsü', lat: 41.0247, lng: 28.959 },
  { id: 10, name: 'Galatasaray Üniversitesi', short_name: 'GSÜ', domains: ['gsu.edu.tr'], campus_name: 'Ortaköy Kampüsü', lat: 41.0458, lng: 29.0205 },
  { id: 11, name: 'Özyeğin Üniversitesi', short_name: 'Özyeğin', domains: ['ozyegin.edu.tr', 'ozu.edu.tr'], campus_name: 'Çekmeköy Kampüsü', lat: 41.0327, lng: 29.2583 },
  { id: 12, name: 'Koç Üniversitesi', short_name: 'Koç', domains: ['ku.edu.tr'], campus_name: 'Rumelifeneri Kampüsü', lat: 41.205, lng: 29.072 },
  // 24_universities_stats ile eklenenler (kampüsleri admin panelinden eklenir)
  { id: 13, name: 'İstanbul Üniversitesi-Cerrahpaşa', short_name: 'İÜC', domains: ['iuc.edu.tr', 'istanbulc.edu.tr'] },
  { id: 14, name: 'Mimar Sinan Güzel Sanatlar Üniversitesi', short_name: 'MSGSÜ', domains: ['msgsu.edu.tr'] },
  { id: 15, name: 'İstanbul Medeniyet Üniversitesi', short_name: 'Medeniyet', domains: ['medeniyet.edu.tr'] },
  { id: 16, name: 'Sağlık Bilimleri Üniversitesi', short_name: 'SBÜ', domains: ['sbu.edu.tr'] },
  { id: 17, name: 'Türk-Alman Üniversitesi', short_name: 'TAÜ', domains: ['tau.edu.tr'] },
  { id: 18, name: 'Acıbadem Mehmet Ali Aydınlar Üniversitesi', short_name: 'Acıbadem', domains: ['acibadem.edu.tr'] },
  { id: 19, name: 'Altınbaş Üniversitesi', short_name: 'Altınbaş', domains: ['altinbas.edu.tr'] },
  { id: 20, name: 'Beykent Üniversitesi', short_name: 'Beykent', domains: ['beykent.edu.tr'] },
  { id: 21, name: 'Beykoz Üniversitesi', short_name: 'Beykoz', domains: ['beykoz.edu.tr'] },
  { id: 22, name: 'Bezmiâlem Vakıf Üniversitesi', short_name: 'Bezmiâlem', domains: ['bezmialem.edu.tr'] },
  { id: 23, name: 'Biruni Üniversitesi', short_name: 'Biruni', domains: ['biruni.edu.tr'] },
  { id: 24, name: 'Demiroğlu Bilim Üniversitesi', short_name: 'Demiroğlu', domains: ['demiroglu.bilim.edu.tr'] },
  { id: 25, name: 'Doğuş Üniversitesi', short_name: 'Doğuş', domains: ['dogus.edu.tr'] },
  { id: 26, name: 'Fatih Sultan Mehmet Vakıf Üniversitesi', short_name: 'FSMVÜ', domains: ['fsm.edu.tr'] },
  { id: 27, name: 'Fenerbahçe Üniversitesi', short_name: 'FBÜ', domains: ['fbu.edu.tr'] },
  { id: 28, name: 'Haliç Üniversitesi', short_name: 'Haliç', domains: ['halic.edu.tr'] },
  { id: 29, name: 'Işık Üniversitesi', short_name: 'Işık', domains: ['isikun.edu.tr'] },
  { id: 30, name: 'İbn Haldun Üniversitesi', short_name: 'İHÜ', domains: ['ihu.edu.tr'] },
  { id: 31, name: 'İstanbul 29 Mayıs Üniversitesi', short_name: '29 Mayıs', domains: ['29mayis.edu.tr'] },
  { id: 32, name: 'İstanbul Atlas Üniversitesi', short_name: 'Atlas', domains: ['atlas.edu.tr'] },
  { id: 33, name: 'İstanbul Aydın Üniversitesi', short_name: 'Aydın', domains: ['aydin.edu.tr'] },
  { id: 34, name: 'İstanbul Esenyurt Üniversitesi', short_name: 'Esenyurt', domains: ['esenyurt.edu.tr'] },
  { id: 35, name: 'İstanbul Galata Üniversitesi', short_name: 'Galata', domains: ['galata.edu.tr'] },
  { id: 36, name: 'İstanbul Gedik Üniversitesi', short_name: 'Gedik', domains: ['gedik.edu.tr'] },
  { id: 37, name: 'İstanbul Gelişim Üniversitesi', short_name: 'Gelişim', domains: ['gelisim.edu.tr'] },
  { id: 38, name: 'İstanbul Kent Üniversitesi', short_name: 'Kent', domains: ['kent.edu.tr'] },
  { id: 39, name: 'İstanbul Kültür Üniversitesi', short_name: 'İKÜ', domains: ['iku.edu.tr'] },
  { id: 40, name: 'İstanbul Medipol Üniversitesi', short_name: 'Medipol', domains: ['medipol.edu.tr'] },
  { id: 41, name: 'İstanbul Nişantaşı Üniversitesi', short_name: 'Nişantaşı', domains: ['nisantasi.edu.tr'] },
  { id: 42, name: 'İstanbul Okan Üniversitesi', short_name: 'Okan', domains: ['okan.edu.tr'] },
  { id: 43, name: 'İstanbul Rumeli Üniversitesi', short_name: 'Rumeli', domains: ['rumeli.edu.tr'] },
  { id: 44, name: 'İstanbul Sabahattin Zaim Üniversitesi', short_name: 'İZÜ', domains: ['izu.edu.tr'] },
  { id: 45, name: 'İstanbul Sağlık ve Teknoloji Üniversitesi', short_name: 'İSTÜN', domains: ['istun.edu.tr'] },
  { id: 46, name: 'İstanbul Ticaret Üniversitesi', short_name: 'Ticaret', domains: ['ticaret.edu.tr', 'istanbulticaret.edu.tr'] },
  { id: 47, name: 'İstanbul Topkapı Üniversitesi', short_name: 'Topkapı', domains: ['topkapi.edu.tr'] },
  { id: 48, name: 'İstanbul Yeni Yüzyıl Üniversitesi', short_name: 'Yeni Yüzyıl', domains: ['yeniyuzyil.edu.tr'] },
  { id: 49, name: 'İstinye Üniversitesi', short_name: 'İstinye', domains: ['istinye.edu.tr'] },
  { id: 50, name: 'Maltepe Üniversitesi', short_name: 'Maltepe', domains: ['maltepe.edu.tr'] },
  { id: 51, name: 'MEF Üniversitesi', short_name: 'MEF', domains: ['mef.edu.tr'] },
  { id: 52, name: 'Piri Reis Üniversitesi', short_name: 'Piri Reis', domains: ['pirireis.edu.tr'] },
  { id: 53, name: 'Sabancı Üniversitesi', short_name: 'Sabancı', domains: ['sabanciuniv.edu'] },
  { id: 54, name: 'Üsküdar Üniversitesi', short_name: 'Üsküdar', domains: ['uskudar.edu.tr'] },
  { id: 55, name: 'Yeditepe Üniversitesi', short_name: 'Yeditepe', domains: ['yeditepe.edu.tr'] },
];

// Veritabanındaki kampüs listesinin yedeği (demo modunda ve sunucuya
// ulaşılamazsa kullanılır). Ana kampüsler + birden fazla yerleşkesi olanlar.
const EXTRA_CAMPUSES: Omit<Campus, 'id'>[] = [
  { university_id: 1, name: 'Cevizlibağ Yerleşkesi', district: 'Zeytinburnu', lat: 41.0164, lng: 28.9147 },
  { university_id: 2, name: 'Taşkışla Yerleşkesi', district: 'Beyoğlu', lat: 41.0385, lng: 28.9876 },
  { university_id: 2, name: 'Maçka Yerleşkesi', district: 'Şişli', lat: 41.0439, lng: 28.9939 },
  { university_id: 4, name: 'Yıldız Yerleşkesi', district: 'Beşiktaş', lat: 41.0494, lng: 29.0094 },
  { university_id: 14, name: 'Fındıklı Yerleşkesi', district: 'Beyoğlu', lat: 41.0300, lng: 28.9892 },
  { university_id: 17, name: 'Beykoz Kampüsü', district: 'Beykoz', lat: 41.1445, lng: 29.1009 },
  { university_id: 44, name: 'Halkalı Kampüsü', district: 'Küçükçekmece', lat: 41.0331, lng: 28.7889 },
  { university_id: 19, name: 'Mahmutbey Yerleşkesi', district: 'Bağcılar', lat: 41.0573, lng: 28.8204 },
  { university_id: 24, name: 'Esentepe Kampüsü', district: 'Şişli', lat: 41.0692, lng: 29.0122 },
];

export const STATIC_CAMPUSES: Campus[] = [
  ...UNIVERSITIES.filter((u) => u.campus_name && u.lat != null && u.lng != null).map((u) => ({
    id: u.id, university_id: u.id, name: u.campus_name!, district: null, lat: u.lat!, lng: u.lng!,
  })),
  ...EXTRA_CAMPUSES.map((c, i) => ({ id: 100 + i, ...c })),
];
UNIVERSITIES.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
/** Değişmeyen yedek liste (UNIVERSITIES sonradan veritabanındakiyle değişir) */
export const STATIC_UNIVERSITIES: readonly University[] = UNIVERSITIES.map((u) => ({ ...u, domains: [...u.domains] }));

// --- Canlı liste ------------------------------------------------------
// UNIVERSITIES dizisi yerinde güncellenir; böylece onu doğrudan okuyan yerler de
// yeni listeyi görür. Ekranlar değişikliği useUniversities() ile fark eder.
const listeners = new Set<() => void>();
let version = 0;

/** Veritabanından gelen listeyi yerleştirir. Yedek listedeki kampüs bilgisi korunur. */
export function setUniversities(list: University[]) {
  if (!list.length) return;
  const old = new Map(UNIVERSITIES.map((u) => [u.id, u]));
  const next = list
    .map((u) => {
      const o = old.get(u.id);
      return o?.campus_name ? { campus_name: o.campus_name, lat: o.lat, lng: o.lng, ...u } : u;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  UNIVERSITIES.splice(0, UNIVERSITIES.length, ...next);
  version++;
  listeners.forEach((l) => l());
}

let loading: Promise<void> | null = null;
/** Açılışta bir kez çağrılır; force ile (admin değişiklikten sonra) yeniden yükler. */
export function loadUniversities(fetcher: () => Promise<University[]>, force = false) {
  if (!loading || force) {
    loading = fetcher()
      .then(setUniversities)
      .catch(() => {
        loading = null; // ağ yoksa yedek liste kalır, sonraki çağrıda tekrar dener
      });
  }
  return loading;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Liste değişince bileşeni yeniden çizer ve güncel listeyi döner. */
export function useUniversities(): University[] {
  useSyncExternalStore(subscribe, () => version, () => version);
  return UNIVERSITIES;
}

/** Liste her değiştiğinde artan sayı; useMemo bağımlılığı olarak kullanmak için. */
export function useUniversitiesVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

export function universityForEmail(email: string): University | null {
  const domain = email.trim().toLowerCase().split('@')[1];
  if (!domain) return null;
  let best: { u: University; len: number } | null = null;
  for (const u of UNIVERSITIES) {
    for (const d of u.domains) {
      if (domain === d || domain.endsWith('.' + d)) {
        if (!best || d.length > best.len) best = { u, len: d.length };
      }
    }
  }
  return best?.u ?? null;
}

export function universityById(id: number | null | undefined) {
  return UNIVERSITIES.find((u) => u.id === id) ?? null;
}

export type EmailCheck =
  | { ok: true; university: University }
  | { ok: false; reason: string };

export function checkStudentEmail(raw: string): EmailCheck {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, reason: 'Geçerli bir e-posta adresi gir.' };
  }
  const u = universityForEmail(email);
  if (!u) {
    const domain = email.split('@')[1] ?? '';
    // Üniversiteye benzemeyen adres (gmail vb.): okulun verdiği adresi iste
    if (!/\.edu(\.[a-z]{2})?$/.test(domain)) {
      return { ok: false, reason: 'Sadece üniversitenin verdiği e-posta adresiyle (ör. .edu.tr) kayıt olunabilir.' };
    }
    return {
      ok: false,
      reason: 'Bu adres listemizdeki İstanbul üniversitelerinden birine ait değil. Uğrak şimdilik sadece İstanbul’da.',
    };
  }
  return { ok: true, university: u };
}

// --- Üniversite kuralları ---------------------------------------------
// Veritabanındaki universities_validate tetikleyicisinin eşi (24_universities_stats.sql);
// admin formunda anında geri bildirim ve demo modu için. Asıl kontrol veritabanında.
const BARE_SUFFIXES = ['tr', 'edu.tr', 'com.tr', 'org.tr', 'net.tr', 'gov.tr', 'k12.tr', 'gen.tr', 'bel.tr', 'av.tr',
  'biz.tr', 'info.tr', 'web.tr', 'tsk.tr', 'pol.tr', 'edu', 'com', 'org', 'net', 'ac.uk', 'edu.az'];
export const PUBLIC_MAIL_DOMAINS = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.com.tr', 'outlook.com',
  'outlook.com.tr', 'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.tr', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
  'yandex.com', 'yandex.com.tr', 'yandex.ru', 'proton.me', 'protonmail.com', 'mail.com', 'mail.ru', 'aol.com',
  'gmx.com', 'gmx.net', 'zoho.com', 'tutanota.com', 'mynet.com', 'windowslive.com'];
const HOST_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/;

/** Küçük harf, boşluksuz, tekrarsız, sıralı. "@itu.edu.tr" ya da "https://..." yazılırsa temizler. */
export function normalizeDomains(list: string[]) {
  const clean = list
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/^@/, '').replace(/\/.*$/, ''))
    .filter(Boolean);
  return [...new Set(clean)].sort();
}

export function domainProblem(d: string): string | null {
  if (d.length > 100 || !HOST_RE.test(d)) return `Geçersiz alan adı: ${d}`;
  if (BARE_SUFFIXES.includes(d)) return `Sadece uzantı eklenemez, üniversitenin kendi alan adını gir: ${d}`;
  if (PUBLIC_MAIL_DOMAINS.includes(d) || /\.(gmail|hotmail|outlook)\.com$/.test(d)) {
    return `Herkese açık e-posta servisleri eklenemez: ${d}`;
  }
  return null;
}

/** Kural ihlali varsa mesajı, yoksa null. others: diğer üniversiteler (çakışma kontrolü için). */
export function universityProblem(
  u: { id?: number; name: string; short_name: string; domains: string[] },
  others: { id: number; name: string; short_name: string; domains: string[] }[],
): string | null {
  const name = u.name.trim().replace(/\s+/g, ' ');
  const short = u.short_name.trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 100) return 'Üniversite adı 3-100 karakter olmalı.';
  if (short.length < 1 || short.length > 20) return 'Kısa ad 1-20 karakter olmalı.';
  const rest = others.filter((o) => o.id !== u.id);
  if (rest.some((o) => o.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) return 'Bu adla bir üniversite zaten var.';
  const domains = normalizeDomains(u.domains);
  if (domains.length < 1 || domains.length > 5) return 'En az 1, en fazla 5 alan adı girilmeli.';
  for (const d of domains) {
    const p = domainProblem(d);
    if (p) return p;
    for (const o of rest) {
      const hit = o.domains.find((e) => e === d || e.endsWith('.' + d) || d.endsWith('.' + e));
      if (hit) return `Bu alan adı başka bir üniversiteyle çakışıyor: ${d} (${o.short_name})`;
    }
  }
  return null;
}

/** İki nokta arası kuş uçuşu mesafe (metre). */
export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatDistance(m: number) {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}
