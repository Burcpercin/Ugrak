import React from 'react';
import { Platform, View } from 'react-native';
import { usePrefs, type ThemePref } from '@/lib/themePref';
import { colors } from '@/theme';
import { Checkbox } from './Checkbox';
import { IconTitle } from './Icon';
import { Box, Chip, Small } from './ui';
import { LangSwitch } from './LangSwitch';

const THEMES: [ThemePref, string, 'sun' | 'moon' | 'sparkles'][] = [
  ['acik', 'Açık tema', 'sun'],
  ['koyu', 'Koyu', 'moon'],
  ['sistem', 'Cihaza göre', 'sparkles'],
];

/** Profil: görünüm tercihleri (sadece bu cihazda saklanır). */
export function AppearanceSettings() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <Box bg={colors.paper}>
      <IconTitle icon="type" size={18} style={{ marginBottom: 8 }}>
        Görünüm
      </IconTitle>
      <Small style={{ color: colors.ink, marginBottom: 6 }}>Tema</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {THEMES.map(([k, label, icon]) => (
          <Chip key={k} icon={icon} label={label} active={prefs.theme === k} onPress={() => void setPrefs({ theme: k })} />
        ))}
      </View>
      <Small style={{ color: colors.ink, marginTop: 8, marginBottom: 6 }}>Dil / Language</Small>
      <View style={{ flexDirection: 'row' }}>
        <LangSwitch />
      </View>
      {Platform.OS === 'web' ? (
        <View style={{ marginTop: 6 }}>
          <Checkbox checked={prefs.bigText} onChange={(v) => void setPrefs({ bigText: v })}>
            Büyük yazı (sayfayı %15 büyütür)
          </Checkbox>
        </View>
      ) : (
        <Small style={{ marginTop: 4 }}>Yazı boyutu için telefonunun ayarlarındaki yazı boyutu uygulamada da geçerlidir.</Small>
      )}
      <Small style={{ marginTop: 6 }}>Bu tercihler sadece bu cihazda saklanır.</Small>
    </Box>
  );
}
