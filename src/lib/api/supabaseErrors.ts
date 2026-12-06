// Supabase'den gelen İngilizce hata mesajlarını ve mail linklerini çözen saf fonksiyonlar.
// React Native'e bağımlı değil; birim testleri: tests/unit/supabase-errors.test.mjs
import { AppError } from './errors';
import { accessMayHaveChanged } from '../accessEvents';

export const BANNED_LOGIN_MESSAGE = 'Bu hesap kalıcı olarak yasaklandı. Bir hata olduğunu düşünüyorsan Uğrak ekibine yaz.';

export function mapAuthError(e: { message?: string } | null): never {
  const msg = e?.message ?? '';
  if (/database error saving new user/i.test(msg) || /UGRAK_DOMAIN/.test(msg)) {
    throw new AppError('DOMAIN', 'Bu adres desteklenen bir İstanbul üniversitesine ait değil.');
  }
  if (/email not confirmed/i.test(msg)) {
    throw new AppError('NOT_CONFIRMED', 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki linke tıkla.');
  }
  if (/user is banned|user_banned/i.test(msg)) throw new AppError('BANNED', BANNED_LOGIN_MESSAGE);
  if (/invalid login credentials/i.test(msg)) throw new AppError('CREDENTIALS', 'E-posta ya da şifre hatalı.');
  if (/already registered/i.test(msg)) throw new AppError('EXISTS', 'Bu e-posta ile zaten bir hesap var.');
  if (/rate limit|security purposes/i.test(msg)) {
    throw new AppError('RATE', 'Çok sık deneme yapıldı. Biraz bekleyip tekrar dene.');
  }
  if (/failed to fetch|fetch failed|network request failed|networkerror/i.test(msg)) {
    throw new AppError('NETWORK', 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  }
  if (/password should be|password is too short|weak password/i.test(msg)) {
    throw new AppError('PASSWORD', 'Şifre yeterince güçlü değil. En az 8 karakter kullan.');
  }
  if (/invalid format|validate email|email address .* is invalid/i.test(msg)) {
    throw new AppError('EMAIL', 'Geçerli bir e-posta adresi gir.');
  }
  // Supabase: "Token has expired or is invalid". Eskiden tek başına "invalid" aranıyordu;
  // geçersiz e-posta gibi bambaşka hatalar da "Kod hatalı" diye gösteriliyordu.
  if (/token has expired|token .*invalid|invalid (otp|token)|otp_expired/i.test(msg)) {
    throw new AppError('OTP', 'Kod hatalı ya da süresi dolmuş.');
  }
  throw new AppError('UNKNOWN', msg || 'Sunucuya ulaşılamadı.');
}

export function mapDbError(e: { message?: string } | null): never {
  const msg = e?.message ?? '';
  const m = msg.match(/UGRAK_([A-Z_]+):\s*(.*)$/);
  if (m) {
    // Yetki/doğrulama/yasak reddi: hesabın durumu değişmiş olabilir, profili yenile
    if (['VERIFY', 'FORBIDDEN', 'BANNED', 'AUTH'].includes(m[1])) accessMayHaveChanged();
    throw new AppError('DB', m[2]);
  }
  if (/row-level security|permission denied/i.test(msg)) accessMayHaveChanged();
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
  if (/reviews_tags_valid/.test(msg)) throw new AppError('DB', 'En fazla 5 etiket seçebilirsin; zıt etiketler (ör. Sessiz ve Çok sesli) birlikte seçilemez.');
  if (/campaigns_fields/.test(msg)) throw new AppError('DB', 'Kampanya başlığı ya da indirim metni geçersiz.');
  if (/failed to fetch|network/i.test(msg)) throw new AppError('NETWORK', 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  throw new AppError('DB', msg || 'Veritabanı hatası.');
}

/** Bir linkin hem ?sorgu hem #parça parametrelerini tek nesnede toplar. */
export function parseLinkParams(link: string): Record<string, string> {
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

/** Mail linkinin hata parametrelerini Türkçe mesaja çevirir. */
export function linkErrorText(p: Record<string, string>): string | null {
  if (!p.error && !p.error_description && !p.error_code) return null;
  const all = `${p.error_code ?? ''} ${p.error_description ?? ''}`;
  if (/expired|otp_expired/i.test(all)) {
    return 'Linkin süresi dolmuş ya da daha önce kullanılmış. Yeni bir link iste (şifre için: Giriş → Şifremi unuttum).';
  }
  return 'Link geçersiz. Yeni bir link isteyebilir ya da giriş yapmayı deneyebilirsin.';
}
