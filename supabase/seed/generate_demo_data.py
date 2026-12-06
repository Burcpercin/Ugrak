# Uğrak demo veri SQL üreticisi. Çıktı: supabase/seed/demo_data.sql
# Deterministik (aynı tohum → aynı dosya). Çalıştırma: python3 gen_seed.py > supabase/seed/demo_data.sql
import random, uuid, json

R = random.Random(2026)
NS = uuid.UUID('6f1c2b8e-3d4a-4b5c-9e7f-0a1b2c3d4e5f')
def uid(*parts): return str(uuid.uuid5(NS, '/'.join(map(str, parts))))
def q(s): return "'" + str(s).replace("'", "''") + "'"
def qn(s): return 'null' if s is None else q(s)

ADMIN = 'admin@gmail.com'
PASSWORD = 'ugrak1234'

# ------------------------------------------------------------------ üniversiteler
# 1-12: 00_base_schema'daki sabit kimlikler (mekanların üniversitesi bunlardan).
# 101+: 24_universities_stats ile gelenler; kimlikleri veritabanında değişebileceği için
# öğrencinin üniversitesini veritabanı e-posta alan adından kendisi bulur.
UNI = {1: 'istanbularel.edu.tr', 2: 'itu.edu.tr', 3: 'bogazici.edu.tr', 4: 'yildiz.edu.tr',
       5: 'marmara.edu.tr', 6: 'istanbul.edu.tr', 7: 'bau.edu.tr', 8: 'bilgi.edu.tr',
       9: 'gsu.edu.tr', 11: 'ozyegin.edu.tr', 12: 'ku.edu.tr',
       101: 'medipol.edu.tr', 102: 'sabanciuniv.edu', 103: 'iku.edu.tr', 104: 'aydin.edu.tr',
       105: 'yeditepe.edu.tr', 106: 'msgsu.edu.tr', 107: 'ogr.iuc.edu.tr', 108: 'beykent.edu.tr'}

# ------------------------------------------------------------------ öğrenciler
# (anahtar, takma ad, e-posta yerel kısmı, üniversite, kaç gün önce kayıt)
STUDENTS = [
    ('deniz', 'Deniz', 'demo.ogrenci', 1, 120),
    ('ece', 'Ece', 'demo.ece', 1, 95), ('mert', 'Mert', 'demo.mert', 1, 88),
    ('zeynep', 'Zeynep Y.', 'demo.zeynep', 1, 80), ('kaan', 'Kaan', 'demo.kaan', 1, 77),
    ('elif', 'Elif', 'demo.elif', 1, 70), ('burak', 'Burak', 'demo.burak', 1, 66),
    ('defne', 'Defne', 'demo.defne', 1, 60), ('emre', 'Emre', 'demo.emre', 1, 58),
    ('selin', 'Selin', 'demo.selin', 1, 52), ('can', 'Can', 'demo.can', 1, 45),
    ('irem', 'İrem', 'demo.irem', 2, 90), ('arda', 'Arda', 'demo.arda', 2, 75),
    ('nehir', 'Nehir', 'demo.nehir', 3, 85), ('ozan', 'Ozan', 'demo.ozan', 3, 64),
    ('melis', 'Melis', 'demo.melis', 4, 72), ('baris', 'Barış', 'demo.baris', 4, 50),
    ('ceren', 'Ceren', 'demo.ceren', 6, 68), ('yigit', 'Yiğit', 'demo.yigit', 6, 40),
    ('ada', 'Ada', 'demo.ada', 7, 55), ('efe', 'Efe', 'demo.efe', 7, 35),
    ('su', 'Su', 'demo.su', 8, 48), ('ilgaz', 'Ilgaz', 'demo.ilgaz', 5, 44),
    ('ayse', 'Ayşe', 'demo.ayse', 1, 30),
]
# İstatistik ekranı için: son 180 güne yayılmış, son haftalara doğru artan kayıtlar
EXTRA_NAMES = ['Ahmet', 'Buse', 'Cem', 'Dilara', 'Eren', 'Gizem', 'Hakan', 'Işıl', 'Kerem', 'Lale', 'Mina', 'Nazlı',
               'Onur', 'Pelin', 'Rüzgar', 'Sarp', 'Tuana', 'Umut', 'Vera', 'Yusuf', 'Zehra', 'Alp', 'Beril', 'Doruk',
               'Ekin', 'Gökay', 'Hazal', 'İlke', 'Kuzey', 'Mira', 'Neva', 'Oğuz', 'Poyraz', 'Sena', 'Tuna', 'Yaren']
_tr = str.maketrans('çğıöşüÇĞİÖŞÜ', 'cgiosuCGIOSU')
_unis = [1, 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 101, 101, 102, 103, 103, 104, 105, 106, 107, 108]
for i, n in enumerate(EXTRA_NAMES):
    # gün: yarısı son 30 gün, kalanı 30-180 gün önce
    days = R.randint(1, 29) if i % 2 == 0 else R.randint(30, 180)
    STUDENTS.append((f'x{i}', n, 'demo.' + n.lower().translate(_tr), _unis[i % len(_unis)], days))
