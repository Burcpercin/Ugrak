import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { AvatarConfig, HairStyle, TopStyle } from '@/lib/types';
import { AVATAR_BGS, HAIR_COLORS, SHIRTS, SKINS, normalizeAvatar } from '@/lib/avatar';
import { colors } from '@/theme';

// Ekranlar eskiden seçenekleri buradan alıyordu; aynı adlarla dışa açık kalsın.
export * from '@/lib/avatar';

// Pixel karakter (V2). 16x18 piksellik büst. Katmanlar sırayla çizilir:
// gövde/kıyafet → yüz (göz, ağız, çil, sakal) → saç → saçın arkada kalan
// kısmı (sadece boş piksellere) → gözlük → aksesuar. Her piksel bir SVG
// kare; web, iOS ve Android'de aynı görünür. Eski (V1) karakterler aynı
// görünür: yeni alanlar yoksa varsayılan kullanılır.

// O: dış hat, E: göz/koyu çizgi, S: ten, s: ten gölgesi (çil), M: ağız,
// H/h: saç (açık/koyu), B: sakal, T/t: kıyafet (açık/koyu), C/c: bere-kep,
// W: beyaz (ip, şerit, yaka), G: gözlük çerçevesi, L: güneş gözlüğü camı,
// P: kulaklık, Y: küpe, F: atkı, .: boş
const W = 16;
const HGT = 18;
const BASE = [
  '................',
  '................',
  '................',
  '.....OOOOOO.....',
  '....OSSSSSSO....',
  '...OSSSSSSSSO...',
  '...OSSSSSSSSO...',
  '...OSSSSSSSSO...',
  '...OSSESSESSO...',
  '...OSSSSSSSSO...',
  '...OSSSMMSSSO...',
  '....OSSSSSSO....',
  '.....OOSSOO.....',
  '...OOTTSSTTOO...',
  '..OTTTTTTTTTTO..',
  '..OTTTTTTTTTTO..',
  '..OTTTTTTTTTTO..',
  '..OOOOOOOOOOOO..',
];
const KISA = ['.....OOOOOO.....', '....OHHHHHHO....', '...OHHHHHHHHO...', '...OHHHHHHHHO...', '...OHSSSSSSHO...'];

type Layer = [start: number, rows: string[]];
const HAIR: Record<Exclude<HairStyle, 'uzun'>, Layer[]> = {
  kisa: [[2, KISA]],
  cokkisa: [[3, ['.....OOOOOO.....', '....OHHHHHHO....', '...OHHSSSSHHO...']]],
  yanayrik: [[2, ['.....OOOOOO.....', '....OHHHhHHO....', '...OHHHHhHHHO...', '...OHHHHHHHHO...', '...OHHHHHSSHO...', '...OHHSSSSSSO...']]],
  bere: [[2, KISA], [2, ['....OOOOOOOO....', '...OCCCCCCCCO...', '..OCCCCCCCCCCO..', '..OOOOOOOOOOOO..']]],
  kep: [[2, KISA], [1, ['.....OOOOOO.....', '....OCCCCCCO....', '...OCCCCcCCCO...', '...OCCCCCCCCO...', 'OCCCCCCCCCCCO...', 'OOO.............']]],
  kivircik: [[0, [
    '.....OOOOOO.....',
    '...OOHHHHHHOO...',
    '..OHHHhHHhHHHO..',
    '.OHHhHHHHHHhHHO.',
    '.OHHHHHhHHHHHHO.',
    '.OHhHHHHHHHHhHO.',
    '.OHHH......HHHO.',
    '.OHH........HHO.',
    '..OH........HO..',
    '..OO........OO..',
  ]]],
  atkuyrugu: [[2, KISA]],
  topuz: [[2, KISA], [0, ['......OOOO......', '.....OHhHHO.....']]],
};
// Başın arkasında kalan saç: sadece boş piksellere çizilir
const HAIR_BACK: Partial<Record<HairStyle, Layer[]>> = {
  atkuyrugu: [[4, ['.............OO.', '............OHHO', '............OhHO', '.............OHO', '.............OHO', '..............O.']]],
};
const TOPS: Partial<Record<TopStyle, Layer>> = {
  kapusonlu: [12, ['....OTTSSTTO....', '...OTTTSSTTTO...', '..OTTTWTTWTTTO..', '..OTTTWTTWTTTO..', '..OTttttttttTO..']],
  gomlek: [12, ['.....OOSSOO.....', '...OOWWSSWWOO...', '..OTTTTtWTTTTO..', '..OTTTTtTTTTTO..', '..OTTTTtWTTTTO..']],
  kazak: [12, ['.....OTTTTO.....', '...OOTTTTTTOO...', '..OTTTTTTTTTTO..', '..OTTTTTTTTTTO..', '..OtTtTtTtTtTO..']],
  cizgili: [14, ['..OWWWWWWWWWWO..', '..OTTTTTTTTTTO..', '..OWWWWWWWWWWO..']],
};

