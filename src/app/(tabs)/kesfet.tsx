import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text, TextInput } from '@/components/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { column, useLayout } from '@/lib/useLayout';
import { useVenues } from '@/lib/useVenues';
import { useLocation } from '@/lib/location';
import { distanceMeters } from '@/lib/universities';
import { LocationBar } from '@/components/LocationBar';
import { AccessStrip } from '@/components/StudentOnly';
import { StudentPage } from '@/components/StudentPage';
import { VenueCard } from '@/components/VenueCard';
import { WeeklyStrip } from '@/components/WeeklyStrip';
import { Icon, IconText } from '@/components/Icon';
import { openState } from '@/lib/hours';
import { matchesSearch } from '@/lib/search';
import { POSITIVE_TAGS } from '@/lib/tags';
import { VenueMap } from '@/components/map/VenueMap';
import { Banner, Box, Button, Chip, H1, H2, H3, Loading, P, Row, Small } from '@/components/ui';
import { CATEGORY_LABEL, colors, fonts } from '@/theme';
import { OfflineBanner } from '@/components/OfflineBanner';
import { upper } from '@/i18n';

type Sort = 'puan' | 'yakin' | 'ucuz';
const SORTS: [Sort, string][] = [
  ['yakin', 'Yakınımda'],
  ['puan', 'Puan'],
  ['ucuz', 'Uygun fiyat'],
];
// Mesafe sınırı (metre); null = sınır yok
const RADII: [number | null, string][] = [
  [null, 'Hepsi'],
  [1000, '1 km'],
  [3000, '3 km'],
  [10000, '10 km'],
];

