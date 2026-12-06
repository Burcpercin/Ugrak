import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { api, errorMessage } from '@/lib/api';
import type { AdminStats, StatsVenue } from '@/lib/types';
import { Pill } from '@/components/PanelKit';
import { SectionTitle } from '@/components/PanelShell';
import { Banner, Box, Loading, P, Row, Small } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { colors, fonts } from '@/theme';
import { dateLocale, t } from '@/i18n';

// =====================================================================
// İSTATİSTİKLER: admin_stats (24_universities_stats). Sadece toplu sayılar;
// kimin ne yaptığı görünmez. Değişim yüzdesi bir önceki eşit uzunluktaki dönemle.
// =====================================================================

const PERIODS = [7, 30, 90] as const;

export function Stats({ details }: { details?: React.ReactNode }) {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const load = useCallback(async (d: number) => {
    setData(null);
    try {
      setData(await api.adminStats(d));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load(days);
  }, [days, load]);

  const k = data?.kpi;
  const rate = (used: number, taken: number) => (taken > 0 ? Math.round((used / taken) * 100) : null);
  const curRate = k ? rate(k.taken_used, k.codes) : null;
  const prevRate = k ? rate(k.taken_used_prev, k.codes_prev) : null;

  return (
    <View>
      <P style={{ fontSize: 14, color: colors.muted, marginBottom: 12 }}>
        Sadece toplu sayılar gösterilir; kimin ne yaptığı görünmez. Oklar, bir önceki eşit uzunluktaki dönemle karşılaştırmadır.
      </P>
      <Row style={{ flexWrap: 'wrap', marginBottom: 8 }}>
        {PERIODS.map((d) => (
          <Pill key={d} label={t('Son {0} gün', d)} active={days === d} onPress={() => setDays(d)} />
        ))}
      </Row>
      {error ? <Banner kind="error" text={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && k ? (
        <>
          <Row style={{ alignItems: 'stretch', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <StatCard label="GÜNLÜK AKTİF" value={fmtNum(k.dau)} cur={k.dau} prev={k.dau_prev} note="kişi/gün, ortalama" />
            <StatCard label="YENİ ÖĞRENCİ" value={String(k.signups)} cur={k.signups} prev={k.signups_prev} note={t('toplam {0} öğrenci', k.students)} />
            <StatCard label="YENİ YORUM" value={String(k.reviews)} cur={k.reviews} prev={k.reviews_prev} />
            <StatCard label="ALINAN KOD" value={String(k.codes)} cur={k.codes} prev={k.codes_prev} note={t('{0} kod kasada kullanıldı', k.used)} />
            <StatCard
              label="KULLANIM ORANI"
              value={curRate === null ? '—' : `%${curRate}`}
              cur={curRate ?? 0}
              prev={prevRate ?? 0}
              points={curRate !== null && prevRate !== null}
              note="alınan kodların kullanılanı"
            />
            <StatCard label="CANLI KAMPANYA" value={String(k.live_campaigns)} note="şu an yayında" />
            <StatCard label="BEKLEYEN BAŞVURU" value={String(k.pending_applications)} note="şu an" alert={k.pending_applications > 0} />
            <StatCard label="AÇIK ŞİKAYET" value={String(k.open_reports)} note="şu an" alert={k.open_reports > 0} />
          </Row>

          <Row style={{ gap: 16, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 16 }}>
            <View style={{ flexGrow: 1, flexBasis: 320, minWidth: 0 }}>
              <SectionTitle>Günlük aktif kullanıcı</SectionTitle>
              <DayBars series={data.series.map((x) => ({ day: x.day, n: x.active }))} unit="kişi" />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 320, minWidth: 0 }}>
              <SectionTitle>Yeni öğrenci kaydı</SectionTitle>
              <DayBars series={data.series.map((x) => ({ day: x.day, n: x.signups }))} unit="kayıt" />
            </View>
          </Row>

          <SectionTitle>Kampanya hunisi</SectionTitle>
          <Box style={{ marginBottom: 16 }}>
            <Funnel taken={k.codes} used={k.taken_used} />
          </Box>

          <SectionTitle>En çok etkileşim alan mekanlar</SectionTitle>
          <Row style={{ gap: 12, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 16 }}>
            <TopList title="Yorum" icon="message-square" items={data.top_reviews} />
            <TopList title="Kampanya kodu" icon="ticket" items={data.top_codes} />
            <TopList title="Favori" icon="heart" items={data.top_favorites} />
          </Row>

          <Row style={{ gap: 16, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 16 }}>
            <View style={{ flexGrow: 2, flexBasis: 320, minWidth: 0 }}>
              <SectionTitle>Üniversitelere göre öğrenci</SectionTitle>
              <Box fill>
                <HBars items={data.universities.map((u) => ({ key: String(u.id), label: u.name, n: u.n }))} empty="Henüz öğrenci yok." />
              </Box>
            </View>
            <View style={{ flexGrow: 1, flexBasis: 220, minWidth: 0 }}>
              <SectionTitle>Web / telefon</SectionTitle>
              <Box fill>
                <PlatformSplit web={data.platforms.web} mobile={data.platforms.mobile} />
              </Box>
            </View>
          </Row>
        </>
      ) : null}

      {details ? (
        <View style={{ marginTop: 8 }}>
          <Pressable
            onPress={() => setShowDetails((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}
          >
            <Icon name={showDetails ? 'chevron-up' : 'chevron-down'} size={18} color={colors.link} />
            <Text style={{ color: colors.link, fontWeight: '700', fontSize: 15 }}>Ayrıntı: ekran kullanımı</Text>
          </Pressable>
          {showDetails ? details : null}
        </View>
      ) : null}
    </View>
  );
}

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString(dateLocale(), { maximumFractionDigits: 1 }));

/** Önceki döneme göre değişim. points: oranlarda yüzde puanı farkı. */
function Delta({ cur, prev, points }: { cur: number; prev: number; points?: boolean }) {
  if (points) {
    const diff = Math.round(cur - prev);
    if (diff === 0) return <Small>önceki döneme göre aynı</Small>;
    return <DeltaText up={diff > 0} text={t('{0} puan', `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`)} />;
  }
  if (prev === 0) return <Small>{cur > 0 ? 'önceki dönemde yoktu' : 'önceki döneme göre aynı'}</Small>;
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return <Small>önceki döneme göre aynı</Small>;
  return <DeltaText up={pct > 0} text={`${pct > 0 ? '+' : '−'}%${Math.abs(pct)}`} />;
}

function DeltaText({ up, text }: { up: boolean; text: string }) {
  // Renk tek başına anlam taşımaz: ok ikonu ve işaret de var
  const c = up ? colors.green : colors.red;
  return (
    <Row style={{ gap: 4 }}>
      <Icon name={up ? 'trending-up' : 'trending-down'} size={15} color={c} strokeWidth={2.5} />
      <Small raw style={{ color: colors.ink, fontWeight: '700' }}>
        {text}
      </Small>
    </Row>
  );
}

function StatCard({
  label,
  value,
  cur,
  prev,
  note,
  points,
  alert,
}: {
  label: string;
  value: string;
  cur?: number;
  prev?: number;
  note?: string;
  points?: boolean;
  alert?: boolean;
}) {
  return (
    <Box bg={alert ? colors.orangeSoft : colors.card} fill style={{ flexGrow: 1, flexBasis: '22%', minWidth: 150 }}>
      <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink }}>{label}</Small>
      <Text raw style={{ fontWeight: '900', fontSize: 30, color: colors.ink, marginTop: 2 }}>
        {value}
      </Text>
      {cur !== undefined && prev !== undefined ? <Delta cur={cur} prev={prev} points={points} /> : null}
      {note ? <Small style={{ marginTop: 2 }}>{note}</Small> : null}
    </Box>
  );
}

const shortDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });

