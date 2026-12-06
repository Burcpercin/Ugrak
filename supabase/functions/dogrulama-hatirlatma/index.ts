// =====================================================================
//  UĞRAK — dogrulama-hatirlatma (Supabase Edge Function)
//  Öğrenci doğrulamasının bitmesine 14 gün kala okul adresine hatırlatma
//  maili gönderir. Her gün bir kez zamanlayıcı (pg_cron) çağırır:
//  supabase/migrations/08_reminder_schedule.sql
//
//  Güvenlik:
//   - Sadece doğru gizli anahtarla (x-hatirlatma-secret) çağrılabilir;
//     anahtar Supabase Vault'ta durur, kodda yoktur.
//   - Kime mail gideceğini veritabanı seçer (claim_verification_reminders,
//     sadece service_role çalıştırabilir); bir öğrenciye dönem başına tek mail.
//   - Kayıtlara (log) e-posta adresi yazılmaz, sadece sayılar.
//   - Takma ad maile eklenmeden önce HTML'den arındırılır.
//
//  Mail, Supabase Auth'un kullandığı Gmail hesabından gider. Edge Function'lar
//  587 portunu kullanamadığı için 465 (SSL) kullanılır.
//
//  Kurulum: Supabase → Edge Functions → Deploy a new function → Via Editor →
//  adı "dogrulama-hatirlatma" → bu dosyanın tamamını yapıştır → Deploy.
//  Sonra fonksiyonun Details sekmesinde "Verify JWT with legacy secret"
//  (Enforce JWT) KAPALI olmalı. Ayarlar (Edge Functions → Secrets):
//    SMTP_USER            Gmail adresi (ör. ugrak.app@gmail.com)
//    SMTP_PASS            Gmail uygulama şifresi (Supabase SMTP'de kullanılanla aynı)
//    HATIRLATMA_SECRET    zamanlayıcı dosyasının en altındaki sorgunun verdiği değer
//    APP_URL (isteğe bağlı) web adresi; varsa maildeki buton oraya götürür
// =====================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

const MAX_PER_RUN = 50; // Gmail günlük sınırına takılmamak için

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function pickKey(dictVar: string, legacyVar: string): string | null {
  try {
    const keys = JSON.parse(Deno.env.get(dictVar) ?? '{}');
    if (typeof keys.default === 'string' && keys.default) return keys.default;
  } catch {
    // eski projelerde yok
  }
  return Deno.env.get(legacyVar) ?? null;
}