export default function Kesfet() {
  const router = useRouter();
  const { hosgeldin } = useLocalSearchParams<{ hosgeldin?: string }>();
  const { profile } = useAuth();
  const { origin } = useLocation();
  const { isWide, gridCols } = useLayout();
  const { venues, favorites, error, offlineAt, reload, toggleFavorite } = useVenues();

  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [radius, setRadius] = useState<number | null>(null);
  const [openNow, setOpenNow] = useState(false);
  const [feat, setFeat] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [sortChoice, setSort] = useState<Sort | null>(null);
  const [welcome, setWelcome] = useState(hosgeldin === '1');
  // Konum varsa varsayılan sıralama yakınlık, yoksa puan.
  const sort: Sort = sortChoice ?? (origin ? 'yakin' : 'puan');

  const hasPhotos = useMemo(() => (venues ?? []).some((v) => (v.photos?.length ?? 0) > 0), [venues]);
  const usedTags = useMemo(
    () => POSITIVE_TAGS.filter((t) => (venues ?? []).some((v) => (v.stats.tag_counts?.[t.key] ?? 0) > 0)),
    [venues],
  );

  const list = useMemo(() => {
    if (!venues) return [];
    const items = venues
      .filter((v) => !cat || v.category === cat)
      // Seçilen her özelliği en az bir öğrencinin işaretlediği mekanlar
      .filter((v) => feat.every((t) => (v.stats.tag_counts?.[t] ?? 0) > 0))
      // Saat bilgisi olmayan mekan "şimdi açık" sayılmaz
      .filter((v) => !openNow || (() => {
        const st = openState(v.hours);
        return st.known && st.open;
      })())
      .filter((v) => matchesSearch(q, v.name, v.district))
      .map((v) => ({ v, d: origin ? distanceMeters(origin.lat, origin.lng, v.lat, v.lng) : null }))
      .filter((x) => radius == null || x.d == null || x.d <= radius);
    items.sort((a, b) => {
      if (sort === 'yakin' && a.d != null && b.d != null) return a.d - b.d;
      if (sort === 'ucuz') return a.v.price_level - b.v.price_level || (b.v.stats.avg_price ?? 0) - (a.v.stats.avg_price ?? 0);
      return (b.v.stats.avg_overall ?? -1) - (a.v.stats.avg_overall ?? -1);
    });
    return items;
  }, [venues, cat, q, sort, origin, radius, openNow, feat]);

  const featured = list.find((x) => x.v.campaigns.length > 0);
  const categories = Object.keys(CATEGORY_LABEL).filter((c) => (venues ?? []).some((v) => v.category === c));
  const activeCount = (radius != null ? 1 : 0) + (cat ? 1 : 0) + (openNow ? 1 : 0) + feat.length;
  const filtersActive = activeCount > 0 || !!q;
  const clearFilters = () => {
    setRadius(null);
    setCat(null);
    setQ('');
    setOpenNow(false);
    setFeat([]);
  };

  // Küçük harita: geniş ekranda sonuçların başında, dar ekranda filtrelerin üstünde
  const map =
    venues && list.length > 0 ? (
      // Haritanın kendi alt boşluğu var; dar ekranda sütun aralığıyla üst üste binmesin
      <View style={{ width: '100%', marginBottom: isWide ? 0 : -16 }}>
        <VenueMap items={list} origin={origin} height={isWide ? 240 : 180} onOpenVenue={(id) => router.push(`/mekan/${id}`)} />
      </View>
    ) : null;

  // ----- Filtre paneli (geniş ekranda solda, dar ekranda üstte) -----
  const filters = (
    <View style={{ gap: 18 }}>
      <View>
        <Label>Ara</Label>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Mekan ya da semt…"
          placeholderTextColor="#9C9488"
          style={{
            borderWidth: 3,
            borderColor: colors.ink,
            backgroundColor: colors.card,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 15,
            color: colors.ink,
          }}
        />
      </View>

      {/* Dar ekranda filtreler katlanır; arama her zaman görünür */}
      {!isWide ? (
        <Pressable
          onPress={() => setShowFilters(!showFilters)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showFilters }}
          style={{ alignSelf: 'flex-start' }}
          hitSlop={8}
        >
          <IconText
            icon={showFilters ? 'chevron-up' : 'chevron-down'}
            color={colors.ink}
            size={16}
            textStyle={{ fontFamily: fonts.pixel, fontSize: 17, lineHeight: 20 }}
          >
            {showFilters ? 'FİLTRELERİ GİZLE' : `FİLTRELER${activeCount ? ` (${activeCount})` : ''}`}
          </IconText>
        </Pressable>
      ) : null}

      {isWide || showFilters ? (
        <View style={{ gap: 18 }}>
        {origin ? (
          <View>
            <Label>Mesafe</Label>
            <Row style={{ flexWrap: 'wrap' }}>
              {RADII.map(([r, l]) => (
                <Chip key={l} label={l} active={radius === r} onPress={() => setRadius(r)} />
              ))}
            </Row>
          </View>
        ) : null}

        <View>
          <Label>Durum</Label>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip icon="clock" label="Şimdi açık" active={openNow} onPress={() => setOpenNow(!openNow)} />
          </Row>
        </View>

        {/* Sadece olumlu etiketler; hiçbir mekanda etiket yoksa başlık da gizlenir */}
        {usedTags.length > 0 ? (
          <View>
            <Label>Öğrencilere göre</Label>
            <Row style={{ flexWrap: 'wrap' }}>
              {usedTags.map((t) => (
                <Chip
                  key={t.key}
                  icon={t.icon}
                  label={t.label}
                  active={feat.includes(t.key)}
                  onPress={() => setFeat((f) => (f.includes(t.key) ? f.filter((x) => x !== t.key) : [...f, t.key]))}
                />
              ))}
            </Row>
          </View>
        ) : null}

        <View>
          <Label>Kategori</Label>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label="Tümü" active={!cat} onPress={() => setCat(null)} />
            {categories.map((c) => (
              <Chip key={c} label={CATEGORY_LABEL[c]} active={cat === c} onPress={() => setCat(cat === c ? null : c)} />
            ))}
          </Row>
        </View>

        <View>
          <Label>Sırala</Label>
          <Row style={{ flexWrap: 'wrap' }}>
            {SORTS.filter(([k]) => k !== 'yakin' || origin).map(([k, l]) => (
              <Chip key={k} label={l} active={sort === k} onPress={() => setSort(k)} />
            ))}
          </Row>
        </View>
        </View>
      ) : null}

      {filtersActive ? (
        <Pressable onPress={clearFilters}>
          <Small style={{ color: colors.link, fontWeight: '700' }}>Filtreleri temizle</Small>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <StudentPage hasTabBar>
      {/* Başlık */}
      <View style={{ marginBottom: 18 }}>
        <H1 style={{ fontSize: isWide ? 41 : 31 }}>
          {origin ? 'Yakınındaki uğrak yerleri' : 'İstanbul’daki uğrak yerleri'}
        </H1>
        <P style={{ color: colors.muted }}>
          Doğrulanmış öğrencilerin fiyat, ders çalışma, porsiyon ve ortam puanları.
        </P>
      </View>

      <AccessStrip />
      <LocationBar />

      {welcome ? (
        <Banner kind="ok" title={`Hoş geldin, ${profile?.display_name}!`}>
          <P style={{ fontSize: 14 }}>
            Öğrenci hesabın doğrulandı. Artık puan verebilir, kampanya kodu alabilirsin.
          </P>
          <Pressable onPress={() => setWelcome(false)}>
            <Small style={{ marginTop: 6, color: colors.link, fontWeight: '700' }}>Kapat</Small>
          </Pressable>
        </Banner>
      ) : null}

      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: isWide ? 28 : 18, alignItems: 'flex-start' }}>
        {/* Dar ekranda harita filtrelerin üstünde */}
        {!isWide ? map : null}

        {/* Sol: filtreler */}
        <View style={{ width: isWide ? 280 : '100%' }}>
          <Box bg={colors.paper}>{filters}</Box>
        </View>

        {/* Sağ: sonuçlar */}
        <View style={column(isWide, 1)}>
          {error ? <Banner kind="error" text={error} /> : null}
          {offlineAt ? <OfflineBanner at={offlineAt} onRetry={reload} /> : null}
          {!venues ? <Loading /> : null}

          {isWide ? map : null}

          {featured ? (
            <Box bg={colors.orange} style={{ marginBottom: 20 }} onPress={() => router.push(`/mekan/${featured.v.id}`)}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <View style={{ flexShrink: 1 }}>
                  <IconText
                    icon="star"
                    color={colors.ink}
                    textStyle={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, letterSpacing: 1 }}
                  >
                    ÖNE ÇIKAN KAMPANYA
                  </IconText>
                  <H2 raw style={{ marginTop: 4 }}>{featured.v.campaigns[0].discount_text}</H2>
                  <P style={{ fontSize: 14 }}>
                    {featured.v.campaigns[0].title} · {featured.v.name}
                  </P>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.paper, paddingHorizontal: 14, paddingVertical: 8 }}>
                  <Text style={{ fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>Kodu al</Text>
                  <Icon name="arrow-right" size={18} color={colors.ink} />
                </View>
              </Row>
            </Box>
          ) : null}

          {venues ? <WeeklyStrip venues={venues} origin={origin} /> : null}

          {venues && list.length === 0 ? (
            <Box bg={colors.paper}>
              <H3>Burada henüz mekan yok</H3>
              <P style={{ fontSize: 14, marginVertical: 6 }}>Mesafeyi büyüt ya da filtreleri temizle.</P>
              <Button small variant="secondary" title="Filtreleri temizle" style={{ alignSelf: 'flex-start' }} onPress={clearFilters} />
            </Box>
          ) : null}

          {list.length > 0 ? (
            <Small style={{ marginBottom: 10 }}>
              {list.length} mekan{origin ? ` · mesafeler: ${origin.label}` : ''}
            </Small>
          ) : null}

          {/* Kart ızgarası */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 }}>
            {list.map(({ v, d }) => (
              <View key={v.id} style={{ width: `${100 / Math.min(gridCols, 2)}%` as any, paddingHorizontal: 8, marginBottom: 14 }}>
                <VenueCard
                  v={v}
                  photoSlot={hasPhotos && gridCols >= 2}
                  distance={d}
                  favorite={favorites.includes(v.id)}
                  onPress={() => router.push(`/mekan/${v.id}`)}
                  onToggleFavorite={() => toggleFavorite(v.id)}
                />
              </View>
            ))}
          </View>
        </View>
      </View>
    </StudentPage>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.muted, letterSpacing: 1, marginBottom: 8 }}>
      {upper(String(children))}
    </Text>
  );
}
