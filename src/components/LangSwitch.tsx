import React from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { usePrefs } from '@/lib/themePref';
import { tr, type Lang } from '@/i18n';
import { colors, fonts } from '@/theme';

const LANGS: { key: Lang; label: string; name: string }[] = [
  { key: 'tr', label: 'TR', name: 'Türkçe' },
  { key: 'en', label: 'EN', name: 'English' },
];

/**
 * Dil seçici (TR / EN). Seçim sadece bu cihazda saklanır.
 * `onDark`: koyu zeminde (panel kenar çubuğu) kullanılırken.
 */
export function LangSwitch({
  onDark = false,
  size = 'md',
  align = 'flex-start',
}: {
  onDark?: boolean;
  size?: 'sm' | 'md';
  /** Sütun içinde nereye yaslanacağı (genişliği doldurmasın diye) */
  align?: 'flex-start' | 'flex-end' | 'center';
}) {
  const { prefs, setPrefs } = usePrefs();
  const ink = onDark ? '#FFFFFF' : colors.ink;
  const fs = size === 'sm' ? 14 : 16;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={tr('Dil')}
      style={{ flexDirection: 'row', alignSelf: align, borderWidth: 2, borderColor: ink }}
    >
      {LANGS.map((l, i) => {
        const on = prefs.lang === l.key;
        return (
          <Pressable
            key={l.key}
            onPress={() => {
              if (!on) void setPrefs({ lang: l.key });
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={l.name}
            hitSlop={4}
            style={({ hovered }: any) => ({
              paddingHorizontal: size === 'sm' ? 6 : 8,
              paddingVertical: size === 'sm' ? 1 : 3,
              backgroundColor: on ? (onDark ? '#C6F432' : colors.ink) : hovered ? (onDark ? 'rgba(255,255,255,0.12)' : colors.orangeSoft) : 'transparent',
              borderLeftWidth: i > 0 ? 2 : 0,
              borderColor: ink,
            })}
          >
            <Text raw style={{ fontFamily: fonts.pixel, fontSize: fs, color: on ? (onDark ? '#14182B' : colors.bg) : ink }}>
              {l.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