/** Günlük çubuk grafik. Dokununca/üstüne gelince o günün değeri görünür. */
function DayBars({ series, unit }: { series: { day: string; n: number }[]; unit: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((x) => x.n));
  const total = series.reduce((a, x) => a + x.n, 0);
  const H = 120;
  const shown = sel !== null ? series[sel] : null;
  const gap = series.length > 40 ? 1 : 2;
  return (
    <Box fill>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6, minHeight: 20 }}>
        <Small raw style={{ color: colors.ink, fontWeight: '700' }}>
          {shown ? `${shortDay(shown.day)} · ${shown.n} ${t(unit)}` : t('En yüksek: {0}', max === 1 && total === 0 ? 0 : max)}
        </Small>
        {!shown ? <Small>{t('Toplam {0}', total)}</Small> : null}
      </Row>
      {total === 0 ? (
        <View style={{ height: H, alignItems: 'center', justifyContent: 'center' }}>
          <Small>Bu aralıkta kayıt yok.</Small>
        </View>
      ) : (
        <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 2, borderColor: colors.ink }}>
          {series.map((x, i) => (
            <Pressable
              key={x.day}
              onPress={() => setSel(sel === i ? null : i)}
              onHoverIn={() => setSel(i)}
              onHoverOut={() => setSel((s) => (s === i ? null : s))}
              accessibilityRole="button"
              accessibilityLabel={`${shortDay(x.day)}: ${x.n}`}
              style={{ flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: gap / 2 }}
            >
              <View
                style={{
                  height: x.n ? Math.max(3, (x.n / max) * (H - 4)) : 0,
                  backgroundColor: sel === i ? colors.ink : colors.blue,
                }}
              />
            </Pressable>
          ))}
        </View>
      )}
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <Small raw>{series[0] ? shortDay(series[0].day) : ''}</Small>
        <Small raw>{series.length ? shortDay(series[series.length - 1].day) : ''}</Small>
      </Row>
    </Box>
  );
}

