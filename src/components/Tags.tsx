import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/native';
import { TAGS, topTags } from '@/lib/tags';
import { colors, fonts } from '@/theme';
import { Icon, type IconName } from './Icon';

/** Tek etiket çipi: ikon + ad (+ isteğe bağlı sayı). Tıklanmaz; sadece gösterir. */
export function TagPill({ tag, count }: { tag: string; count?: number }) {
  const t = TAGS.find((x) => x.key === tag);
  if (!t) return null;
  const neg = t.kind === 'neg';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1.5,
        borderColor: neg ? colors.red : colors.line,
        backgroundColor: neg ? colors.redSoft : colors.blueSoft,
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

/**
 * Mekanın etiket özeti: artılar ve eksiler ayrı gruplarda, sayılarıyla.
 * Hiç etiket yoksa hiçbir şey çizmez.
 */
export function TagSummary({ counts, limit = 9 }: { counts: Record<string, number> | null | undefined; limit?: number }) {
  const pos = topTags(counts, limit, 'pos');
  const neg = topTags(counts, limit, 'neg');
  if (pos.length === 0 && neg.length === 0) return null;
  const group = (title: string, items: [string, number][]) =>
    items.length > 0 ? (
      <View style={{ marginBottom: 8 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 4, letterSpacing: 0.5 }}>{title}</Text>
        <TagList tags={items.map(([k]) => k)} counts={Object.fromEntries(items)} />
      </View>
    ) : null;
  return (
    <View>
      {group('ARTILAR', pos)}
      {group('EKSİLER', neg)}
    </View>
  );
}