HAIR = ['kisa', 'yanayrik', 'cokkisa', 'kivircik', 'uzun', 'dalgali', 'atkuyrugu', 'topuz', 'bere', 'kep']
TOPS = ['tisort', 'cizgili', 'kapusonlu', 'gomlek', 'kazak', 'ceket']
def avatar(i):
    r = random.Random(1000 + i)
    a = {
        'skin': r.randrange(10), 'hairStyle': r.choice(HAIR), 'hairColor': r.choice([0, 0, 1, 1, 2, 3, 4, 8, 12]),
        'shirt': r.randrange(18), 'top': r.choice(TOPS), 'eyes': r.choice(['normal'] * 5 + ['mutlu', 'kirpma']),
        'eyeColor': r.choice([0, 0, 1, 2, 3, 4, 5]), 'mouth': r.choice(['gulumseme'] * 4 + ['genis', 'duz']),
        'glasses': False, 'glassesType': 'yok', 'beard': 'yok', 'freckles': r.random() < .2,
        'headphones': r.random() < .15, 'earring': r.random() < .2, 'scarf': r.random() < .1, 'bg': r.randrange(12),
    }
    if r.random() < .35:
        a['glassesType'] = r.choice(['kare', 'yuvarlak', 'gunes']); a['glasses'] = True; a['glassesColor'] = r.choice([0, 0, 1, 3, 4])
    if r.random() < .25: a['beard'] = r.choice(['biyik', 'keci', 'sakal'])
    if r.random() < .3: a['blush'] = True
    if a['hairStyle'] in ('bere', 'kep'): a['hatColor'] = r.randrange(18)
    if a['headphones']: a['headphoneColor'] = r.randrange(18)
    if a['scarf']: a['scarfColor'] = r.randrange(18)
    return a

# ------------------------------------------------------------------ mekan sahipleri (davetle)
OWNERS = [  # anahtar, e-posta, görünen ad
    ('tepecay', 'mekan@ugrak-demo.com', 'Tepe Çay'),
    ('durum', 'durum@ugrak-demo.com', 'Dürüm Usta'),
    ('kitap', 'kitapkahve@ugrak-demo.com', 'Kitap & Kahve'),
    ('ayazaga', 'ayazaga@ugrak-demo.com', 'Ayazağa Kafe'),
    ('pide', 'davutpasapide@ugrak-demo.com', 'Pide Ustası'),
    ('etut', 'etut@ugrak-demo.com', 'Etüt Kahve'),
    ('sahil', 'sahildoner@ugrak-demo.com', 'Sahil Döner'),
]

# ------------------------------------------------------------------ mekanlar
H_CAFE = {'pzt': ['07:30', '23:00'], 'sal': ['07:30', '23:00'], 'car': ['07:30', '23:00'], 'per': ['07:30', '23:00'], 'cum': ['07:30', '23:00'], 'cmt': ['09:00', '23:00'], 'paz': ['09:00', '22:00']}
H_LATE = {d: ['11:00', '03:00'] for d in ['pzt', 'sal', 'car', 'per', 'cum', 'cmt', 'paz']}
H_REST = {'pzt': ['11:00', '21:00'], 'sal': ['11:00', '21:00'], 'car': ['11:00', '21:00'], 'per': ['11:00', '21:00'], 'cum': ['11:00', '21:30'], 'cmt': ['12:00', '21:30'], 'paz': None}
H_STUDY = {d: ['08:00', '24:00'] for d in ['pzt', 'sal', 'car', 'per', 'cum']} | {'cmt': ['09:00', '24:00'], 'paz': ['10:00', '22:00']}
H_SWEET = {d: ['10:00', '23:30'] for d in ['pzt', 'sal', 'car', 'per', 'cum', 'cmt', 'paz']}
H_BAKERY = {d: ['06:30', '15:00'] for d in ['pzt', 'sal', 'car', 'per', 'cum', 'cmt']} | {'paz': ['07:30', '13:00']}

