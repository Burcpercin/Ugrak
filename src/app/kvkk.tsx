import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Banner, Box, Button, H2, H3, P, Screen, Small } from '@/components/ui';
import { colors } from '@/theme';

// Ders projesi kapsamında hazırlanmış TASLAK aydınlatma metni.
// Gerçek yayından önce bir hukukçuya kontrol ettirilmelidir.

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Veri sorumlusu',
    body: [
      'Uğrak, bir üniversite ders projesi olarak geliştirilmektedir. Bu metin kapsamındaki kişisel veriler proje ekibi tarafından, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) çerçevesinde işlenir.',
    ],
  },
  {
    title: '2. İşlenen kişisel veriler',
    body: [
      'Kimlik/iletişim: okul e-posta adresi, kullanıcının seçtiği takma ad.',
      'Eğitim: e-posta alan adından belirlenen üniversite ve öğrencilik doğrulama tarihi.',
      'Kullanıcı içeriği: mekanlara verilen puanlar, yorumlar ve etiketler, "faydalı" oyları, favoriler, pixel avatar tercihleri, yorum şikayetleri ve mekan bilgisi bildirimleri. Mekan sahipleri ayrıca mekan fotoğrafı yükler; fotoğraflar yüklenmeden önce küçültülür ve içindeki konum bilgisi silinir.',
      'İşlem güvenliği: şifrenin geri döndürülemez özeti (hash), oturum bilgileri, giriş zamanları.',
      'Kampanya kullanımı: alınan kampanya kodları, oluşturulma ve kullanım zamanı.',
      'Uğrak; kimlik numarası, öğrenci belgesi ya da özel nitelikli kişisel veri toplamaz.',
      'Konum: izin verirsen konumun sadece cihazında, mekanlara uzaklığı hesaplamak için kullanılır. Sunucuya gönderilmez ve kaydedilmez; cihazda yalnızca "konumumu kullan" ya da seçtiğin kampüs tercihi saklanır. İzni istediğin zaman telefon ayarlarından geri alabilirsin.',
      'Misafir kullanım: giriş yapmadan eklediğin favoriler ve oluşturduğun karakter sadece cihazında saklanır, sunucuya gönderilmez. Öğrenci hesabı açarsan favorilerin hesabına taşınır ve cihazdan silinir.',
      'Mekan sahipleri kampanya kodunu kullanan öğrencinin kimliğini görmez; sadece kodun kullanıldığını ve zamanını görür.',
      'Bildirimler: kampanya bildirimlerini açarsan (varsayılan kapalı), favori mekanlarındaki yeni kampanyalar için hesabına bildirim kaydı oluşturulur. Bildirimleri yalnızca sen görürsün; 90 günden eskiler silinir. İstediğin an Profil’den kapatabilirsin.',
      'Kullanım istatistiği: giriş yapmışken açtığın ekranlar yalnızca “o gün o ekranı kaç farklı kişi açtı” sayısı olarak tutulur. Kimin hangi ekranı açtığı kaydedilmez; çift saymayı önleyen geçici kayıt en geç ertesi gün silinir. Misafirler sayılmaz.',
      'Rozetler, kendi yorum ve kod sayılarından hesaplanır; yalnızca sen görürsün.',
      'Moderasyon kayıtları: kurallara aykırı davranış hâlinde verilen uyarı, askı ve yasak kararları; gerekçesi, tarihi ve kararı veren admin ile birlikte kaydedilir. Kararı ve gerekçesini sen de görürsün. Askı/yasak süresince aynı e-postayla yeni hesap açılmasını önlemek için e-posta adresinin açık hâli değil, geri döndürülemez özeti (SHA-256) saklanır.',
      'İçerik filtresi: yorum, cevap, şikayet notu ve takma ad gibi metinler kaydedilmeden önce yasaklı ifade listesine göre veritabanında kontrol edilir. Metinler bu kontrol için dış bir servise gönderilmez.',
      'Cihazda saklananlar: tema, yazı boyutu ve dil tercihin; internet yokken gösterebilmek için son görülen mekan listesi ve mekan sayfaları. Çıkış yapınca bu kayıtlı listeler silinir.',
    ],
  },
  {
    title: '3. İşleme amaçları',
    body: [
      'Hesabın oluşturulması ve kişinin aktif öğrenci olduğunun okul e-postası ile doğrulanması,',
      'yılda bir yeniden doğrulama yapılması ve süre bitmeden 14 gün önce okul adresine bir kez hatırlatma gönderilmesi,',
      'öğrenci puan ve yorumlarının yayınlanması,',
      'öğrencilere özel kampanyaların tek kullanımlık kodlarla sunulması ve kötüye kullanımın önlenmesi,',
      'isteyen öğrenciye favori mekanlarındaki yeni kampanyaların bildirilmesi,',
      'uygulamanın iyileştirilmesi için kişisel veri içermeyen kullanım sayılarının tutulması,',
      'hakaret, taciz ve suistimale karşı içerik denetimi ve gerektiğinde hesabın askıya alınması,',
      'bilgi güvenliğinin sağlanması.',
    ],
  },
  {
    title: '4. Hukuki sebepler',
    body: [
      'KVKK m.5/2-(c): bir sözleşmenin kurulması veya ifası için gerekli olması (üyelik ve hizmetin sunulması).',
      'KVKK m.5/2-(f): meşru menfaat (sahte yorum ve kampanya suistimalinin önlenmesi, güvenlik kayıtları).',
      'KVKK m.5/2-(e): bir hakkın tesisi, kullanılması veya korunması (uyuşmazlık durumunda kayıtlar).',
    ],
  },
  {
    title: '5. Aktarım',
    body: [
      'Veriler uygulamanın barındırma ve veritabanı altyapısını sağlayan hizmet sağlayıcıda (Supabase) saklanır. Sunucunun yurt dışında bulunması hâlinde aktarım KVKK m.9’daki şartlara uygun olarak yapılır.',
      'Keşfet’teki harita, harita görüntülerini OpenStreetMap sunucularından yükler. Bu sırada cihazının IP adresi ve haritada görüntülenen bölge OpenStreetMap’e iletilir; konumun, hesabın ya da e-postan iletilmez.',
      'Yorumlarda yalnızca takma ad, avatar ve üniversite kısaltması görünür; e-posta adresi başka kullanıcılarla ya da mekanlarla paylaşılmaz. Şikayet ve bildirimleri yalnızca admin görür; şikayet edenin kimliği yorum sahibine ya da mekana gösterilmez.',
      'Mekanlar, kendi kampanyalarına ait kodların kullanılıp kullanılmadığını görür; öğrencinin kimliğini görmez.',
      'Yol tarifi: mekan sayfasında “Yol tarifi”ne basınca Google Maps açılır ve yalnızca mekanın konumu iletilir. Senin konumunu Google Maps kendi iznini isteyerek kullanır; Uğrak, konumunu Google’a ya da kendi sunucusuna göndermez.',
    ],
  },
  {
    title: '6. Saklama süresi',
    body: [
      'Hesap verileri hesap açık kaldığı sürece saklanır. Hesap silindiğinde profil, yorum ve favoriler silinir; kampanya kodu kayıtları kimlik bilgisinden ayrılarak anonim hâle getirilir (mekan istatistiği için yalnızca kampanya ve zaman bilgisi kalır), kullanılmamış kodlar hemen geçersiz olur. Yaptığın şikayet ve bildirimler de kimliğinden ayrılarak saklanır. Güvenlik kayıtları en fazla 2 yıl saklandıktan sonra silinir. Askı/yasak süresince e-posta özeti, hesap silinse bile yeniden kayıt engeli için saklanır; süre bitince ya da karar kaldırılınca etkisini yitirir.',
      'Yeniden doğrulaması yapılmayan hesaplar görüntüleme moduna geçer; 2 yıl boyunca hiç giriş yapılmayan hesaplar silinir.',
    ],
  },
  {
    title: '7. Haklarınız (KVKK m.11)',
    body: [
      'Kişisel verinizin işlenip işlenmediğini öğrenme, bilgi talep etme, amacına uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini, silinmesini veya yok edilmesini isteme, otomatik analiz sonucu aleyhinize bir sonuca itiraz etme ve zarara uğramanız hâlinde tazminat talep etme haklarına sahipsiniz.',
      'Başvurular uygulama içindeki hesap ayarları ya da proje e-posta adresi üzerinden yapılabilir ve en geç 30 gün içinde yanıtlanır.',
    ],
  },
];

export default function Kvkk() {
  const router = useRouter();
  return (
    <Screen maxWidth={780}>
      <Button
        small
        variant="secondary"
        icon="arrow-left"
        title="Geri"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/giris'))}
        style={{ alignSelf: 'flex-start', marginBottom: 12 }}
      />
      <H2>KVKK Aydınlatma Metni</H2>
      <Small style={{ marginBottom: 12 }}>Sürüm 1.0 · Ders projesi taslağı</Small>
      <Banner kind="warn" text="Bu metin ders projesi için hazırlanmış bir taslaktır; gerçek yayından önce hukuki kontrolden geçmelidir." />
      <Box bg={colors.paper}>
        {SECTIONS.map((s) => (
          <View key={s.title} style={{ marginBottom: 14 }}>
            <H3 style={{ fontSize: 19, marginBottom: 6 }}>{s.title}</H3>
            {s.body.map((b, i) => (
              <P key={i} style={{ fontSize: 14, marginBottom: 4 }}>
                {s.body.length > 1 ? '• ' : ''}
                {b}
              </P>
            ))}
          </View>
        ))}
      </Box>
    </Screen>
  );
}
