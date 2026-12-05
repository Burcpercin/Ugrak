// Pixel karakter çizimi (V3): 24x26 piksellik büst. React'e bağlı değil; Avatar.tsx
// bu ızgarayı SVG karelere çevirir. Katmanlar sırayla boyanır:
// gövde/kıyafet → yüz (göz, kaş, ağız, allık, çil, sakal) → saç → arkada kalan saç
// (sadece boş piksellere) → gözlük → aksesuar.
//
// Harf anahtarı (renkler Avatar.tsx'te):
//   O dış hat · E koyu çizgi/göz bebeği · S ten · s ten gölgesi · z ten parlaklığı
//   K allık · w göz beyazı · I göz rengi (iris) · b kaş · M ağız · W beyaz
//   H saç · h saç gölgesi · j saç parlaklığı · B sakal
//   T kıyafet · t kıyafet gölgesi · C şapka · c şapka gölgesi
//   G gözlük çerçevesi · L cam · l cam parlaması · P kulaklık · p kulaklık gölgesi
//   Y küpe · F atkı · f atkı gölgesi · . boş
import type { AvatarConfig, HairStyle, TopStyle } from './types';

export const ART_W = 24;
export const ART_H = 26;

const BASE = [
  '........................',
  '........................',
  '........................',
  '........OOOOOOOO........',
  '......OOSSSSSSSSOO......',
  '.....OSSSSSSSSSSSSO.....',
  '.....OSSSSSSSSSSSSO.....',
  '.....OSSSSSSSSSSSSO.....',
  '.....OSbbbSSSSbbbSO.....',
  '.....OSSSSSSSSSSSSO.....',
  '....OSSwIESSSSEIwSSO....',
  '....OsSwIISSSSIIwSsO....',
  '....OSSSSSSSSSSSSSSO....',
  '.....OSSSSSSsSSSSSO.....',
  '.....OSSSSSSSSSSSSO.....',
  '.....OSSSSSSSSSSSSO.....',
  '......OSSSSSSSSSSO......',
  '.......OOSSSSSSOO.......',
  '.........OSSSSO.........',
  '.........OsSSsO.........',
  '....OOOOOTTSSTTOOOOO....',
  '...OTTTTTTTttTTTTTTTO...',
  '..OTTTTTTTTTTTTTTTTTTO..',
  '..OTTTtTTTTTTTTTTtTTTO..',
  '..OTTTtTTTTTTTTTTtTTTO..',
  '..OTTTtTTTTTTTTTTtTTTO..',
];

type Layer = [start: number, rows: string[]];

// ---------------------------------------------------------------- saç
const KISA: Layer = [2, [
  '.......OOOOOOOOOO.......',
  '......OHHHHHjjHHHO......',
  '.....OHHHHHHHHHHHHO.....',
  '.....OHHHjHHHHHHHHO.....',
  '.....OHhHHHhHHHHhHO.....',
  '.....OHh........hHO.....',
  '.....OH..........HO.....',
]];