# anahtar, ad, kategori, açıklama, semt, adres, lat, lng, fiyat, üni, sahip, saatler, kalite(1-5), etiketler, aktif
VENUES = [
    ('tepecay', 'Tepe Çay Ocağı', 'kafe', 'Bol prizli, sessiz köşeli çay ocağı. Sınav haftasının vazgeçilmezi.', 'Büyükçekmece', 'Tepekent Mah.', 41.0561, 28.5016, 1, 1, 'tepecay', H_CAFE, 4.3, ['priz', 'sessiz', 'wifi'], True),
    ('durum', 'Kampüs Dürüm', 'fastfood', 'Ders arası hızlı dürüm, öğrenci menüsü ve gece geç saate kadar servis.', 'Büyükçekmece', 'Tepekent Mah.', 41.0533, 28.4975, 1, 1, 'durum', H_LATE, 3.8, ['hizli', 'gece', 'grup'], True),
    ('gol', 'Göl Kenarı Kahve', 'kafe', 'Göl manzaralı geniş bahçe, hafta sonu kalabalık.', 'Büyükçekmece', 'Sahil Yolu', 41.0218, 28.5807, 2, 1, None, H_CAFE, 4.1, ['manzara', 'bahce', 'grup'], True),
    ('evyemek', 'Ev Yemekleri Lokantası', 'restoran', 'Günlük değişen tencere yemekleri, porsiyonlar doyurucu.', 'Büyükçekmece', 'Mimarsinan Mah.', 41.0533, 28.6012, 1, 1, None, H_REST, 4.0, ['vejetaryen', 'hizli'], True),
    ('kitap', 'Tepekent Kitap & Kahve', 'kutuphane-kafe', 'Uzun çalışma masaları, hızlı wifi ve sessiz üst kat.', 'Büyükçekmece', 'Tepekent Mah.', 41.0571, 28.5048, 2, 1, 'kitap', H_STUDY, 4.5, ['priz', 'wifi', 'sessiz'], True),
    ('tatlici', 'Sınav Sonu Tatlıcı', 'tatli', 'Sütlü tatlılar ve waffle; sınav sonrası kutlamaların adresi.', 'Büyükçekmece', 'Tepekent Mah.', 41.0525, 28.5040, 2, 1, None, H_SWEET, 3.9, ['grup', 'gece'], True),
    ('pidesalon', 'Mimarsinan Pide Salonu', 'restoran', 'Odun fırınında pide ve lahmacun, öğrenciye ayran ikram.', 'Büyükçekmece', 'Mimarsinan Cad.', 41.0498, 28.4962, 1, 1, None, H_REST, 3.6, ['grup', 'hizli'], True),
    ('simitci', 'Cevizlibağ Simitçisi', 'kafe', 'Sabah simit-çay, ayakta hızlı servis.', 'Zeytinburnu', 'Cevizlibağ', 41.0158, 28.9162, 1, 1, None, H_BAKERY, 3.7, ['hizli'], True),
    ('kofteci', 'Merkez Köftecisi', 'restoran', 'Izgara köfte ve piyaz; öğle saatlerinde sıra olur.', 'Zeytinburnu', 'Merkezefendi Mah.', 41.0149, 28.9128, 2, 1, None, H_REST, 4.2, ['hizli', 'grup'], True),
    ('ayazaga', 'Ayazağa Kitap Kafe', 'kutuphane-kafe', 'Kitap okuma köşeleri, hızlı wifi, uzun masalar.', 'Sarıyer', 'Ayazağa Mah.', 41.1072, 29.0221, 2, 2, 'ayazaga', H_STUDY, 4.4, ['wifi', 'priz', 'sessiz'], True),
    ('burger', 'Maslak Burger Durağı', 'fastfood', 'Öğrenci kartına menü indirimi, el yapımı köfte.', 'Sarıyer', 'Maslak', 41.1101, 29.0198, 2, 2, None, H_LATE, 3.9, ['gece', 'grup'], True),
    ('hisar', 'Hisar Simit Evi', 'kafe', 'Sabah simit-çay, bahçede ders çalışılabilir.', 'Beşiktaş', 'Rumelihisarı', 41.0851, 29.0563, 1, 3, None, H_BAKERY, 4.0, ['bahce', 'manzara'], True),
    ('bebek', 'Bebek Tatlıcısı', 'tatli', 'Sütlü tatlılar, akşamları kalabalık ve sahil yürüyüşüne yakın.', 'Beşiktaş', 'Bebek', 41.0773, 29.0434, 3, 3, None, H_SWEET, 4.3, ['manzara', 'gece'], True),
    ('pide', 'Davutpaşa Pide', 'restoran', 'Uygun fiyatlı pide ve lahmacun, öğrenci menüsü var.', 'Esenler', 'Davutpaşa Cad.', 41.0277, 28.8868, 1, 4, 'pide', H_REST, 3.8, ['grup', 'hizli'], True),
    ('etut', 'Etüt Kahve', 'kutuphane-kafe', 'Sessiz kat, saatlik masa ücreti yok, priz her masada.', 'Esenler', 'Davutpaşa Kampüs Karşısı', 41.0239, 28.8921, 2, 4, 'etut', H_STUDY, 4.6, ['priz', 'sessiz', 'wifi'], True),
    ('borek', 'Beyazıt Börekçisi', 'kafe', 'Sabahları taze börek, ayakta hızlı servis.', 'Fatih', 'Beyazıt Meydanı', 41.0107, 28.9645, 1, 6, None, H_BAKERY, 3.9, ['hizli'], True),
    ('sahaflar', 'Sahaflar Çay Bahçesi', 'kafe', 'Çınar altında çay bahçesi, kitapçıların arasında.', 'Fatih', 'Sahaflar Çarşısı', 41.0103, 28.9668, 1, 6, None, H_CAFE, 4.2, ['bahce', 'sessiz'], True),
    ('sahil', 'Sahil Döner', 'fastfood', 'Kampüse 3 dakika, gece geç saate kadar açık.', 'Beşiktaş', 'Çırağan Cad.', 41.0431, 29.0110, 2, 7, 'sahil', H_LATE, 3.7, ['gece', 'hizli'], True),
    ('santral', 'Santral Mutfak', 'restoran', 'Kampüs içi ev yemekleri, vejetaryen seçenek her gün.', 'Eyüpsultan', 'Silahtarağa', 41.0662, 28.9479, 2, 8, None, H_REST, 4.1, ['vejetaryen', 'grup'], True),
    ('waffle', 'Göztepe Waffle', 'tatli', 'Bol malzemeli waffle, paylaşmalık boyutlar.', 'Kadıköy', 'Göztepe', 40.9879, 29.0561, 2, 5, None, H_SWEET, 3.8, ['grup', 'gece'], True),
    ('kantin', 'Eski Kantin', 'kafe', 'Kapandı; bilgi yanlış bildirimi üzerine admin tarafından kapatıldı.', 'Büyükçekmece', 'Tepekent Mah.', 41.0549, 28.4988, 1, 1, None, None, 3.2, [], False),
]

# ------------------------------------------------------------------ yorum metinleri
POS = {
    'kafe': ['Çayı taze, garsonlar güler yüzlü. Ders arası 15 dakikada oturup kalktık.', 'Priz bulmak kolay, öğleden sonra sakin oluyor.', 'Simit ve çay ikilisi sabah dersinden önce tam ilaç.', 'Fiyatlar öğrenci bütçesine uygun, bahçesi çok keyifli.', 'Grupla proje toplantısı yaptık, uzun oturunca kimse rahatsız etmedi.', 'Kahvesi beklediğimden iyi çıktı, tekrar geleceğim.'],
    'fastfood': ['Öğrenci menüsü gerçekten doyurucu, fiyatı da makul.', 'Gece 1\'de açık tek yer, dürümü sıcak ve bol.', 'Servis çok hızlı, ders arasında yetişiyor.', 'Patatesleri çıtır, sosları ev yapımı.', 'Arkadaşlarla maç izlemeye gittik, ortam güzeldi.'],
    'restoran': ['Porsiyonlar büyük, ev yemeği tadında.', 'Mercimek çorbası ve pilav üstü kuru harika.', 'Öğle saatinde sıra oluyor ama hızlı ilerliyor.', 'Vejetaryen seçenek her gün var, bu çok iyi.', 'Pidesi incecik ve çıtır, ayran ikramı da hoş.'],
    'tatli': ['Sütlacı fırından yeni çıkmış gibiydi.', 'Waffle paylaşmalık, üç kişi zor bitirdik.', 'Sınav sonrası kutlama için ideal, kalabalık ama keyifli.', 'Fiyatı biraz yüksek ama kalitesi hakkını veriyor.'],
    'kutuphane-kafe': ['Her masada priz var, wifi hiç kopmadı.', 'Üst kat gerçekten sessiz, final haftası buradaydım.', 'Saatlik ücret yok, bir çay ile saatlerce çalıştım.', 'Uzun masalar grup çalışmasına çok uygun.', 'Kahvesi iyi, müziği rahatsız etmeyecek seviyede.'],
}
MID = ['Fena değil ama kalabalık saatlerde gürültülü oluyor.', 'Fiyat/performans orta, bir kez denemeye değer.', 'Servis biraz yavaştı, yemek lezzetliydi.', 'Masalar küçük, laptop ile rahat değil.', 'Wifi zaman zaman kopuyor, onun dışında iyi.']
NEG = ['Bu sefer porsiyon küçüktü, fiyatına göre beklentimi karşılamadı.', 'Çok kalabalıktı, 20 dakika masa bekledik.', 'Priz yok denecek kadar az, ders çalışmak için uygun değil.']
REPLIES = ['Güzel yorumun için teşekkürler, yine bekleriz!', 'Teşekkür ederiz! Sınav haftasında açılış saatimizi öne çektik.', 'Geri bildirimin için sağ ol, kalabalık saatler için ek masa koyduk.', 'Wifi altyapımızı yeniledik, bir dahaki gelişinde fark edeceksin.', 'Afiyet olsun, öğrenci menüsüne yeni ürünler ekledik.']

