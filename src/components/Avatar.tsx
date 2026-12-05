import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { AvatarConfig } from '@/lib/types';
import { AVATAR_INK, avatarBg, avatarPalette, normalizeAvatar } from '@/lib/avatar';
import { ART_H, ART_W, buildGrid } from '@/lib/avatarArt';
import { colors } from '@/theme';

// Ekranlar eskiden seçenekleri buradan alıyordu; aynı adlarla dışa açık kalsın.
export * from '@/lib/avatar';

// Pixel karakter (V3): çizim src/lib/avatarArt.ts (24x26 ızgara), renkler
// src/lib/avatar.ts (avatarPalette). Her piksel bir SVG kare; web, iOS ve Android'de
// aynı görünür. Dış çizgi temadan bağımsız koyu renktir (koyu temada da düzgün).
// Eski karakterler aynı alanlarla çizilir; yeni alanlar yoksa varsayılan kullanılır.

export function Avatar({
  config,
  size = 64,
  framed = false,
  bg,
}: {
  config: AvatarConfig | null | undefined;
  size?: number;
  framed?: boolean;
  /** Çerçeve rengi; karakterin kendi arka plan rengi seçiliyse o kullanılır. */
  bg?: string;
}) {
  const key = JSON.stringify(config ?? null);
  const cfg = useMemo(() => normalizeAvatar(config), [key]);
  const rects = useMemo(() => {
    const grid = buildGrid(cfg);
    const pal = avatarPalette(cfg);
    const out: React.ReactElement[] = [];
    // Aynı renkteki yan yana pikselleri tek dikdörtgende birleştir (çok daha az SVG öğesi)
    grid.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === '.') {
          x++;
          continue;
        }
        const fill = pal[ch] ?? AVATAR_INK;
        let end = x + 1;
        while (end < row.length && row[end] !== '.' && (pal[row[end]] ?? AVATAR_INK) === fill) end++;
        out.push(<Rect key={`${x}-${y}`} x={x} y={y} width={end - x + 0.08} height={1.08} fill={fill} />);
        x = end;
      }
    });
    return out;
  }, [cfg]);

  const svg = (
    <Svg width={size} height={(size * ART_H) / ART_W} viewBox={`0 0 ${ART_W} ${ART_H}`}>
      {rects}
    </Svg>
  );
  if (!framed) return svg;
  return (
    <View
      style={{
        borderWidth: 3,
        borderColor: colors.ink,
        backgroundColor: avatarBg(cfg) ?? bg ?? colors.blueSoft,
        paddingTop: size * 0.08,
        paddingHorizontal: size * 0.04,
        alignItems: 'center',
        justifyContent: 'flex-end',
        alignSelf: 'flex-start',
        overflow: 'hidden',
      }}
    >
      {svg}
    </View>
  );
}
