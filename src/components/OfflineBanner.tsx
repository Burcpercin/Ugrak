import React from 'react';
import { View } from 'react-native';
import { cacheTime } from '@/lib/offline';
import { colors } from '@/theme';
import { IconText } from './Icon';
import { Button } from './ui';

/** İnternet yokken gösterilen kayıtlı verinin uyarısı. */
export function OfflineBanner({ at, onRetry }: { at: string; onRetry?: () => void }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        borderWidth: 3,
        borderColor: colors.ink,
        backgroundColor: colors.yellow,
        padding: 10,
        marginBottom: 14,
      }}
    >
      <IconText icon="wifi-off" color={colors.ink} style={{ flex: 1, minWidth: 200 }} textStyle={{ fontSize: 13.5, lineHeight: 18 }}>
        {`Çevrimdışısın. ${cacheTime(at)} tarihli kayıtlı bilgiler gösteriliyor; kod alma ve yorum yazma internet gelince çalışır.`}
      </IconText>
      {onRetry ? <Button small variant="secondary" title="Tekrar dene" onPress={onRetry} /> : null}
    </View>
  );
}