S_KEYS = [s[0] for s in STUDENTS]
OPPOSITE = {'gurultulu': 'sessiz', 'prizyok': 'priz', 'wifizayif': 'wifi', 'yavas': 'hizli'}
NEG_TAG_FOR = {
    'Fena değil ama kalabalık saatlerde gürültülü oluyor.': 'gurultulu',
    'Servis biraz yavaştı, yemek lezzetliydi.': 'yavas',
    'Wifi zaman zaman kopuyor, onun dışında iyi.': 'wifizayif',
    'Bu sefer porsiyon küçüktü, fiyatına göre beklentimi karşılamadı.': 'kucukporsiyon',
    'Çok kalabalıktı, 20 dakika masa bekledik.': 'kalabalik',
    'Priz yok denecek kadar az, ders çalışmak için uygun değil.': 'prizyok',
    'Fiyatı biraz yüksek ama kalitesi hakkını veriyor.': 'pahali',
}
DAY = 86400

def clamp(x): return max(1, min(5, int(round(x))))

reviews = []      # dict
used = set()
for v in VENUES:
    if not v[14]: continue
    key, base, tags = v[0], v[12], v[13]
    n = R.randint(3, 8) if key not in ('kitap', 'tepecay', 'etut') else R.randint(7, 10)
    pool = S_KEYS[:]
    # yakın üniversitenin öğrencileri önce
    uni = v[9]
    pool.sort(key=lambda k: (0 if STUDENTS[S_KEYS.index(k)][3] == uni else 1, R.random()))
    for sk in pool[:n]:
        if (sk, key) in used: continue
        used.add((sk, key))
        mood = R.random()
        b = base + R.uniform(-0.8, 0.6)
        if mood < 0.12: b -= 1.6
        price = clamp(b + R.uniform(-0.6, 0.8) + (0.5 if v[8] == 1 else -0.4 if v[8] == 3 else 0))
        study = clamp(b + (0.8 if 'priz' in tags or 'sessiz' in tags else -0.9) + R.uniform(-0.5, 0.5))
        portion = clamp(b + R.uniform(-0.7, 0.7) + (0.5 if v[2] == 'restoran' else 0))
        vibe = clamp(b + R.uniform(-0.6, 0.6) + (0.4 if 'manzara' in tags or 'bahce' in tags else 0))
        avg = (price + study + portion + vibe) / 4
        if avg >= 3.6: text = R.choice(POS[v[2]])
        elif avg >= 2.6: text = R.choice(MID)
        else: text = R.choice(NEG)
        if R.random() < 0.12: text = None  # sadece puan
        rtags = sorted(set(R.sample(tags, k=min(len(tags), R.randint(0, len(tags))))))
        if R.random() < 0.2: rtags = sorted(set(rtags + [R.choice(['grup', 'hizli', 'wifi', 'gece'])]))
        # Olumsuz etiket: yorum metniyle uyumlu olanı (zıttı varsa onu çıkar)
        negt = NEG_TAG_FOR.get(text) if text else None
        if negt is None and avg < 3.4 and R.random() < 0.5:
            negt = R.choice(['kalabalik', 'pahali', 'yavas'])
        if negt:
            rtags = sorted(set(t for t in rtags if t != OPPOSITE.get(negt)) | {negt})
        x = R.random()
        days = R.uniform(0.3, 6.5) if x < 0.22 else R.uniform(7, 30) if x < 0.55 else R.uniform(30, 90) if x < 0.85 else R.uniform(90, 170)
        days = min(days, max(0.2, STUDENTS[S_KEYS.index(sk)][4] - 0.2))  # kayıttan önce yorum olmaz
        reviews.append(dict(id=uid('review', sk, key), student=sk, venue=key, price=price, study=study, portion=portion,
                            vibe=vibe, comment=text, tags=rtags[:5], days=days,
                            reply=(R.choice(REPLIES) if v[10] and R.random() < 0.4 and text else None)))

