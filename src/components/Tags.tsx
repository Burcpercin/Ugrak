import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { TAGS } from '@/lib/tags';
import { colors, fonts } from '@/theme';
import { Icon, type IconName } from './Icon';

/** Tek etiket çipi: ikon + ad (+ isteğe bağlı sayı). Tıklanmaz; sadece gösterir. */
export function TagPill({ tag, count }: { tag: string; count?: number }) {
  const t = TAGS.find((x) => x.key === tag);
  if (!t) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1.5,
        borderColor: colors.line,
        backgroundColor: colors.blueSoft,
        paddingHorizontal: 7,
        paddingVertical: 3,
      }}
    >
      <Icon name={t.icon as IconName} size={13} color={colors.ink} />
      <Text style={{ fontSize: 12, lineHeight: 15, color: colors.ink, fontWeight: '600' }}>
        {t.label}
        {count != null ? <Text style={{ color: colors.muted }}>{` · ${count}`}</Text> : null}
      </Text>
    </View>
  );
}

/** Etiket listesi, TAGS sırasıyla. counts verilirse sayılar da yazılır. */
export function TagList({
  tags,
  counts,
  style,
}: {
  tags: readonly string[];
  counts?: Record<string, number>;
  style?: StyleProp<ViewStyle>;
}) {
  if (tags.length === 0) return null;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, style]}>
      {tags.map((k) => (
        <TagPill key={k} tag={k} count={counts?.[k]} />
      ))}
    </View>
  );
}