// Zamanlamaya dayalı tahmini zorlaştırmak için sabit süreli karşılaştırma
function sameSecret(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function trDate(iso: string) {
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
}

function daysLeft(iso: string) {
  return Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

// 7. şablon: diğer Uğrak maillerinin (supabase/email-templates) tasarımıyla aynı
function reminderHtml(name: string, expiresAt: string, appUrl: string | null) {
  const n = escapeHtml(name);
  const until = trDate(expiresAt);
  const days = daysLeft(expiresAt);
  const button = appUrl
    ? `<tr><td align="center" style="padding:4px 28px 24px 28px;">
        <a href="${escapeHtml(appUrl)}/dogrulama?mod=yenile" style="display:inline-block;background:#F28C28;border:3px solid #1B1B1B;padding:14px 26px;font-family:'Courier New',Courier,monospace;font-size:17px;font-weight:bold;letter-spacing:2px;color:#1B1B1B;text-decoration:none;">DOĞRULAMAYI YENİLE</a>
      </td></tr>`
    : '';
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Uğrak doğrulaman bitiyor</title>
</head>
<body style="margin:0;padding:0;background:#FFF4DE;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Öğrenci doğrulaman ${until} tarihinde bitiyor. Bir dakikada yenileyebilirsin.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF4DE;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border:3px solid #1B1B1B;">
    <tr><td style="background:#2F6FDE;border-bottom:3px solid #1B1B1B;padding:22px 28px;">
      <span style="font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:bold;letter-spacing:6px;color:#FFFBF2;">UĞR<span style="color:#F28C28;">A</span>K</span><br>
      <span style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#DCE8FF;">İstanbul’da öğrencinin uğrak yerleri</span>
    </td></tr>
    <tr><td style="padding:28px 28px 8px 28px;font-family:Arial,Helvetica,sans-serif;color:#1B1B1B;">
      <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;">Doğrulaman ${days} gün sonra bitiyor</h1>
      <p style="margin:0 0 14px 0;font-size:15px;line-height:1.55;">Merhaba ${n},</p>
      <p style="margin:0 0 14px 0;font-size:15px;line-height:1.55;">Uğrak’taki öğrenci doğrulaman <strong>${until}</strong> tarihinde bitiyor. Bitince mekanlara puan veremez ve öğrenci kampanyalarının kodunu alamazsın.</p>
      <p style="margin:0 0 14px 0;font-size:15px;line-height:1.55;">Yenilemek bir dakika sürer: uygulamada <strong>Profil → Doğrulamayı yenile</strong>’ye dokun, bu adrese gelen kodu yaz.</p>
    </td></tr>
    ${button}
    <tr><td style="padding:0 28px 22px 28px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF4DE;border:2px solid #1B1B1B;">
        <tr><td style="padding:14px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#3E3830;">
          <strong style="color:#1B1B1B;">Neden her yıl?</strong><br>
          Uğrak’ta puanları ve kampanyaları sadece öğrenciler kullanır. Mezun olan ya da okulu bırakan hesaplar yılda bir yapılan bu kontrolle ayrılır.
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:0 28px 26px 28px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#5E564B;">
      <p style="margin:0;">Artık öğrenci değilsen bir şey yapmana gerek yok; hesabın gezinmek için açık kalır. Bu hatırlatma her doğrulama döneminde yalnızca bir kez gönderilir.</p>
    </td></tr>
    <tr><td style="background:#1B1B1B;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#BDB5A8;">
      Bu otomatik bir e-postadır, yanıtlamana gerek yok.<br>
      Uğrak senden asla şifre, kimlik numarası ya da ödeme bilgisi istemez.<br>
      Uğrak · Üniversite ders projesi · İstanbul
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

function reminderText(name: string, expiresAt: string, appUrl: string | null) {
  return [
    `Merhaba ${name},`,
    '',
    `Uğrak'taki öğrenci doğrulaman ${trDate(expiresAt)} tarihinde bitiyor (${daysLeft(expiresAt)} gün).`,
    'Bitince mekanlara puan veremez ve öğrenci kampanyalarının kodunu alamazsın.',
    'Yenilemek için uygulamada Profil > Doğrulamayı yenile, sonra bu adrese gelen kodu yaz.',
    appUrl ? `${appUrl}/dogrulama?mod=yenile` : '',
    '',
    'Bu otomatik bir e-postadır. — Uğrak',
  ].join('\n');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Sadece POST.' }, 405);

  const expected = Deno.env.get('HATIRLATMA_SECRET') ?? '';
  const given = req.headers.get('x-hatirlatma-secret') ?? '';
  if (expected.length < 32 || !sameSecret(given, expected)) return json({ error: 'Yetkisiz.' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const secret = pickKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
  const smtpUser = Deno.env.get('SMTP_USER');
  const smtpPass = Deno.env.get('SMTP_PASS');
  const appUrl = (Deno.env.get('APP_URL') ?? '').replace(/\/+$/, '') || null;
  if (!url || !secret || !smtpUser || !smtpPass) return json({ error: 'Sunucu ayarı eksik.' }, 500);
  if (appUrl && !/^https:\/\//.test(appUrl)) return json({ error: 'APP_URL https:// ile başlamalı.' }, 500);

  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const mailer = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: smtpUser, pass: smtpPass },
  });

  const { data, error } = await db.rpc('claim_verification_reminders', { p_limit: MAX_PER_RUN });
  if (error) {
    console.error('claim hatası:', error.message);
    return json({ error: 'Liste alınamadı.' }, 500);
  }
  const due = (data ?? []) as { id: string; email: string; display_name: string; expires_at: string }[];

  let sent = 0;
  let failed = 0;
  for (const u of due) {
    try {
      await mailer.sendMail({
        from: `"Uğrak" <${smtpUser}>`,
        to: u.email,
        subject: 'Uğrak öğrenci doğrulaman yakında bitiyor',
        text: reminderText(u.display_name, u.expires_at, appUrl),
        html: reminderHtml(u.display_name, u.expires_at, appUrl),
      });
      sent++;
    } catch (e) {
      failed++;
      console.error('gönderilemedi:', e instanceof Error ? e.message : String(e));
      // İşareti geri al: ertesi gün tekrar denensin
      await db.rpc('release_verification_reminder', { p_id: u.id });
    }
  }

  console.log(`hatırlatma: ${due.length} aday, ${sent} gönderildi, ${failed} hata`);
  return json({ claimed: due.length, sent, failed });
});