# ------------------------------------------------------------------ SQL
out = []
w = out.append
w(f"""-- =====================================================================
--  UĞRAK — demo verisi: SIFIRLA + DOLDUR
--
--  !!! DİKKAT: {ADMIN} hesabı DIŞINDAKİ BÜTÜN VERİYİ SİLER !!!
--  (kullanıcılar, mekanlar, yorumlar, kampanyalar, kodlar, şikayetler,
--   başvurular, bildirimler, kullanım istatistikleri, yasaklama kayıtları)
--
--  Silinmeyenler: {ADMIN} hesabı ve profili, üniversiteler, kampüsler,
--  yasaklı ifade listesi, bütün tablo/fonksiyon/yetki tanımları.
--  Storage'daki mekan fotoğrafları SQL ile silinemez: gerekirse
--  Supabase → Storage → venue-photos klasörünü elle boşalt.
--
--  Sonra gerçekçi demo verisiyle doldurur:
--   - {len(STUDENTS)} doğrulanmış öğrenci, {len(OWNERS)} mekan sahibi (giriş yapılabilir)
--   - {len(VENUES)} mekan (biri kapalı), {len(reviews)} yorum, faydalı oyları, favoriler
--   - aktif ve bitmiş kampanyalar, kullanılmış/kullanılmamış kodlar (panel grafikleri dolu)
--   - açık şikayetler, mekan başvuruları, 180 günlük kullanım istatistiği ("_app" satırlarıyla)
--   - kayıt, yorum, favori ve kodlar son 180 güne yayılı: İstatistikler ekranında 7/30/90 gün
--     ve önceki dönem karşılaştırması dolu görünür. Öğrenciler 19 farklı üniversiteden.
--
--  Demo hesaplar (hepsinin şifresi: {PASSWORD}):
--     Öğrenci      : demo.ogrenci@istanbularel.edu.tr   (Deniz)
--     Mekan sahibi : mekan@ugrak-demo.com               (Tepe Çay Ocağı)
--     Diğer öğrenciler: demo.<ad>@<üniversite alan adı>, ör. demo.ece@istanbularel.edu.tr
--     Diğer mekan sahipleri: *@ugrak-demo.com
--  "demo." ön eki ve ugrak-demo.com alan adı gerçek kişilerle çakışmasın diye.
--
--  Nasıl çalıştırılır: Supabase → SQL Editor → tamamını yapıştır → Run.
--  Bütün migration'lar (supabase/migrations, 24 dahil) ve function_grants.sql çalıştırılmış olmalı.
--  Tek işlem (transaction) içinde çalışır: bir hata olursa HİÇBİR ŞEY silinmez.
--  Tekrar çalıştırılabilir (her seferinde sıfırlar ve aynı veriyi kurar).
--  {ADMIN} hesabı yoksa hiçbir şey yapmadan durur (kilitlenmemen için).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Güvenlik: admin hesabı yoksa dur
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from auth.users where lower(email) = {q(ADMIN)}) then
    raise exception 'DURDU: {ADMIN} hesabı bulunamadı. Önce bu hesapla giriş yapılabildiğinden emin ol; hiçbir veri silinmedi.';
  end if;
  if not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                 where lower(u.email) = {q(ADMIN)} and p.role = 'admin') then
    raise exception 'DURDU: {ADMIN} hesabının rolü admin değil; hiçbir veri silinmedi.';
  end if;
  if to_regprocedure('public.admin_stats(integer)') is null
     or not exists (select 1 from public.universities where 'sabanciuniv.edu' = any(domains)) then
    raise exception 'DURDU: Önce 24_universities_stats.sql çalıştırılmalı; hiçbir veri silinmedi.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. SİL (admin hariç)
-- ---------------------------------------------------------------------
delete from public.reports;
delete from public.review_votes;
delete from public.notifications;
delete from public.redemptions;
delete from public.redeem_attempts;
delete from public.reviews;
delete from public.favorites;
delete from public.venue_photos;
delete from public.campaigns;
delete from public.venue_applications;
delete from public.usage_seen;
delete from public.usage_daily;
delete from public.moderation_actions;
delete from public.banned_emails;
delete from public.owner_invites;
delete from public.admin_invites where lower(email) <> {q(ADMIN)};
delete from public.venues;
-- auth.users silinince profiles (ve auth tarafındaki oturum/kimlik kayıtları) da silinir
delete from auth.users where lower(email) <> {q(ADMIN)};
update public.profiles set banned_until = null, ban_reason = null
where id = (select id from auth.users where lower(email) = {q(ADMIN)});

-- ---------------------------------------------------------------------
-- 2. KULLANICILAR
--    Mekan sahipleri davetle açılır (profil rolü venue_owner olur).
--    Öğrenciler üniversite alan adıyla; e-posta onaylı → doğrulanmış öğrenci.
-- ---------------------------------------------------------------------
insert into public.owner_invites (email, display_name, created_by, expires_at)
select v.email, v.name, (select id from auth.users where lower(email) = {q(ADMIN)}), now() + interval '7 days'
from (values
""")
w(',\n'.join(f"  ({q(e)}, {q(n)})" for _, e, n in OWNERS))
w(""") as v(email, name);

create temporary table _demo_users (id uuid, email text, name text, days int) on commit drop;
insert into _demo_users values
""")
rows = []
for k, e, n in OWNERS:
    rows.append(f"  ({q(uid('user', k))}, {q(e)}, {q(n)}, 100)")
for k, n, local, u, days in STUDENTS:
    rows.append(f"  ({q(uid('user', k))}, {q(local + '@' + UNI[u])}, {q(n)}, {days})")
w(',\n'.join(rows) + ';\n')
w(f"""
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', d.id, 'authenticated', 'authenticated', d.email,
       extensions.crypt({q(PASSWORD)}, extensions.gen_salt('bf')),
       now() - make_interval(days => d.days),
       '{{"provider":"email","providers":["email"]}}'::jsonb,
       jsonb_build_object('display_name', d.name, 'kvkk_accepted', true),
       now() - make_interval(days => d.days), now(),
       '', '', '', '', '', '', '', ''
from _demo_users d;

-- E-posta/şifre girişi için kimlik kaydı
insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), d.id::text, d.id,
       jsonb_build_object('sub', d.id::text, 'email', d.email, 'email_verified', true),
       'email', null, now() - make_interval(days => d.days), now()
from _demo_users d;

-- Profil ayrıntıları (karakter, kayıt tarihi)
update public.profiles p set created_at = now() - make_interval(days => d.days)
from _demo_users d where d.id = p.id;
-- Kampanya bildirimlerini öğrencilerin çoğu açmış olsun (kampanyalar eklenince bildirim düşer)
update public.profiles p set notify_campaigns = true
from _demo_users d where d.id = p.id and p.role = 'student' and d.email not like 'demo.yigit@%' and d.email not like 'demo.efe@%';
""")
for i, s in enumerate(STUDENTS):
    w(f"update public.profiles set avatar = {q(json.dumps(avatar(i), separators=(',', ':')))}::jsonb where id = {q(uid('user', s[0]))};")
