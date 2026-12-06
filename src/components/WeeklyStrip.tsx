import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import type { VenueListItem, WeeklyVenue } from '@/lib/types';
import { distanceMeters, formatDistance } from '@/lib/universities';
import { CATEGORY_LABEL, colors, fonts } from '@/theme';
import { t, tr } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Box, Row, ScoreTile, Small } from './ui';
import { useLayout } from '@/lib/useLayout';

/** Kampüse "yakın" sayılan mesafe: bu çevredeki mekanlar sıralanır. */
export const WEEKLY_RADIUS_M = 5000;

/**
 * "Bu hafta en çok uğranan": son 7 günde en çok yorum alan / kodu alınan 5 mekan.
 * Konum seçiliyse sadece 5 km içindekiler (kampüse özel). Veri yoksa hiç görünmez.
 */
export function WeeklyStrip({
  venues,
  origin,
}: {
  venues: VenueListItem[];
  origin: { lat: number; lng: number; label: string } | null;
}) {
  const router = useRouter();
  const { width } = useLayout();
  const isWide = width >= 700;
  const [rows, setRows] = useState<WeeklyVenue[] | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .weeklyVenues()
      .then((r) => alive && setRows(r))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, []);

  const top = useMemo(() => {
    if (!rows) return [];
    const byId = new Map(venues.map((v) => [v.id, v]));
    return rows
      .map((r) => ({ r, v: byId.get(r.venue_id) }))
      .filter((x): x is { r: WeeklyVenue; v: VenueListItem } => !!x.v)
      .filter(({ v }) => !origin || distanceMeters(origin.lat, origin.lng, v.lat, v.lng) <= WEEKLY_RADIUS_M)
      .sort((a, b) => b.r.score - a.r.score || (b.v.stats.avg_overall ?? 0) - (a.v.stats.avg_overall ?? 0))
      .slice(0, 5);
  }, [rows, venues, origin]);

  if (top.length === 0) return null;
  return (
    <Box style={{ marginBottom: 20 }} padded={false}>
      <View accessibilityLabel={tr('Bu hafta en çok uğranan mekanlar')}>
        {/* Başlık */}
        <Row style={{ padding: 14, paddingBottom: 10, gap: 10, alignItems: 'flex-start' }}>
          <View style={{ width: 34, height: 34, backgroundColor: colors.orange, borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="flame" size={18} color={colors.ink} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: fonts.pixel, fontSize: 21, lineHeight: 22, color: colors.ink }}>Bu hafta en çok uğranan</Text>
            <Small>
              Son 7 gündeki yorum ve kampanya kodu sayısına göre{origin ? ` · ${origin.label} çevresi (5 km)` : ' · İstanbul geneli'}
            </Small>
          </View>
        </Row>
        {/* Sıralama listesi */}
        {top.map(({ r, v }, i) => {
          const dist = origin ? distanceMeters(origin.lat, origin.lng, v.lat, v.lng) : null;
          const meta = [CATEGORY_LABEL[v.category] ?? v.category, v.district, dist != null ? formatDistance(dist) : null]
            .filter(Boolean)
            .join(' · ');
          return (
            <Pressable
              key={v.id}
              onPress={() => router.push(`/mekan/${v.id}`)}
              accessibilityRole="link"
              accessibilityLabel={`${i + 1}. ${v.name}, bu hafta ${r.reviews_7d} yorum, ${r.codes_7d} kampanya kodu`}
              style={({ hovered, pressed }: any) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderTopWidth: 1,
                borderColor: colors.divider,
                backgroundColor: hovered || pressed ? colors.paper : 'transparent',
              })}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  backgroundColor: i === 0 ? colors.orange : i < 3 ? colors.blueSoft : colors.paper,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: fonts.pixel, fontSize: 20, lineHeight: 22, color: colors.ink }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text raw numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>
                  {v.name}
                </Text>
                <Small numberOfLines={1}>{meta}</Small>
              </View>
              <Row style={{ gap: 12 }}>
                <Stat icon="message-square" n={r.reviews_7d} label={isWide ? t('{0} yorum', r.reviews_7d).replace(String(r.reviews_7d), '').trim() : ''} />
                <Stat icon="ticket" n={r.codes_7d} label={isWide ? t('{0} kod', r.codes_7d).replace(String(r.codes_7d), '').trim() : ''} />
              </Row>
              <ScoreTile value={v.stats.avg_overall} size={34} />
              {isWide ? <Icon name="chevron-right" size={16} color={colors.muted} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Box>
  );
}

function Stat({ icon, n, label }: { icon: IconName; n: number; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={icon} size={14} color={colors.muted} />
      <Text style={{ fontSize: 13, color: colors.ink, fontWeight: '700' }}>{n}</Text>
      {label ? <Text style={{ fontSize: 13, color: colors.muted }}>{label}</Text> : null}
    </View>
  );
}