const HAIR: Record<HairStyle, Layer[]> = {
  kisa: [KISA],
  cokkisa: [[3, [
    '........OOOOOOOO........',
    '......OOhhhjhhhhOO......',
    '.....OhhhhhhhhhhhhO.....',
    '.....Oh..........hO.....',
  ]]],
  yanayrik: [[2, [
    '.......OOOOOOOOOO.......',
    '......OHHHHhHHjjHO......',
    '.....OHHHHHhHHHHjHO.....',
    '.....OHHHHHHhHHHHHO.....',
    '.....OHh....hHHHHHO.....',
    '.....OH.......HHhHO.....',
    '.....OH..........HO.....',
  ]]],
  uzun: [[2, [
    '.......OOOOOOOOOO.......',
    '......OHHHHHjjHHHO......',
    '.....OHHHHHHHHHHHHO.....',
    '....OHHHjHHHHHHHHHHO....',
    '...OHHHHhHHHHHHhHHHHO...',
    '..OHHHH..........HHHHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OHhO............OhHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OHhO............OhHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OHhO............OhHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OOOO............OOOO..',
  ]]],
  dalgali: [[2, [
    '.......OOOOOOOOOO.......',
    '......OHHjHHHHHjHO......',
    '.....OHHHHHhHHHHHHO.....',
    '....OHHHHHHHHHhHHHHO....',
    '...OHHhHHHHHHHHHHhHHO...',
    '..OHHHH..........HHHHO..',
    '..OHHO............OHHO..',
    '.OHHO..............OHHO.',
    '.OHhO..............OhHO.',
    '..OHHO............OHHO..',
    '..OHhO............OhHO..',
    '.OHHO..............OHHO.',
    '.OHHO..............OHHO.',
    '..OHhO............OhHO..',
    '..OHHO............OHHO..',
    '.OHHO..............OHHO.',
    '.OHhO..............OhHO.',
    '..OHHO............OHHO..',
    '..OHHO............OHHO..',
    '..OOOO............OOOO..',
  ]]],
  kivircik: [[0, [
    '........OOOOOOOO........',
    '......OOHHHHHHHHOO......',
    '.....OHHjHHHHHjHHHO.....',
    '....OHHHHhHHHHHhHHHO....',
    '...OHHjHHHHHjHHHHjHHO...',
    '...OHHHhHHHHHhHHHHhHO...',
    '...OHjHHHHjHHHHHjHHHO...',
    '...OHHHh........hHHHO...',
    '...OHHj..........jHHO...',
    '...OHhH..........HhHO...',
    '...OHHH..........HHHO...',
    '...OHjH..........HjHO...',
    '...OHHH..........HHHO...',
    '...OHH............HHO...',
    '....OO............OO....',
  ]]],
  atkuyrugu: [KISA],
  topuz: [KISA, [0, [
    '..........OOOO..........',
    '.........OHHjHO.........',
    '........OHhHHHHO........',
  ]]],
  bere: [[7, [
    '.....OH..........HO.....',
  ]], [0, [
    '..........OOOO..........',
    '.........OWWWWO.........',
    '.......OOOOOOOOOO.......',
    '......OCCCCCCCCCCO......',
    '.....OCCcCCcCCcCCCO.....',
    '....OCCCCCCCCCCCCCCO....',
    '....OccccccccccccccO....',
    '....OOOOOOOOOOOOOOOO....',
  ]]],
  kep: [[7, [
    '.....OHh........hHO.....',
    '.....OH..........HO.....',
  ]], [2, [
    '.......OOOOOOOOOO.......',
    '......OCCCCCWCCCCO......',
    '.....OCCCCCCCCCCCCO.....',
    '.....OCCCCCCCCCCCCO.....',
    '.....OccccccccccccO.....',
    '...OOccccccccccccccOO...',
  ]]],
  kel: [],
};

// Başın arkasında kalan saç: sadece boş piksellere çizilir
const HAIR_BACK: Partial<Record<HairStyle, Layer[]>> = {
  atkuyrugu: [[4, [
    '...................OO...',
    '..................OHHO..',
    '..................OHjHO.',
    '..................OCCO..',
    '...................OHHO.',
    '...................OHhO.',
    '...................OHHO.',
    '....................OhO.',
    '.....................O..',
  ]]],
};