w("")
# owners' avatars
for i, o in enumerate(OWNERS):
    w(f"update public.profiles set avatar = {q(json.dumps(avatar(100 + i), separators=(',', ':')))}::jsonb where id = {q(uid('user', o[0]))};")

# ------------------------------------------------------------------ mekanlar
w("""
-- ---------------------------------------------------------------------
-- 3. MEKANLAR
-- ---------------------------------------------------------------------
insert into public.venues (id, name, category, description, district, address, lat, lng, price_level, university_id, owner_id, is_active, hours, created_at) values""")
vr = []
for v in VENUES:
    key, name, cat, desc, dist, addr, lat, lng, price, uni, owner, hours, *_ , active = v
    vr.append(f"  ({q(uid('venue', key))}, {q(name)}, {q(cat)}, {q(desc)}, {q(dist)}, {q(addr)}, {lat}, {lng}, {price}, {uni}, "
              f"{q(uid('user', owner)) if owner else 'null'}, {'true' if active else 'false'}, "
              f"{q(json.dumps(hours, separators=(',', ':'))) + '::jsonb' if hours else 'null'}, now() - interval '{R.randint(80, 140)} days')")
w(',\n'.join(vr) + ';')

# ------------------------------------------------------------------ yorumlar
w("""
-- ---------------------------------------------------------------------
-- 4. YORUMLAR (+ mekan sahibi cevapları)
-- ---------------------------------------------------------------------
insert into public.reviews (id, user_id, venue_id, price, study, portion, vibe, comment, tags, created_at, updated_at, owner_reply, owner_reply_at) values""")
rr = []
for r in reviews:
    created = f"now() - interval '{int(r['days'] * DAY)} seconds'"
    reply_at = f"now() - interval '{int(max(0.1, r['days'] - R.uniform(0.1, 2)) * DAY)} seconds'" if r['reply'] else 'null'
    tags = 'array[' + ','.join(q(t) for t in r['tags']) + ']::text[]' if r['tags'] else "'{}'::text[]"
    rr.append(f"  ({q(r['id'])}, {q(uid('user', r['student']))}, {q(uid('venue', r['venue']))}, {r['price']}, {r['study']}, {r['portion']}, {r['vibe']}, "
              f"{qn(r['comment'])}, {tags}, {created}, {created}, {qn(r['reply'])}, {reply_at})")
w(',\n'.join(rr) + ';')

# Uğrak ekibi notu (bir yoruma)
note_target = next(r for r in reviews if r['venue'] == 'gol' and r['comment'])
w(f"""
update public.reviews set team_note = 'Mekan hafta sonu saatlerini güncelledi; bilgi doğrulandı.', team_note_at = now() - interval '2 days'
where id = {q(note_target['id'])};""")

# ------------------------------------------------------------------ faydalı oyları
votes = {}
for r in reviews:
    if not r['comment']: continue
    avg = (r['price'] + r['study'] + r['portion'] + r['vibe']) / 4
    for sk in R.sample(S_KEYS, k=R.choice([0, 0, 1, 1, 2, 3, 5])):
        if sk != r['student']:
            # zayıf ya da sadece puanlı yorumlara daha çok "faydalı değil"
            votes[(r['id'], sk)] = -1 if R.random() < (0.35 if avg < 3 else 0.12) else 1
w("""
-- ---------------------------------------------------------------------
-- 5. YORUM OYLARI (faydalı / faydalı değil) ve FAVORİLER
-- ---------------------------------------------------------------------
insert into public.review_votes (review_id, user_id, value, created_at) values""")
def _vote_day(rid, sk):
    rv = next(r for r in reviews if r['id'] == rid)
    return max(0.05, min(R.uniform(0.1, 40), rv['days'] - 0.05, STUDENTS[S_KEYS.index(sk)][4] - 0.05))
w(',\n'.join(f"  ({q(rid)}, {q(uid('user', sk))}, {val}, now() - interval '{int(_vote_day(rid, sk) * DAY)} seconds')" for (rid, sk), val in sorted(votes.items())) + ';')

favs = set()
active_keys = [v[0] for v in VENUES if v[14]]
for i, s in enumerate(STUDENTS):
    near = [v[0] for v in VENUES if v[14] and v[9] == s[3]] or active_keys
    for vk in R.sample(near, k=min(len(near), R.randint(1, 4))): favs.add((s[0], vk))
favs.add(('deniz', 'tepecay')); favs.add(('deniz', 'kitap')); favs.add(('deniz', 'durum'))
w("insert into public.favorites (user_id, venue_id, created_at) values")
w(',\n'.join(f"  ({q(uid('user', sk))}, {q(uid('venue', vk))}, now() - interval '{R.randint(0, max(0, min(150, STUDENTS[S_KEYS.index(sk)][4])))} days')" for sk, vk in sorted(favs)) + ';')