function Funnel({ taken, used }: { taken: number; used: number }) {
  if (taken === 0) return <Small>Bu aralıkta kampanya kodu alınmadı.</Small>;
  const pct = Math.round((used / taken) * 100);
  return (
    <View>
      <FunnelRow label="Kod alındı" n={taken} width={100} />
      <FunnelRow label="Kasada kullanıldı" n={used} width={Math.max(pct, used ? 2 : 0)} />
      <Small style={{ marginTop: 6 }}>{t('Alınan her 100 koddan {0} tanesi kullanıldı.', pct)}</Small>
    </View>
  );
}

function FunnelRow({ label, n, width }: { label: string; n: number; width: number }) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Small style={{ color: colors.ink, fontWeight: '700' }}>{label}</Small>
        <Small raw style={{ color: colors.ink }}>
          {String(n)}
        </Small>
      </Row>
      <View style={{ height: 14, backgroundColor: colors.grey, marginTop: 4 }}>
        <View style={{ width: `${width}%` as any, height: '100%', backgroundColor: colors.blue }} />
      </View>
    </View>
  );
}

function TopList({ title, icon, items }: { title: string; icon: 'message-square' | 'ticket' | 'heart'; items: StatsVenue[] }) {
  return (
    <Box fill style={{ flexGrow: 1, flexBasis: 220, minWidth: 0 }}>
      <Row style={{ gap: 6, marginBottom: 8 }}>
        <Icon name={icon} size={16} color={colors.ink} />
        <Text style={{ fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>{title}</Text>
      </Row>
      {items.length === 0 ? <Small>Bu aralıkta yok.</Small> : null}
      {items.map((v, i) => (
        <Row key={v.id} style={{ gap: 8, paddingVertical: 4, borderTopWidth: i ? 1 : 0, borderColor: colors.divider }}>
          <Small raw style={{ width: 16, color: colors.muted }}>
            {String(i + 1)}
          </Small>
          <Small raw numberOfLines={1} style={{ flex: 1, color: colors.ink }}>
            {v.name}
          </Small>
          <Small raw style={{ color: colors.ink, fontWeight: '700' }}>
            {String(v.n)}
          </Small>
        </Row>
      ))}
    </Box>
  );
}

function HBars({ items, empty }: { items: { key: string; label: string; n: number }[]; empty: string }) {
  if (!items.length) return <Small>{empty}</Small>;
  const max = Math.max(1, ...items.map((x) => x.n));
  return (
    <View>
      {items.map((x) => (
        <Row key={x.key} style={{ gap: 8, marginBottom: 6 }}>
          <Small raw numberOfLines={1} style={{ width: 96, color: colors.ink }}>
            {x.label}
          </Small>
          <View style={{ flex: 1, height: 12, backgroundColor: colors.grey }}>
            <View style={{ width: `${(x.n / max) * 100}%` as any, height: '100%', backgroundColor: colors.blue }} />
          </View>
          <Small raw style={{ width: 36, textAlign: 'right', color: colors.ink, fontWeight: '700' }}>
            {String(x.n)}
          </Small>
        </Row>
      ))}
    </View>
  );
}

function PlatformSplit({ web, mobile }: { web: number; mobile: number }) {
  const total = web + mobile;
  if (!total) return <Small>Bu aralıkta kayıt yok.</Small>;
  const w = Math.round((web / total) * 100);
  return (
    <View>
      <View style={{ flexDirection: 'row', height: 16, marginBottom: 10 }}>
        <View style={{ width: `${w}%` as any, backgroundColor: colors.blue }} />
        <View style={{ flex: 1, backgroundColor: colors.orange, marginLeft: w > 0 && w < 100 ? 2 : 0 }} />
      </View>
      <Row style={{ gap: 8, marginBottom: 4 }}>
        <View style={{ width: 12, height: 12, backgroundColor: colors.blue }} />
        <Small style={{ flex: 1, color: colors.ink }}>Web</Small>
        <Small raw style={{ color: colors.ink, fontWeight: '700' }}>{`%${w} · ${web}`}</Small>
      </Row>
      <Row style={{ gap: 8 }}>
        <View style={{ width: 12, height: 12, backgroundColor: colors.orange, borderWidth: 1, borderColor: colors.ink }} />
        <Small style={{ flex: 1, color: colors.ink }}>Telefon</Small>
        <Small raw style={{ color: colors.ink, fontWeight: '700' }}>{`%${100 - w} · ${mobile}`}</Small>
      </Row>
      <Small style={{ marginTop: 8 }}>Günlük farklı kişi sayılarının toplamı.</Small>
    </View>
  );
}