// ---------------------------------------------------------------- kıyafet (20. satırdan)
const TOPS: Record<TopStyle, Layer> = {
  tisort: [20, [
    '....OOOOOTTSSTTOOOOO....',
    '...OTTTTTTTttTTTTTTTO...',
  ]],
  cizgili: [20, [
    '....OOOOOTTSSTTOOOOO....',
    '...OTTTTTTTttTTTTTTTO...',
    '..OWWWWWWWWWWWWWWWWWWO..',
    '..OTTTtTTTTTTTTTTtTTTO..',
    '..OWWWtWWWWWWWWWWtWWWO..',
    '..OTTTtTTTTTTTTTTtTTTO..',
  ]],
  kapusonlu: [19, [
    '........OTsSSsTO........',
    '....OOOOTTTSSTTTOOOO....',
    '...OTTTTTTTttTTTTTTTO...',
    '..OTTTTTTTWTTWTTTTTTTO..',
    '..OTTTtTTTWTTWTTTtTTTO..',
    '..OTTTtTTttttttTTtTTTO..',
    '..OTTTtTTTTTTTTTTtTTTO..',
  ]],
  gomlek: [20, [
    '....OOOOOWWSSWWOOOOO....',
    '...OTTTTTTWttWTTTTTTO...',
    '..OTTTTTTTTtWTTTTTTTTO..',
    '..OTTTtTTTTtTTTTTtTTTO..',
    '..OTTTtTTTTtWTTTTtTTTO..',
    '..OTTTtTTTTtTTTTTtTTTO..',
  ]],
  kazak: [20, [
    '....OOOOOttttttOOOOO....',
    '...OTTTTTTTTTTTTTTTTO...',
    '..OTTTTTTTTTTTTTTTTTTO..',
    '..OTWTTWTTWTTWTTWTTWTO..',
    '..OtTtTtTtTtTtTtTtTtTO..',
    '..OTTTtTTTTTTTTTTtTTTO..',
  ]],
  ceket: [20, [
    '....OOOOOTWSSWTOOOOO....',
    '...OTTTTTTWWWWTTTTTTO...',
    '..OTTTTTTTtWWtTTTTTTTO..',
    '..OTTTtTTTtWWtTTTtTTTO..',
    '..OTTTtTTTtWWtTTTtTTTO..',
    '..OTTTtTTTtWWtTTTtTTTO..',
  ]],
};

// ---------------------------------------------------------------- gözlük / aksesuar
const GLASSES: Record<string, Layer> = {
  kare: [9, [
    '......GGGGG..GGGGG......',
    '.....GG...GGGG...GG.....',
    '......G...G..G...G......',
    '......GGGGG..GGGGG......',
  ]],
  yuvarlak: [9, [
    '.......GGG....GGG.......',
    '.....GG...GGGG...GG.....',
    '......G...G..G...G......',
    '.......GGG....GGG.......',
  ]],
  gunes: [9, [
    '......GGGGGGGGGGGG......',
    '.....GGlLLGGGGlLLGG.....',
    '......GLLLG..GLLLG......',
    '.......GGG....GGG.......',
  ]],
};

const HEADPHONES: Layer = [1, [
  '.......PPPPPPPPPP.......',
  '.....PP..........PP.....',
  '....P..............P....',
  '....P..............P....',
  '....P..............P....',
  '....P..............P....',
  '....P..............P....',
  '....P..............P....',
  '..OppO............OppO..',
  '..OPpO............OpPO..',
  '..OPpO............OpPO..',
  '..OPpO............OpPO..',
  '..OPpO............OpPO..',
  '..OOOO............OOOO..',
]];

const SCARF: Layer = [18, [
  '........OFFFFFFO........',
  '.......OFFfFFfFFO.......',
  '.......OFFFFFFFFO.......',
  '..........FfO...........',
  '..........FfO...........',
  '..........OO............',
]];

// ---------------------------------------------------------------- çizim
function paint(g: string[][], [start, rows]: Layer, onlyEmpty = false) {
  rows.forEach((r, i) => {
    const y = start + i;
    if (y < 0 || y >= ART_H) return;
    for (let x = 0; x < r.length && x < ART_W; x++) {
      const ch = r[x];
      if (ch === '.') continue;
      if (onlyEmpty && g[y][x] !== '.') continue;
      g[y][x] = ch;
    }
  });
}
const put = (g: string[][], ch: string, pts: [number, number][]) => pts.forEach(([x, y]) => (g[y][x] = ch));

