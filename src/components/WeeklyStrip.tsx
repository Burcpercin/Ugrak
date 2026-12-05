import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import type { VenueListItem, WeeklyVenue } from '@/lib/types';
import { distanceMeters } from '@/lib/universities';
import { colors, fonts } from '@/theme';
import { Icon, IconText } from './Icon';
import { Small } from './ui';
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
  const isWide = width >= 1100;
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
    <View style={{ marginBottom: 20 }} accessibilityLabel="Bu hafta en çok uğranan mekanlar">
      <IconText
        icon="flame"
        color={colors.ink}
        iconColor={colors.orange}
        size={16}
        textStyle={{ fontFamily: fonts.pixel, fontSize: 17, lineHeight: 20, letterSpacing: 1 }}
      >
        BU HAFTA EN ÇOK UĞRANAN
      </IconText>
      <Small style={{ marginBottom: 8 }}>
        Son 7 günün yorum ve kampanya kodu sayısına göre{origin ? ` · ${origin.label} çevresi (5 km)` : ''}
      </Small>
      {/* Masaüstünde satıra sığar (kesik kart görünmez); telefonda yana kayar */}
      <Wrap wide={isWide}>
        {top.map(({ r, v }, i) => (
          <Pressable
            key={v.id}
            onPress={() => router.push(`/mekan/${v.id}`)}
            accessibilityRole="link"
            accessibilityLabel={`${i + 1}. ${v.name}, bu hafta ${r.reviews_7d} yorum, ${r.codes_7d} kod`}
            style={{
              ...(isWide ? { flex: 1, minWidth: 0 } : { width: 200 }),
              flexDirection: 'row',
              gap: 10,
              alignItems: 'center',
              backgroundColor: i === 0 ? colors.orangeSoft : colors.card,
              borderWidth: 3,
              borderColor: colors.ink,
              padding: 10,
              marginRight: 4,
              marginBottom: 4,
              shadowColor: colors.ink,
              shadowOffset: { width: 4, height: 4 },
              shadowOpacity: 1,
              shadowRadius: 0,
              elevation: 0,
            }}
          >
            <Text style={{ fontFamily: fonts.pixel, fontSize: 30, color: i === 0 ? colors.orange : colors.ink, width: 24 }}>{i + 1}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink }}>
                {v.name}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Icon name="message-square" size={12} color={colors.muted} />
                  <Text style={{ fontSize: 12, color: colors.muted }}>{r.reviews_7d}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Icon name="ticket" size={12} color={colors.muted} />
                  <Text style={{ fontSize: 12, color: colors.muted }}>{r.codes_7d}</Text>
                </View>
              </View>
            </View>
          </Pressable>
        ))}
      </Wrap>
    </View>
  );
}

function Wrap({ wide, children }: { wide: boolean; children: React.ReactNode }) {
  if (wide) return <View style={{ flexDirection: 'row', gap: 12, paddingBottom: 6 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 10, paddingBottom: 6 }}>
      {children}
    </ScrollView>
  );
}