# ------------------------------------------------------------------ kampanyalar
# anahtar, mekan, başlık, indirim, açıklama, başladı (gün önce), bitiş (gün sonra; negatif = bitti), aktif
CAMPS = [
    ('c-tepe-sinav', 'tepecay', 'Sınav Haftası Çayı', 'Sınırsız çay 30₺', 'Öğrenci kimliğiyle sınırsız çay, 2 saat.', 12, 20, True),
    ('c-tepe-tost', 'tepecay', 'Tost + Çay', 'Tost yanında çay bedava', 'Hafta içi 14:00-17:00 arası.', 5, 9, True),
    ('c-durum-gece', 'durum', 'Gece Menüsü', '%20 indirim', 'Saat 22:00 sonrası tüm dürümlerde.', 8, 22, True),
    ('c-kitap-2al', 'kitap', '2 Kahve 1 Fiyat', '2 al 1 öde', 'Filtre kahvede, ders arkadaşınla gel.', 3, 25, True),
    ('c-ayazaga', 'ayazaga', 'Final Paketi', '%15 indirim', 'Kahve + kurabiye menüsünde.', 6, 18, True),
    ('c-pide', 'pide', 'Öğrenci Pidesi', 'Ayran hediye', 'Her pide yanında ayran ikramı.', 15, 30, True),
    ('c-etut', 'etut', 'Erken Kuş', '%25 indirim', '08:00-10:00 arası tüm sıcak içeceklerde.', 4, 40, True),
    ('c-sahil', 'sahil', 'Maç Akşamı', '1 alana 1 bedava', 'Maç günlerinde döner porsiyonda.', 2, 12, True),
    ('c-tatli', 'tatlici', 'Sınav Sonu Kutlaması', '%10 indirim', 'Grup halinde gelene (3+ kişi).', 1, 14, True),
    ('c-tepe-eski', 'tepecay', 'Dönem Başı', 'Çay 5₺', 'Dönemin ilk haftası.', 70, -45, True),
    ('c-durum-eski', 'durum', 'Ara Tatil Menüsü', '%15 indirim', 'Ara tatil boyunca.', 50, -20, True),
    ('c-kitap-eski', 'kitap', 'Vize Haftası', 'Kurabiye hediye', 'Kahve yanında.', 40, -26, False),
    ('c-etut-dur', 'etut', 'Hafta Sonu Çalışma', '%20 indirim', 'Cumartesi-pazar, durduruldu.', 10, 10, False),
    ('c-kitap-guz', 'kitap', 'Güz Dönemi Kahvesi', 'Filtre kahve 20₺', 'Dönem boyunca her gün.', 170, -95, True),
    ('c-pide-yaz', 'pide', 'Yaz Okulu Menüsü', '%20 indirim', 'Yaz okulu öğrencilerine.', 150, -110, True),
]
w("""
-- ---------------------------------------------------------------------
-- 6. KAMPANYALAR
--    (SQL Editor'den eklendiği için kampanya kuralları denetlenmez; aktif
--     kampanyalar mekanı favorileyen öğrencilere bildirim olarak düşer.)
-- ---------------------------------------------------------------------
insert into public.campaigns (id, venue_id, title, discount_text, description, starts_at, ends_at, is_active, created_at) values""")
cr = []
for k, vk, t, d, desc, start, end, act in CAMPS:
    cr.append(f"  ({q(uid('camp', k))}, {q(uid('venue', vk))}, {q(t)}, {q(d)}, {q(desc)}, now() - interval '{start} days', "
              f"now() {'+' if end >= 0 else '-'} interval '{abs(end)} days', {'true' if act else 'false'}, now() - interval '{start + 1} days')")
w(',\n'.join(cr) + ';')

# ------------------------------------------------------------------ kodlar
ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
codes = set()
red = []
HOURS = [9, 10, 11, 12, 12, 13, 13, 13, 14, 15, 16, 17, 18, 19, 20, 21]
for k, vk, t, d, desc, start, end, act in CAMPS:
    span_end = 0 if end >= 0 else -end
    days_range = (span_end, start)
    n = {'c-tepe-sinav': 42, 'c-tepe-eski': 30, 'c-durum-gece': 26, 'c-kitap-2al': 18, 'c-etut': 22,
         'c-kitap-guz': 40, 'c-pide-yaz': 20}.get(k, R.randint(6, 14))
    if not act and end >= 0: n = 4
    for _ in range(n):
        code = ''.join(R.choice(ALPH) for _ in range(6))
        while code in codes: code = ''.join(R.choice(ALPH) for _ in range(6))
        codes.add(code)
        day = R.randint(days_range[0], max(days_range[0], days_range[1] - 1))
        if day == 0 and R.random() < 0.5: day = 0
        hour = R.choice(HOURS); minute = R.randint(0, 59)
        used_ok = R.random() < 0.88
        # kodu alan öğrenci o gün kayıtlı olmalı
        sk = R.choice([x[0] for x in STUDENTS if x[4] >= day + 1] or S_KEYS[:1])
        red.append((uid('red', k, code), uid('camp', k), uid('user', sk), code, day, hour, minute, used_ok))
w("""
-- ---------------------------------------------------------------------
-- 7. KAMPANYA KODLARI (kullanılmış / süresi geçmiş) — panel grafikleri için
--    Saatler İstanbul saatine göre dağıtıldı (öğle ve akşam yoğun).
-- ---------------------------------------------------------------------
insert into public.redemptions (id, campaign_id, user_id, code, created_at, expires_at, used_at) values""")
rr = []
for rid, cid, usr, code, day, hour, minute, ok in red:
    ts = f"(date_trunc('day', now() at time zone 'Europe/Istanbul') - interval '{day} days' + interval '{hour} hours {minute} minutes') at time zone 'Europe/Istanbul'"
    rr.append(f"  ({q(rid)}, {q(cid)}, {q(usr)}, {q(code)}, least(now() - interval '30 minutes', {ts}), least(now() - interval '30 minutes', {ts}) + interval '10 minutes', "
              f"{'least(now() - interval ' + q('30 minutes') + ', ' + ts + ') + interval ' + q('3 minutes') if ok else 'null'})")
w(',\n'.join(rr) + ';')

