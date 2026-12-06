import React from 'react';
import { Image, View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import type { VenueListItem } from '@/lib/types';
import { formatDistance } from '@/lib/universities';
import { CATEGORY_LABEL, CRITERIA, colors, fonts } from '@/theme';
import { topTags } from '@/lib/tags';
import { OpenBadge } from './Hours';
import { Icon, IconText } from './Icon';
import { TagList } from './Tags';
import { openDirections } from '@/lib/directions';
import { Box, H3, ScoreBar, ScoreTile, Small } from './ui';
import { PhotoPlaceholder } from './Photos';

export function priceText(level: number) {
  return '₺'.repeat(level);
}

/**
 * Keşfet ızgarasındaki mekan kartı. Düzen her kartta aynı:
 * (fotoğraf) → başlık satırı → durum satırı → etiketler → puan çubukları → (kampanya şeridi, en altta).
 * Kart bulunduğu hücrenin boyunu kaplar; yan yana kartlar aynı yükseklikte durur.
 */
export function VenueCard({
  v,
  distance,
  favorite,
  onPress,
  onToggleFavorite,
  photoSlot = false,
}: {
  v: VenueListItem;
  /** Listede fotoğraflı mekan varsa fotoğrafsız kartlar da aynı yükseklikte bir kapak alanı gösterir. */
  photoSlot?: boolean;
  distance: number | null;
  favorite: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
}) {
  const statKey = (k: string) => (v.stats as any)[`avg_${k}`] as number | null;
  const tags = topTags(v.stats.tag_counts, 3, 'pos').map(([k]) => k);
  const meta = [
    CATEGORY_LABEL[v.category] ?? v.category,
    v.district,
    priceText(v.price_level),
    distance != null ? formatDistance(distance) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const campaign = v.campaigns[0];

  return (
    <Box fill padded={false} onPress={onPress} accessibilityLabel={`${v.name} detayını aç`}>
      {v.photos && v.photos.length > 0 ? (
        <Image
          source={{ uri: v.photos[0].url }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          style={{ height: 140, borderBottomWidth: 3, borderColor: colors.ink, backgroundColor: colors.grey }}
        />
      ) : photoSlot ? (
        <View style={{ borderBottomWidth: 3, borderColor: colors.ink }}>
          <PhotoPlaceholder category={v.category} height={140} caption={false} />
        </View>
      ) : null}

      <View style={{ padding: 14, flexGrow: 1 }}>
        {/* Başlık satırı: puan · ad + bilgi · favori */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <ScoreTile value={v.stats.avg_overall} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <H3 raw numberOfLines={1}>{v.name}</H3>
            <Small numberOfLines={1} style={{ marginTop: 2 }}>
              {meta}
            </Small>
          </View>
          {/* Yol tarifi: Google Maps'i açar (sadece mekanın konumu gider) */}
          <Pressable
            onPress={() => void openDirections(v.lat, v.lng, distance)}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel={`${v.name} için yol tarifi`}
            accessibilityHint="Google Maps'te açılır"
            {...({ title: 'Yol tarifi (Google Maps)' } as object)}
            style={{ paddingTop: 2 }}
          >
            <Icon name="navigation" size={21} color={colors.link} />
          </Pressable>
          <Pressable
            onPress={onToggleFavorite}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            style={{ paddingTop: 2 }}
          >
            <Icon
              name="heart"
              size={22}
              color={favorite ? colors.red : colors.muted}
              fill={favorite ? colors.red : undefined}
            />
          </Pressable>
        </View>

        {/* Durum satırı: açık/kapalı · yorum sayısı */}
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          <OpenBadge hours={v.hours} />
          <IconText icon="message-square">
            {v.stats.review_count > 0 ? `${v.stats.review_count} öğrenci yorumu` : 'Yeni mekan'}
          </IconText>
        </View>

        {tags.length > 0 ? <TagList tags={tags} style={{ marginTop: 10 }} /> : null}

        {v.stats.review_count > 0 ? (
          <View style={{ marginTop: 12 }}>
            {CRITERIA.map((c) => (
              <ScoreBar key={c.key} compact label={c.label} value={statKey(c.key)} />
            ))}
          </View>
        ) : (
          // Puan yokken boş çubuklar yerine davet kutusu (puan çubuklarıyla aynı yükseklikte)
          <View
            style={{
              marginTop: 12,
              minHeight: 88,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: colors.muted,
              backgroundColor: colors.paper,
              alignItems: 'center',
              justifyContent: 'center',
              padding: 12,
              gap: 4,
            }}
          >
            <Icon name="star" size={20} color={colors.muted} />
            <Text style={{ fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>Henüz puan yok</Text>
            <Small style={{ textAlign: 'center' }}>İlk puanı veren sen ol: fiyat, ders, porsiyon, ortam.</Small>
          </View>
        )}
      </View>

      {/* Kampanya şeridi kartın en altına yapışır; yoksa boşluk kalır, kart boyu yine eşit olur. */}
      {campaign ? (
        <View
          style={{
            marginTop: 'auto',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.orange,
            borderTopWidth: 3,
            borderColor: colors.ink,
            paddingHorizontal: 14,
            paddingVertical: 8,
          }}
        >
          <Icon name="ticket" size={16} color={colors.ink} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.pixel, fontSize: 15, color: colors.ink }}>
            {`KAMPANYA · ${campaign.discount_text}`}
          </Text>
          <Icon name="arrow-right" size={16} color={colors.ink} />
        </View>
      ) : null}
    </Box>
  );
}