function paint(g: string[][], [start, rows]: Layer, onlyEmpty = false) {
  rows.forEach((r, i) => {
    const y = start + i;
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      if (ch === '.') continue;
      if (onlyEmpty && g[y][x] !== '.') continue;
      g[y][x] = ch;
    }
  });
}
const put = (g: string[][], ch: string, pts: [number, number][]) => pts.forEach(([x, y]) => (g[y][x] = ch));

function buildGrid(c: AvatarConfig): string[][] {
  const g = BASE.map((r) => r.split(''));

  // Kıyafet
  const top = c.top ? TOPS[c.top] : undefined;
  if (top) paint(g, top);

  // Yüz
  if (c.eyes === 'mutlu') {
    put(g, 'S', [[6, 8], [9, 8]]);
    put(g, 'E', [[5, 8], [6, 7], [7, 8], [8, 8], [9, 7], [10, 8]]);
  } else if (c.eyes === 'kirpma') {
    put(g, 'E', [[9, 8], [10, 8]]);
  }
  if (c.mouth === 'genis') put(g, 'M', [[6, 10], [7, 10], [8, 10], [9, 10], [7, 11], [8, 11]]);
  else if (c.mouth === 'duz') put(g, 'E', [[7, 10], [8, 10]]);
  else if (c.mouth === 'saskin') put(g, 'E', [[7, 9], [8, 9], [7, 10], [8, 10]]);
  if (c.freckles) put(g, 's', [[4, 9], [5, 9], [10, 9], [11, 9]]);
  if (c.beard === 'biyik') put(g, 'B', [[6, 9], [7, 9], [8, 9], [9, 9]]);
  else if (c.beard === 'sakal') {
    put(g, 'B', [[4, 9], [11, 9], [4, 10], [5, 10], [10, 10], [11, 10], [7, 12], [8, 12]]);
    for (let x = 5; x <= 10; x++) g[11][x] = 'B';
  } else if (c.beard === 'keci') put(g, 'B', [[7, 11], [8, 11], [7, 12], [8, 12]]);

  // Saç
  if (c.hairStyle === 'uzun') {
    paint(g, [2, KISA]);
    for (let y = 5; y <= 13; y++) {
      g[y][2] = 'H';
      g[y][13] = 'H';
      if (g[y][1] === '.') g[y][1] = 'O';
      if (g[y][14] === '.') g[y][14] = 'O';
    }
    put(g, 'O', [[2, 4], [13, 4]]);
    put(g, 'H', [[3, 13], [12, 13]]);
  } else {
    for (const l of HAIR[c.hairStyle] ?? HAIR.kisa) paint(g, l);
  }
  for (const l of HAIR_BACK[c.hairStyle] ?? []) paint(g, l, true);

  // Gözlük
  if (c.glassesType === 'kare') {
    paint(g, [8, ['...OSGEGGEGSO...']]);
    put(g, 'G', [[5, 7], [7, 7], [8, 7], [10, 7]]);
  } else if (c.glassesType === 'yuvarlak') {
    put(g, 'G', [[6, 7], [9, 7], [6, 9], [9, 9], [5, 8], [7, 8], [8, 8], [10, 8]]);
  } else if (c.glassesType === 'gunes') {
    paint(g, [7, ['....GGGGGGGG....', '....GLLGGLLG....', '.....GG..GG.....']]);
  }

  // Aksesuar
  if (c.scarf) paint(g, [12, ['.....OFFFFO.....', '...OOFFFFFFOO...', '.........FF.....', '.........FO.....']]);
  if (c.earring) put(g, 'Y', [[3, 10], [12, 10]]);
  if (c.headphones) {
    paint(g, [1, ['.....PPPPPP.....', '....P......P....', '...P........P...']]);
    put(g, 'P', [[2, 4], [2, 5], [2, 6], [13, 4], [13, 5], [13, 6], [3, 8], [12, 8]]);
    for (const y of [7, 8, 9]) put(g, 'P', [[1, y], [2, y], [13, y], [14, y]]);
  }
  return g;
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v + amt));
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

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
    const hair = HAIR_COLORS[cfg.hairColor];
    const skin = SKINS[cfg.skin];
    const shirt = SHIRTS[cfg.shirt];
    const pal: Record<string, string> = {
      O: colors.ink,
      E: colors.ink,
      G: colors.ink,
      M: '#A9463E',
      H: hair,
      h: shade(hair, -35),
      B: shade(hair, -20),
      S: skin,
      s: shade(skin, -45),
      T: shirt,
      t: shade(shirt, -35),
      C: shade(shirt, -40),
      c: shade(shirt, 10),
      W: '#FFFFFF',
      L: '#2B2B33',
      P: '#3A4252',
      Y: '#F2C14E',
      F: shirt === '#D9443A' ? '#F2C14E' : '#D9443A',
    };
    const out: React.ReactElement[] = [];
    grid.forEach((row, y) =>
      row.forEach((ch, x) => {
        if (ch === '.') return;
        out.push(<Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={pal[ch] ?? colors.ink} />);
      }),
    );
    return out;
  }, [cfg]);

  const svg = (
    <Svg width={size} height={(size * HGT) / W} viewBox={`0 0 ${W} ${HGT}`}>
      {rects}
    </Svg>
  );
  if (!framed) return svg;
  return (
    <View
      style={{
        borderWidth: 3,
        borderColor: colors.ink,
        backgroundColor: cfg.bg !== undefined ? AVATAR_BGS[cfg.bg] : bg ?? colors.blueSoft,
        padding: size * 0.1,
        alignItems: 'center',
        justifyContent: 'flex-end',
        alignSelf: 'flex-start',
      }}
    >
      {svg}
    </View>
  );
}

// ---------------------------------------------------------------------
// Sekme çubuğu için küçük pixel ikonlar (7x7)
// ---------------------------------------------------------------------

const ICONS: Record<string, string[]> = {
  kesfet: ['..XXX..', '.X...X.', 'X..X..X', 'X.XXX.X', 'X..X..X', '.X...X.', '..XXX..'],
  kampanya: ['XXXXXXX', 'X.....X', 'X.X.X.X', '.......', 'X.X.X.X', 'X.....X', 'XXXXXXX'],
  profil: ['..XXX..', '.XXXXX.', '.XXXXX.', '..XXX..', '.......', 'XXXXXXX', 'XXXXXXX'],
};

export function PixelIcon({ name, color, size = 22 }: { name: keyof typeof ICONS | string; color: string; size?: number }) {
  const map = ICONS[name] ?? ICONS.kesfet;
  return (
    <Svg width={size} height={size} viewBox="0 0 7 7">
      {map.flatMap((row, y) =>
        row.split('').map((ch, x) =>
          ch === 'X' ? <Rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={color} /> : null,
        ),
      )}
    </Svg>
  );
}