# ------------------------------------------------------------------ şikayetler, başvurular, moderasyon
neg = [r for r in reviews if r['comment'] in NEG] or [r for r in reviews if r['comment']]
target = neg[0]
reporters = [s for s in S_KEYS if s != target['student']][:2]
other = next(r for r in reviews if r['comment'] and r['id'] != target['id'] and r['venue'] != target['venue'])
w(f"""
-- ---------------------------------------------------------------------
-- 8. ŞİKAYETLER, BAŞVURULAR, MODERASYON
-- ---------------------------------------------------------------------
insert into public.reports (id, reporter_id, kind, review_id, venue_id, reason, note, status, created_at, resolved_at, resolved_by) values
  ({q(uid('rep', 1))}, {q(uid('user', reporters[0]))}, 'review', {q(target['id'])}, null, 'yaniltici', 'Ben gittiğimde böyle değildi, abartılı bence.', 'acik', now() - interval '20 hours', null, null),
  ({q(uid('rep', 2))}, {q(uid('user', reporters[1]))}, 'review', {q(target['id'])}, null, 'alakasiz', null, 'acik', now() - interval '6 hours', null, null),
  ({q(uid('rep', 3))}, {q(uid('user', 'mert'))}, 'venue', null, {q(uid('venue', 'gol'))}, 'bilgi', 'Pazartesi günleri kapalı, saatler yanlış görünüyor.', 'acik', now() - interval '2 days', null, null),
  ({q(uid('rep', 4))}, {q(uid('user', 'ece'))}, 'review', {q(other['id'])}, null, 'spam', null, 'red', now() - interval '9 days', now() - interval '8 days',
     (select id from auth.users where lower(email) = {q(ADMIN)})),
  ({q(uid('rep', 5))}, {q(uid('user', 'kaan'))}, 'venue', null, {q(uid('venue', 'kantin'))}, 'kapandi', 'Kantin kapandı, yerinde kırtasiye var.', 'kabul', now() - interval '15 days', now() - interval '14 days',
     (select id from auth.users where lower(email) = {q(ADMIN)}));

insert into public.venue_applications (id, venue_name, contact_name, phone, email, district, note, status, created_at, admin_note, decided_at, decided_by) values
  ({q(uid('app', 1))}, 'Kampüs Kumpir', 'Hakan Yıldırım', '05320000101', 'kumpir@ugrak-demo.com', 'Büyükçekmece', 'Tepekent kampüsüne 300 m, öğrenci indirimi yapmak istiyoruz.', 'beklemede', now() - interval '20 hours', null, null, null),
  ({q(uid('app', 2))}, 'Lezzet Mantı Evi', 'Sevgi Kaya', '05320000102', 'manti@ugrak-demo.com', 'Esenler', 'Davutpaşa kampüsü karşısındayız.', 'gorusuldu', now() - interval '5 days', 'Telefonla görüşüldü, menü fotoğrafları bekleniyor.', now() - interval '4 days',
     (select id from auth.users where lower(email) = {q(ADMIN)})),
  ({q(uid('app', 3))}, 'Nargile Cafe', 'Mehmet Demir', '05320000103', 'nargile@ugrak-demo.com', 'Beşiktaş', null, 'reddedildi', now() - interval '12 days', 'Öğrenci odaklı bir mekan değil.', now() - interval '11 days',
     (select id from auth.users where lower(email) = {q(ADMIN)}));

insert into public.moderation_actions (user_id, admin_id, action, reason, created_at) values
  ({q(uid('user', 'burak'))}, (select id from auth.users where lower(email) = {q(ADMIN)}), 'uyari',
   'Yorumlarında başka öğrencilere karşı üslubuna dikkat et.', now() - interval '3 days');
""")

# ------------------------------------------------------------------ kullanım istatistikleri
# 180 gün. Kişi sayıları, o gün kayıtlı öğrenci sayısıyla orantılı (büyüyen kullanıcı tabanı).
# "_app": uygulamayı o gün açan farklı kişi (24_universities_stats); ekranlar bunun bir payı.
SCREENS = {'kesfet': 0.75, 'mekan': 0.6, 'kampanyalar': 0.35, 'profil': 0.25, 'harita': 0.2, 'bildirimler': 0.15, 'avatar': 0.06}
PLATS = (('web', 0.55), ('android', 0.37), ('ios', 0.08))
ur = []
for day in range(0, 180):
    registered = sum(1 for x in STUDENTS if x[4] >= day)
    active = max(1, round(registered * 0.42 * R.uniform(0.8, 1.2)))
    for plat, share in PLATS:
        a = round(active * share * R.uniform(0.85, 1.15))
        if a <= 0: continue
        ur.append(f"  ((now() at time zone 'Europe/Istanbul')::date - {day}, '_app', {q(plat)}, {a})")
        for scr, ratio in SCREENS.items():
            n = min(a, round(a * ratio * R.uniform(0.8, 1.2)))
            if n > 0: ur.append(f"  ((now() at time zone 'Europe/Istanbul')::date - {day}, {q(scr)}, {q(plat)}, {n})")
    # mekan sahipleri ve admin (sadece web)
    for scr, n in (('panel', R.randint(1, len(OWNERS))), ('admin', 1)):
        ur.append(f"  ((now() at time zone 'Europe/Istanbul')::date - {day}, {q(scr)}, 'web', {n})")
w("""-- ---------------------------------------------------------------------
-- 9. KULLANIM İSTATİSTİĞİ (son 180 gün; kişisel veri içermez)
-- ---------------------------------------------------------------------
insert into public.usage_daily (day, screen, platform, users) values""")
w(',\n'.join(ur) + ';')

w(f"""
commit;

-- ---------------------------------------------------------------------
-- Özet (isteğe bağlı kontrol)
-- ---------------------------------------------------------------------
select 'kullanıcı' as tablo, count(*) from public.profiles
union all select 'mekan', count(*) from public.venues
union all select 'yorum', count(*) from public.reviews
union all select 'kampanya', count(*) from public.campaigns
union all select 'kod', count(*) from public.redemptions
union all select 'favori', count(*) from public.favorites
union all select 'bildirim', count(*) from public.notifications
union all select 'açık şikayet', count(*) from public.reports where status = 'acik';
""")
print('\n'.join(out))
