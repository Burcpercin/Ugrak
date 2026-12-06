import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/native';
import { useFocusEffect } from 'expo-router';
import { api } from '@/lib/api';
import { badgeProgress } from '@/lib/badges';
import type { BadgeStats } from '@/lib/types';
import { colors, fonts } from '@/theme';
import { Icon, IconTitle } from './Icon';
import { Box, Small } from './ui';

/** Profil: rozet vitrini. Kazanılanlar renkli, diğerleri gri ve ilerlemesiyle. */
export function BadgeShelf() {
  const [stats, setStats] = useState<BadgeStats | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      api
        .myBadgeStats()
        .then((s) => alive && setStats(s))
        .catch(() => alive && setStats(null));
      return () => {
        alive = false;
      };
    }, []),
  );
  const list = badgeProgress(stats);
  const earned = list.filter((b) => b.earned).length;

  return (
    <Box>
      <IconTitle icon="trophy" size={18} style={{ marginBottom: 4 }}>
        {`Rozetlerim (${earned}/${list.length})`}
      </IconTitle>
      <Small style={{ marginBottom: 12 }}>Yorum yazdıkça, kod kullandıkça açılır. Rozetlerini sadece sen görürsün.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {list.map((b) => (
          <View
            key={b.key}
            accessible
            accessibilityLabel={`${b.label}: ${b.earned ? 'kazanıldı' : `${b.have}/${b.goal}, ${b.hint}`}`}
            style={{
              flexGrow: 1,
              flexBasis: 92,
              maxWidth: 160,
              alignItems: 'center',
              padding: 8,
              borderWidth: 3,
              borderColor: b.earned ? colors.ink : colors.line,
              backgroundColor: b.earned ? colors.orangeSoft : colors.paper,
              opacity: b.earned ? 1 : 0.75,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderWidth: 3,
                borderColor: colors.ink,
                backgroundColor: b.earned ? colors.orange : colors.grey,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 6,
              }}
            >
              <Icon name={b.earned ? b.icon : 'lock'} size={22} color={colors.ink} />
            </View>
            <Text numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.ink }}>
              {b.label}
            </Text>
            <Text style={{ fontSize: 11, lineHeight: 14, color: colors.muted, textAlign: 'center', marginTop: 2 }}>
              {b.earned ? 'Kazanıldı' : `${b.have}/${b.goal} · ${b.hint}`}
            </Text>
          </View>
        ))}
      </View>
    </Box>
  );
}
