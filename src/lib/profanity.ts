// Küfür / hakaret filtresi: Supabase'deki ugrak_norm + contains_blocked ile AYNI kurallar
// (supabase/migrations/20_profanity_filter.sql). Gerçek sistemde kontrolü veritabanı yapar;
// bu dosya demo modu ve testler içindir. Liste admin panelinden değiştirilebilir.
//
// Normalleştirme: büyük/küçük harf, rakam-sembol oyunları (s1k, @mk), harf uzatma (siiiik),
// ş/ç/ğ/ü/ö → s/c/g/u/o. "ı" ile "i" AYRI tutulur: böylece "sıkıştım" gibi masum
// kelimeler yakalanmaz.
// Eşleşme kelime bazında: exact = kelimenin tamamı; prefix = kelime bununla başlıyorsa.
export type BlockedTerm = { term: string; mode: 'exact' | 'prefix' };

const FROM = '013457@$!şçğüö';
const TO = 'oieastasiscguo';

export function normalizeText(t: string) {
  let x = (t ?? '').replace(/İ/g, 'i').replace(/I/g, 'ı').replace(/[ĞÜŞÖÇ]/g, (c) => c.toLowerCase());
  x = x.toLowerCase();
  x = [...x].map((c) => {
    const i = FROM.indexOf(c);
    return i >= 0 ? TO[i] : c;
  }).join('');
  return x.replace(/(.)\1+/g, '$1');
}

export function findBlocked(text: string | null | undefined, terms: BlockedTerm[]): string | null {
  if (!text) return null;
  const tokens = normalizeText(text).split(/[^a-zı]+/).filter(Boolean);
  for (const tok of tokens) {
    for (const b of terms) {
      if (b.mode === 'exact' ? tok === b.term : tok.startsWith(b.term)) return b.term;
    }
  }
  return null;
}

/** Admin listesinde maskeli gösterim; ilk ve son harf görünür: "salak" → "s***k" */
export function maskTerm(term: string) {
  if (term.length <= 2) return term[0] + '*';
  return term[0] + '*'.repeat(term.length - 2) + term[term.length - 1];
}

/** Toplu ekleme: "a, b; c" → geçerli (normalleştirilmiş, tekrarsız) ve geçersiz parçalar */
export function parseTerms(raw: string) {
  const ok: string[] = [];
  const bad: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const v = normalizeText(part.trim());
    if (!v) continue;
    if (/^[a-zı]{2,30}$/.test(v)) {
      if (!ok.includes(v)) ok.push(v);
    } else bad.push(part.trim());
  }
  return { ok, bad };
}

export const PROFANITY_MESSAGE = 'Metinde uygunsuz bir ifade var. Lütfen düzeltip tekrar dene.';

// Başlangıç listesi (normalleştirilmiş hâlde). Veritabanındaki tohum listesiyle aynı.
const EXACT = ['sik', 'amk', 'aq', 'mk', 'oc', 'pic', 'pust', 'ibne', 'ipne', 'ananı', 'anani', 'ananın', 'ananin', 'bacını', 'bacini', 'gotun'];
const PREFIX = [
  'orospu', 'orosbu', 'yarak', 'dalyarak', 'amcık', 'amcik', 'amına', 'amina', 'sikerim', 'sikeyim', 'siker', 'sikik',
  'siktir', 'siktig', 'sikim', 'pezevenk', 'pezo', 'kahpe', 'kaltak', 'kancık', 'kancik', 'fahise', 'surtuk', 'yavsak',
  'gavat', 'godos', 'serefsiz', 'gerizekal', 'dangalak', 'salak', 'aptal', 'gotveren', 'gotlek', 'gotunu', 'gotune',
  'gotos', 'fuck', 'shit', 'bitch', 'cunt', 'ashole',
];
export const DEFAULT_BLOCKED_TERMS: BlockedTerm[] = [
  ...EXACT.map((term) => ({ term: normalizeText(term), mode: 'exact' as const })),
  ...PREFIX.map((term) => ({ term: normalizeText(term), mode: 'prefix' as const })),
];
