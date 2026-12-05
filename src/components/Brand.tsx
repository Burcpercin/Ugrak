import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { LIME, colors, fonts } from '@/theme';
import { Avatar } from './Avatar';
import { Badge, Row } from './ui';
import { isDemo } from '@/lib/api';
import { useLayout } from '@/lib/useLayout';

// U-fincan: "U" harfi aynı zamanda buharı tüten bir kahve fincanı.
// Uygulama ikonu da aynı ızgaradan üretildi (assets/*.png).
const CUP = [
  '.....s...s......',
  '......s...s.....',
  '.....s...s......',
  '................',
  '.XXXX....XXXX...',
  '.XWWX....XWWXXX.',
  '.XWWX....XWWX.X.',
  '.XWWX....XWWX.X.',
  '.XWWX....XWWXXX.',
  '.XWWXXXXXXWWX...',
  '.XWWWWWWWWWWX...',
  '..XWWWWWWWWX....',
  '...XXXXXXXX.....',
  '.XXXXXXXXXXXXX..',
];
// Kullanılan sütunlar 1..14 → 14x14 kare
const X0 = 1;
const N = 14;

/** Sadece fincan işareti (piksel). */
export function CupMark({ size = 32, onDark }: { size?: number; onDark?: boolean }) {
  // onDark: her temada koyu kalan yüzeyler (panel kenar çubuğu) için beyaz siluet
  const fill: Record<string, string> = onDark
    ? { X: '#FFFFFF', W: '#FFFFFF', s: 'rgba(255,255,255,0.55)' }
    : { X: colors.ink, W: colors.card, s: colors.muted };
  const rects: React.ReactNode[] = [];
  CUP.forEach((row, y) =>
    row.split('').forEach((ch, x) => {
      const c = fill[ch];
      if (c) rects.push(<Rect key={`${x}-${y}`} x={x - X0} y={y} width={1.04} height={1.04} fill={c} />);
    }),
  );
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${N} ${N}`}>
      {rects}
    </Svg>
  );
}

/** Logo: fincan + "uğrak" yazısı. size = yazı boyu. */
export function Logo({ size = 44, onDark }: { size?: number; onDark?: boolean }) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel="Uğrak"
      style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.28) }}
    >
      <CupMark size={Math.round(size * 1.15)} onDark={onDark} />
      <Text style={{ fontFamily: fonts.pixel, fontSize: size * 1.1, lineHeight: size * 1.2, color: onDark ? '#FFFFFF' : colors.ink, letterSpacing: 1 }}>
        u<Text style={{ color: onDark ? LIME : colors.link }}>ğ</Text>rak
      </Text>
    </View>
  );
}

export function Hero() {
  const { isWide } = useLayout();
  if (isWide) return null; // geniş ekranda tanıtım paneli (AuthLayout) gösteriliyor
  return (
    <View style={{ alignItems: 'center', marginTop: 16, marginBottom: 20 }}>
      <Row style={{ gap: 10, marginBottom: 12, alignItems: 'flex-end' }}>
        <Avatar size={40} config={{ skin: 0, hairStyle: 'uzun', hairColor: 1, shirt: 1, glasses: false }} />
        <Avatar size={52} config={{ skin: 2, hairStyle: 'kisa', hairColor: 0, shirt: 0, glasses: true }} />
        <Avatar size={40} config={{ skin: 1, hairStyle: 'bere', hairColor: 2, shirt: 2, glasses: false }} />
      </Row>
      <Logo />
      <Text style={{ fontFamily: fonts.pixelRegular, fontSize: 19, color: colors.muted, marginTop: 4, textAlign: 'center' }}>
        İstanbul’da öğrencinin uğrak yerleri
      </Text>
      {isDemo ? (
        <View style={{ marginTop: 10 }}>
          <Badge text="DEMO MODU" />
        </View>
      ) : null}
    </View>
  );
}