export function buildGrid(c: AvatarConfig): string[][] {
  const g = BASE.map((r) => r.split(''));

  // Kıyafet
  paint(g, TOPS[c.top ?? 'tisort'] ?? TOPS.tisort);

  // Gözler (taban: açık göz, iris rengi I)
  if (c.eyes === 'mutlu') {
    put(g, 'S', [[7, 10], [8, 10], [9, 10], [7, 11], [8, 11], [9, 11], [14, 10], [15, 10], [16, 10], [14, 11], [15, 11], [16, 11]]);
    put(g, 'E', [[7, 11], [8, 10], [9, 11], [14, 11], [15, 10], [16, 11]]);
  } else if (c.eyes === 'kirpma') {
    put(g, 'S', [[14, 10], [15, 10], [16, 10]]);
    put(g, 'E', [[14, 11], [15, 11], [16, 11]]);
  } else if (c.eyes === 'uykulu') {
    put(g, 'E', [[7, 10], [8, 10], [9, 10], [14, 10], [15, 10], [16, 10]]);
  }

  // Allık ve çil
  if (c.blush) put(g, 'K', [[6, 13], [7, 13], [16, 13], [17, 13]]);
  if (c.freckles) put(g, 's', [[6, 12], [8, 12], [7, 13], [15, 12], [17, 12], [16, 13]]);

  // Sakal (ağızdan önce: ağız sakalın üstünde kalsın)
  if (c.beard === 'biyik') put(g, 'B', [[9, 14], [10, 14], [11, 14], [12, 14], [13, 14], [14, 14]]);
  else if (c.beard === 'sakal') {
    put(g, 'B', [[6, 12], [17, 12], [6, 13], [7, 13], [16, 13], [17, 13], [6, 14], [7, 14], [16, 14], [17, 14]]);
    for (let x = 6; x <= 17; x++) g[15][x] = 'B';
    for (let x = 7; x <= 16; x++) g[16][x] = 'B';
    for (let x = 9; x <= 14; x++) g[17][x] = 'B';
    for (let x = 9; x <= 14; x++) g[14][x] = 'B';
  } else if (c.beard === 'keci') {
    put(g, 'B', [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17], [10, 14], [13, 14]]);
  }

  // Ağız
  const mouth = c.mouth ?? 'gulumseme';
  if (mouth === 'gulumseme') put(g, 'M', [[9, 14], [10, 15], [11, 15], [12, 15], [13, 15], [14, 14]]);
  else if (mouth === 'genis') {
    put(g, 'M', [[9, 14], [10, 14], [13, 14], [14, 14], [10, 15], [11, 15], [12, 15], [13, 15]]);
    put(g, 'W', [[11, 14], [12, 14]]);
  } else if (mouth === 'duz') put(g, 'M', [[10, 15], [11, 15], [12, 15], [13, 15]]);
  else if (mouth === 'saskin') put(g, 'M', [[11, 14], [12, 14], [11, 15], [12, 15]]);
  else if (mouth === 'dil') {
    put(g, 'M', [[9, 14], [10, 15], [11, 15], [12, 15], [13, 15], [14, 14]]);
    put(g, 'K', [[12, 16], [13, 16]]);
  }

  // Saç
  for (const l of HAIR[c.hairStyle] ?? HAIR.kisa) paint(g, l);
  for (const l of HAIR_BACK[c.hairStyle] ?? []) paint(g, l, true);
  if (c.hairStyle === 'kel') put(g, 'z', [[9, 4], [10, 4], [8, 5]]);

  // Gözlük
  const gl = c.glassesType && c.glassesType !== 'yok' ? GLASSES[c.glassesType] : undefined;
  if (gl) paint(g, gl);

  // Aksesuar
  if (c.scarf) paint(g, SCARF);
  if (c.earring) put(g, 'Y', [[4, 13], [19, 13]]);
  if (c.headphones) paint(g, HEADPHONES);
  return g;
}
