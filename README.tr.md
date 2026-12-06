# Uğrak

[English](README.md) | **Türkçe**

İstanbul'daki üniversite öğrencilerinin mekanları öğrenciye özel dört ölçütle (fiyat, ders çalışmaya
uygunluk, porsiyon, ortam) puanladığı, mekanların da öğrencilere özel kampanya sunduğu uygulama.

- **Ekip:** Mazlum Atila, Burç Perçin · İstanbul Arel Üniversitesi, Bilgisayar Mühendisliği ders projesi
- **Teknoloji:** Expo (React Native) + Expo Router, Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- **Platform:** Aynı kod web, Android ve iOS'ta çalışır. İlk sürüm web olarak yayınlanır.
- **Dil:** Uygulama Türkçe ve İngilizce kullanılabilir (üst menüdeki TR / EN seçicisi).

## İçindekiler

1. [Özellikler](#özellikler)
2. [Hızlı başlangıç](#hızlı-başlangıç)
3. [İki çalışma modu](#iki-çalışma-modu)
4. [Supabase kurulumu](#supabase-kurulumu)
5. [Veritabanı dosyaları](#veritabanı-dosyaları)
6. [Sunucu fonksiyonları](#sunucu-fonksiyonları-edge-functions)
7. [Demo verisi](#demo-verisi)
8. [Yayınlama](#yayınlama)
9. [Dil desteği](#dil-desteği)
10. [Testler](#testler)
11. [Klasör yapısı](#klasör-yapısı)
12. [Güvenlik](#güvenlik)

## Özellikler

**Öğrenci**
- Okul e-postasıyla kayıt; üniversite alan adından bulunur. İstanbul'daki 55 üniversite hazır gelir, admin yenisini ekleyebilir.
- Doğrulama maili, yılda bir yeniden doğrulama (okul adresine link ve kod), bitmeden 14 gün önce hatırlatma.
- Mekanları keşfetme: arama (Türkçe karakter duyarsız), kategori, mesafe, "şimdi açık", öğrenci etiketleri, harita.
- Dört ölçütlü puan ve yorum; artı ve eksi etiketler (ör. "Priz var", "Çok sesli"). Zıt etiketler birlikte seçilemez.
- Yorumlara "Faydalı" ya da "Faydalı değil" oyu; iki sayı da herkese açık, yorumlar buna göre sıralanır.
- Kampanya kodu: QR ve 6 haneli kod, 10 dakika geçerli, tek kullanımlık.
- Favoriler, kampanya bildirimleri (uygulama içi, varsayılan kapalı), rozetler, pixel karakter oluşturucu.
- Misafir olarak gezinme; misafirin favorileri ve karakteri sadece cihazda durur.
- Koyu tema, büyük yazı, internet yokken son görülen liste.

**Mekan sahibi** (`/panel`)
- Kasada kod doğrulama (telefonda QR), kampanya açma/durdurma/uzatma, çalışma saatleri, fotoğraflar.
- Yorumlara cevap, kod kullanım istatistikleri, en yoğun saatler, öğrencilerin mekanı nasıl tarif ettiği.

**Admin** (`/admin`)
- Mekan başvuruları, mekanlar, şikayetler, yorum denetimi, üniversiteler ve e-posta alan adları, kampüsler.
- 7/30/90 günlük istatistikler, önceki dönemle karşılaştırmalı: günlük aktif kullanıcı, yeni kayıt, yorum, kampanya
  kodu kullanım oranı, en çok etkileşim alan mekanlar, üniversitelere göre öğrenci, web/telefon payı. Sadece toplu sayılar.
- Kullanıcı moderasyonu: uyarı, 7 ya da 30 gün askı, kalıcı yasak. Kalıcı yasaklı hesap giriş yapamaz.
- Yasaklı ifade listesi: arama, toplu ekleme, "dene" kutusu ve geri al; kelimeler dokunana kadar maskeli (filtre veritabanında çalışır).

**Sonraki sürümler:** telefona anlık bildirim (push), forum, mezun rolü.

## Hızlı başlangıç

Gerekenler: Node.js 20 ya da üstü.

```bash
npm install
npm run web          # tarayıcıda açar: http://localhost:8081
```

`.env` dosyası yoksa uygulama **demo modunda** açılır; hiçbir kurulum gerekmez.

### Telefonda çalıştırma

| Yöntem | Komut | Not |
|---|---|---|
| Android emülatörü | `npm run android` | Android Studio'da bir sanal cihaz açık olmalı |
| Gerçek telefon | `npx expo start`, sonra QR'ı **Expo Go** ile okut | Telefon ve bilgisayar aynı Wi-Fi'da |
| Yüklenebilir APK | `npx eas-cli@latest build -p android --profile preview` | Expo hesabı gerekir, derleme bulutta yapılır |

Uygulama kimliği `com.ugrak.app`, adres şeması `ugrak://`. Telefonda alt sekme çubuğu, web'de üst menü görünür.

## İki çalışma modu

| | Demo modu | Supabase modu |
|---|---|---|
| Ne zaman | `.env` yoksa ya da boşsa | `.env`'de Supabase bilgileri varsa |
| Veri | Tarayıcıda / cihazda | PostgreSQL (Supabase) |
| Mailler | Uygulama içindeki **demo gelen kutusu** | Gerçek e-posta adreslerine gider |
| Kurallar | Aynı | Aynı, ayrıca veritabanında zorunlu (RLS) |

Ekranlar hangi modda çalıştığını bilmez; iki mod da `src/lib/types.ts` içindeki `Api` arayüzünü uygular.

Demo modunda giriş ekranında hazır hesaplar vardır (şifre `ugrak1234`): **Mekan sahibi olarak gir**
(`mekan@tepecay.com`) ve **Admin olarak gir** (`admin@istanbularel.edu.tr`). **Profil → Sunum araçları**
ile doğrulama tarihi geri alınabilir ve demo verisi sıfırlanabilir.

## Supabase kurulumu

1. https://supabase.com adresinde yeni proje aç (bölge: Central EU / Frankfurt).
2. **SQL Editor**'de `supabase/migrations/` klasöründeki dosyaları **numara sırasıyla** çalıştır
   (her birinin tamamını yapıştır, **Run**). Liste ve açıklamaları aşağıda.
3. En son `supabase/function_grants.sql` dosyasını çalıştır.
4. **Authentication → Sign In / Providers → Email**: *Confirm email* açık olmalı.
5. **Authentication → URL Configuration**:
   - *Site URL*: uygulamanın adresi (yerelde `http://localhost:8081`, yayında web adresi).
   - *Redirect URLs*: `ugrak://**`, `exp://**` ve `<web adresi>/**`.
6. **Authentication → Emails → Templates**:
   - *Confirm signup* ← `supabase/email-templates/1-kayit-onayi.html`
   - *Magic Link* ← `supabase/email-templates/2-yillik-dogrulama.html`
   - *Reset Password* ← `supabase/email-templates/3-sifre-belirle.html`
7. **Project Settings → API**: Project URL ve publishable (anon) anahtarı kopyala. `.env.example` dosyasını
   `.env` olarak kopyalayıp iki değeri yapıştır, `npm run web` ile yeniden başlat.
8. İsteğe bağlı: Supabase'in ücretsiz mail servisi saatte birkaç mail gönderir. **Authentication → Emails → SMTP**
   kısmından kendi SMTP hesabını bağlayabilirsin.

### Admin hesabı açma

Admin daveti sadece SQL Editor'den verilir; uygulamadan kimse kendini admin yapamaz.

1. SQL Editor: `insert into public.admin_invites (email, display_name) values ('ornek@gmail.com', 'Uğrak Ekibi');`
   (davet 1 gün geçerli).
2. **Authentication → Users → Add user → Create new user**: aynı adres, güçlü bir şifre, *Auto Confirm User* işaretli.
3. Bu adresle giriş yap; üst menüde "Admin Paneli" görünür.

### Mekan sahibi akışı

1. Mekan, uygulamadaki **"Mekan sahibiyim, başvur"** formunu doldurur.
2. Admin, **Admin paneli → Başvurular**'da başvuruyu onaylar ve mekanı açar.
3. Sahibin e-postasına "şifreni belirle" maili gider; sahip şifresini belirleyip **Mekan paneli**ne girer.

## Veritabanı dosyaları

```
supabase/
  migrations/          Sırayla çalıştırılan veritabanı değişiklikleri (00'dan 23'e)
  function_grants.sql  Fonksiyon yetkileri: en son çalıştırılır
  seed/                Demo verisi (sıfırla + doldur) ve üreticisi
  functions/           Edge Functions (sunucu fonksiyonları)
  email-templates/     Supabase mail şablonları
  tests/               Veritabanı erişim testi
```

| Dosya | Ne yapar |
|---|---|
| `00_base_schema.sql` | Tablolar, RLS kuralları, edu kontrol tetikleyicisi, temel fonksiyonlar, örnek veri |
| `01_arel_domain_fix.sql` | Arel öğrenci alan adı düzeltmesi |
| `02_security_guest_campuses.sql` | Güvenlik sıkılaştırması, misafir erişimi, kampüsler tablosu |
| `03_owner_admin_panels.sql` | Mekan ve admin panelleri, kampanya kuralları, başvurular |
| `04_hardening.sql` | Kod tahminine karşı bekletme, hesap silinince kodların anonimleşmesi |
| `05_avatar_validation.sql` | Karakter verisinin doğrulanması |
| `06_reports.sql` | Yorum şikayeti ve mekan bilgisi bildirimi |
| `07_verification_reminders.sql` | Doğrulama hatırlatması |
| `08_reminder_schedule.sql` | Hatırlatma zamanlayıcısı (her sabah, pg_cron) |
| `09_campus_location_fix.sql` | Kampüs konumlarının düzeltilmesi |
| `10_opening_hours.sql` | Çalışma saatleri |
| `11_review_tags.sql` | Öğrenci etiketleri |
| `12_helpful_votes.sql` | "Faydalı" oyu |
| `13_venue_photos.sql` | Mekan fotoğrafları (Storage) |
| `14_owner_replies.sql` | Yoruma mekan sahibi cevabı |
| `15_admin_role_team_notes.sql` | Ayrı admin rolü ve "Uğrak ekibi" notu |
| `16_campaign_notifications.sql` | Kampanya bildirimleri |
| `17_weekly_top_venues.sql` | Haftanın mekanları |
| `18_usage_stats.sql` | Kişisel veri tutmayan kullanım istatistiği |
| `19_badges.sql` | Rozetler |
| `20_profanity_filter.sql` | Küfür ve hakaret filtresi |
| `21_bans_suspensions.sql` | Uyarı, askı ve kalıcı yasak |
| `22_avatar_v3.sql` | Karakter V3 (yeni seçenekler, serbest renkler) |
| `23_votes_negative_tags_login_ban.sql` | "Faydalı değil" oyu, olumsuz etiketler, kalıcı yasakta giriş engeli |
| `24_universities_stats.sql` | Adminin yönettiği üniversiteler (alan adı kuralları), İstanbul üniversiteleri, istatistikler |

**Fonksiyon yetkileri (`function_grants.sql`):** PostgreSQL'de yeni bir fonksiyon varsayılan olarak herkese
açıktır. Her migration dosyasının sonundaki "FONKSİYON YETKİLERİ" bölümü önce bütün yetkileri kapatır, sonra
sadece uygulamanın çağırdığı fonksiyonları giriş yapmış kullanıcılara açar. Misafir hiçbir fonksiyonu
çalıştıramaz. `function_grants.sql` bu listenin tek başına çalıştırılabilen hâlidir; eski bir dosyayı sonradan
tekrar çalıştırdıysan ya da "Bu işlem için yetkin yok" hatası görürsen bunu çalıştırman yeterli. Yeni bir
fonksiyon ekleyen her dosya bu listeyi de günceller; `npm run test:db` iki listenin aynı olduğunu denetler.
(Eski adı `son-kilit.sql` idi.)

## Sunucu fonksiyonları (Edge Functions)

Mekan hesabı açmak, hesap silmek ve hatırlatma maili göndermek uygulamanın kendi anahtarıyla yapılamaz; bunları
Supabase sunucusunda çalışan küçük fonksiyonlar yapar. Tam yetkili anahtar sadece orada durur.

| Fonksiyon | Dosya | Ne yapar |
|---|---|---|
| `admin-mekan` | `supabase/functions/admin-mekan/index.ts` | Başvuru onayında mekan sahibi hesabını açar |
| `hesap-sil` | `supabase/functions/hesap-sil/index.ts` | Öğrencinin hesabını ve verilerini siler (KVKK) |
| `dogrulama-hatirlatma` | `supabase/functions/dogrulama-hatirlatma/index.ts` | Doğrulaması bitmek üzere olanlara hatırlatma maili |

Kurulum: **Edge Functions → Deploy a new function → Via Editor**, adı tablodaki gibi, dosyanın tamamını yapıştır.
Fonksiyon adları uygulamanın çağırdığı adreslerdir; değiştirilirse uygulama da güncellenmelidir.

**Hatırlatma maili için ek adımlar:**
1. `dogrulama-hatirlatma` fonksiyonunun **Details** sekmesinde **Verify JWT** ayarını kapat.
2. `08_reminder_schedule.sql` çalıştırıldığında sonuç satırında `hatirlatma_secret` görünür (kimseyle paylaşma).
3. **Edge Functions → Secrets**: `SMTP_USER` (Gmail adresi), `SMTP_PASS` (Gmail uygulama şifresi),
   `HATIRLATMA_SECRET` (2. adımdaki değer), isteğe bağlı `APP_URL` (web adresi; mailde buton çıkar).

## Demo verisi

`supabase/seed/demo_data.sql`, `admin@gmail.com` hesabı dışındaki **bütün veriyi siler** ve sunum için gerçekçi
veriyle doldurur: 19 üniversiteden 60 öğrenci, 7 mekan sahibi, 21 mekan, yorumlar ve oylar, kampanyalar ve
kullanılmış kodlar, şikayetler, başvurular, 180 günlük kullanım istatistiği. Kayıt, yorum, favori ve kodlar son 180 güne
yayılır; İstatistikler ekranında 7/30/90 gün ve önceki dönem değerleri dolu görünür. Tek işlem içinde çalışır; hata olursa hiçbir şey silinmez.
`admin@gmail.com` yoksa hiçbir şey yapmadan durur. Bütün demo hesaplarının şifresi dosyanın başında yazar.

- Çalıştırma: SQL Editor'e yapıştır, **Run**. Bütün migration'lar ve `function_grants.sql` önceden çalışmış olmalı.
- Storage'daki fotoğraflar SQL ile silinemez; gerekirse **Storage → venue-photos** elle boşaltılır.
- Dosya `supabase/seed/generate_demo_data.py` ile üretilir (`python3 supabase/seed/generate_demo_data.py > supabase/seed/demo_data.sql`).

## Yayınlama

Web sürümü EAS Hosting ile yayınlanır (APK ile aynı Expo hesabı):

1. İlk kez: `npx eas-cli@latest login`.
2. `npm run deploy:web` → `.env`'deki bilgilerle derler ve yayınlar. Sonunda iki adres yazar: **production URL**
   (`https://ugrak.expo.app`) her zaman en son sürümü gösterir; `https://ugrak--<kod>.expo.app` biçimindeki adres ise
   sadece o yayına aittir ve bir daha değişmez. Paylaşılacak ve kaydedilecek adres production URL'dir.
3. Supabase → Authentication → URL Configuration: *Site URL* bu adres, *Redirect URLs* listesine `<adres>/**`.
4. Supabase → Edge Functions → Secrets → `APP_URL` = bu adres.

Sadece derlemek için: `npm run build:web` (çıktı `dist/`). Tek dosyalık demo sayfası:
`python3 scripts/tek-dosya-web.py dist demo.html`.

`.env` GitHub'a gönderilmez. İçindeki anahtar zaten herkese açık "publishable" anahtardır; güvenliği veritabanı
kuralları sağlar.

## Dil desteği

Kaynak dil Türkçedir. Ekrandaki metinler yazılırken `src/i18n/en.ts` sözlüğüyle İngilizceye çevrilir
(`src/components/native.tsx` içindeki `Text`, `TextInput` ve `Pressable`). Böylece veritabanından gelen hata
mesajları da çevrilir. Kullanıcıların yazdığı metinler (yorum, mekan adı, kampanya başlığı) çevrilmez.

- Dil seçimi cihazda saklanır; ilk açılışta cihaz dili Türkçe değilse İngilizce açılır.
- Yeni bir ekran metni eklenince sözlüğe de eklenmelidir; `tests/unit/i18n.test.mjs` eksikleri bulur.
- Mailler (Supabase şablonları ve hatırlatma) şimdilik sadece Türkçedir. KVKK metninin bağlayıcı hâli Türkçedir.

## Testler

```bash
npm test             # hepsi: tip kontrolü + birim testleri + veritabanı testi
npm run test:unit    # birim testleri
npm run test:db      # veritabanı erişim testi
```

- **Birim testleri** (`tests/unit/`): ek paket kurmadan Node'un test aracıyla TypeScript kodunu çalıştırır.
  Saatler, konum yapıştırma, kampanya ve mekan kuralları, e-posta kontrolü, küfür filtresi, etiketler, karakter,
  arama, hata mesajları ve dil desteği. `sql-parity.test.mjs`, iki yerde yazılı kuralların (uygulama ve veritabanı)
  aynı kaldığını denetler.
- **Veritabanı erişim testi** (`supabase/tests/access-rules.test.mjs`): bellekte gerçek bir PostgreSQL açar,
  bütün migration'ları kurar ve misafir, öğrenci, doğrulaması dolmuş öğrenci, mekan sahibi, admin ve sunucu
  fonksiyonu için 530'dan fazla kuralı dener (ör. misafir kod alamaz, öğrenci kendini admin yapamaz, kalıcı
  yasaklı giriş yapamaz). `DETAY=1 npm run test:db` engellenen işlemlerin sebebini de gösterir.

## Klasör yapısı

```
src/
  app/                 Ekranlar (Expo Router: her dosya bir sayfa)
    (tabs)/            Keşfet, Kampanyalar, Profil
    mekan/[id].tsx     Mekan sayfası
    panel/             Mekan paneli
    admin/             Admin paneli
  components/          Ortak bileşenler (arayüz, karakter, harita, kampanya kodu, yorum formu)
  i18n/                Dil desteği ve İngilizce sözlük
  lib/
    api/demo.ts        Demo modu veri katmanı
    api/supabase.ts    Supabase veri katmanı
    auth.tsx           Oturum, profil, doğrulama ve yasak durumu
    tags.ts  hours.ts  rules.ts  ...   Uygulama kuralları
supabase/              Veritabanı (bkz. Veritabanı dosyaları)
tests/unit/            Birim testleri
docs/                  Gereksinim analizi
```

## Güvenlik

- E-posta alan adı kontrolü hem uygulamada hem veritabanı tetikleyicisinde yapılır.
- Yorum, oy, şikayet ve kampanya kodu sadece doğrulaması son 1 yıl içinde olan öğrenciye açıktır (RLS ve fonksiyonlar).
- Kullanıcı profilinde sadece takma ad ve karakter değiştirilebilir; rol, doğrulama ve yasak sütunları değiştirilemez.
- Yorumlarda sadece takma ad, karakter ve üniversite kısaltması görünür; e-posta ve kimlik dışarı çıkmaz.
- Misafir sadece herkese açık verileri okuyabilir ve hiçbir veritabanı fonksiyonunu çalıştıramaz.
- Mekan sahibi kod kullanan öğrencinin kimliğini göremez; şikayet edenin kimliğini kimse göremez.
- Kod doğrulamada 10 dakikada 20 hatalı denemeden sonra bekletme vardır.
- Askıdaki hesap salt okunurdur. Kalıcı yasaklı hesap Supabase Auth'ta da engellenir, açık oturumları kapatılır;
  aynı e-postayla yeni hesap açılamaz (e-postanın sadece SHA-256 özeti saklanır).
- Konum sunucuya gönderilmez; mesafe cihazda hesaplanır.
- Mekan fotoğrafları yüklenmeden önce küçültülür ve içindeki konum bilgisi silinir.
- Harita Leaflet ve OpenStreetMap ile çalışır; Leaflet sabit sürümle ve bütünlük kontrolüyle (SRI) yüklenir.
- Bilinen kısıt: personel e-postaları da `.edu.tr` olduğundan, öğrenci alt alan adı kullanmayan üniversitelerde
  personel ayırt edilemez (bkz. `docs/`, Riskler).
