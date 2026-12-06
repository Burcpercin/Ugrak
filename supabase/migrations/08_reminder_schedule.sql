-- =====================================================================
--  UĞRAK — 08_reminder_schedule: hatırlatma zamanlayıcısı (2026-11-28)
--  Her gün 10:00'da (İstanbul) dogrulama-hatirlatma fonksiyonunu çağırır.
--
--  Sıra (README → "Doğrulama hatırlatma maili"):
--   1) 07_verification_reminders.sql çalıştırıldı
--   2) dogrulama-hatirlatma fonksiyonu kuruldu ("Verify JWT" KAPALI)
--   3) BU DOSYA çalıştırılır → en alttaki sorgu gizli anahtarı gösterir
--   4) O anahtar fonksiyonun HATIRLATMA_SECRET ayarına yazılır
--
--  Güvenlik: fonksiyon herkese açık bir adreste durur; gizli anahtarı
--  bilmeyen çağıramaz. Anahtar Supabase Vault'ta şifreli saklanır, koda ve
--  GitHub'a hiç girmez. Dosya tekrar çalıştırılabilir (anahtar değişmez).
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Gizli anahtar (yoksa üret)
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'hatirlatma_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'hatirlatma_secret',
      'dogrulama-hatirlatma fonksiyonunu çağırma anahtarı');
  end if;
end;
$$;

-- Her gün 07:00 UTC = 10:00 İstanbul. Aynı adla tekrar çalıştırılırsa güncellenir.
select cron.schedule(
  'dogrulama-hatirlatma',
  '0 7 * * *',
  $job$
  select net.http_post(
    url := 'https://dcglobqxbbpyrselxovx.supabase.co/functions/v1/dogrulama-hatirlatma',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hatirlatma-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hatirlatma_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $job$
);

-- Fonksiyonun HATIRLATMA_SECRET ayarına yazılacak değer (kimseyle paylaşma):
select decrypted_secret as hatirlatma_secret from vault.decrypted_secrets where name = 'hatirlatma_secret';

-- İşe yarar kontroller:
--   select jobid, jobname, schedule, active from cron.job;                       -- zamanlayıcı kayıtlı mı
--   select status, return_message, start_time from cron.job_run_details
--     order by start_time desc limit 5;                                          -- son çalışmalar
--   select status_code, content from net._http_response order by created desc limit 5;  -- fonksiyonun cevabı
-- Kapatmak için: select cron.unschedule('dogrulama-hatirlatma');
