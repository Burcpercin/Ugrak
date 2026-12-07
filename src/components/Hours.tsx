import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text, TextInput } from '@/components/native';
import { errorMessage } from '@/lib/api';
import { DAYS, DAY_LABEL, type DayHours, type DayKey, type WeekHours, dayText, hoursProblem, istanbulNow, openLabel, openState } from '@/lib/hours';
import { colors, fonts } from '@/theme';
import { Badge, Banner, Button, Row, Small } from './ui';
import { Icon } from './Icon';
import { upper } from '@/i18n';

/** Kartta / haritada kısa durum: "AÇIK · kapanış 23:00". Saat bilgisi yoksa hiçbir şey. */
export function OpenBadge({ hours }: { hours: WeekHours | null | undefined }) {
  const st = openState(hours);
  const text = openLabel(st);
  if (!st.known || !text) return null;
  return <Badge icon="clock" text={upper(text)} bg={st.open ? colors.greenSoft : colors.grey} />;
}

/** Gün çizelgesinde açık olduğu aralıklar (0-1440 dakika). Gece yarısını geçen saat iki parçaya bölünür. */
function spans(h: DayHours | undefined): [number, number][] {
  if (!h) return [];
  const m = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  const o = m(h[0]);
  const c = m(h[1]);
  if (c > o) return [[o, c]];
  return [[o, 1440], ...(c > 0 ? ([[0, c]] as [number, number][]) : [])];
}

/** 24 saatlik ince şerit: açık olduğu saatler renkli; bugünse şu anki saat çizgiyle gösterilir. */
function DayStrip({ h, color, now }: { h: DayHours | undefined; color: string; now?: number }) {
  return (
    <View style={{ height: 8, backgroundColor: colors.grey, marginTop: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {spans(h).map(([o, c], k) => (
        <View
          key={k}
          style={{ position: 'absolute', top: 0, bottom: 0, left: `${(o / 1440) * 100}%`, width: `${((c - o) / 1440) * 100}%`, backgroundColor: color }}
        />
      ))}
      {now != null ? (
        <View style={{ position: 'absolute', top: -3, bottom: -3, width: 3, marginLeft: -1, left: `${(now / 1440) * 100}%`, backgroundColor: colors.ink }} />
      ) : null}
    </View>
  );
}

/**
 * Mekan sayfasında çalışma saatleri: üstte şu anki durum (yeşil açık / kırmızı kapalı),
 * her gün için saat + 24 saatlik şerit; bugün limon zeminle vurgulanır.
 */
export function HoursTable({ hours }: { hours: WeekHours | null | undefined }) {
  if (!hours) return <Small>Çalışma saatleri henüz girilmedi.</Small>;
  const { day, minute } = istanbulNow();
  const today = DAYS[day];
  const st = openState(hours);
  const label = openLabel(st);
  const open = st.known && st.open;
  return (
    <View>
      {label ? (
        <Row
          style={{
            gap: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            marginBottom: 10,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: open ? colors.green : colors.redSoft,
          }}
        >
          <Icon name="clock" size={16} color={open ? '#fff' : colors.red} strokeWidth={2.5} />
          <Text
            raw
            style={{ fontFamily: fonts.pixel, fontSize: 18, lineHeight: 20, letterSpacing: 0.5, color: open ? '#fff' : colors.red, flexShrink: 1 }}
          >
            {upper(label)}
          </Text>
        </Row>
      ) : null}
      {DAYS.map((d) => {
        const isToday = d === today;
        const h = hours[d];
        return (
          <View
            key={d}
            style={[
              { paddingVertical: 5, paddingHorizontal: 6, marginHorizontal: -6 },
              isToday && { backgroundColor: colors.orangeSoft, borderLeftWidth: 4, borderColor: colors.orange, paddingLeft: 6 },
            ]}
          >
            <Row style={{ justifyContent: 'space-between', gap: 8 }}>
              <Row style={{ gap: 6 }}>
                <Small style={{ color: colors.ink, fontWeight: isToday ? '700' : '400' }}>{DAY_LABEL[d]}</Small>
                {isToday ? <Badge text={upper('bugün')} bg={colors.orange} /> : null}
              </Row>
              <Small style={{ color: h ? colors.ink : colors.red, fontWeight: isToday || !h ? '700' : '400' }}>{dayText(h)}</Small>
            </Row>
            <DayStrip h={h} color={isToday ? colors.green : colors.blue} now={isToday ? minute : undefined} />
          </View>
        );
      })}
      {/* Şeritlerin saat ekseni */}
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        {['00', '06', '12', '18', '24'].map((x) => (
          <Text raw key={x} style={{ fontSize: 10, color: colors.muted }}>
            {x}
          </Text>
        ))}
      </Row>
    </View>
  );
}

type Draft = Record<DayKey, { closed: boolean; open: string; close: string }>;

function toDraft(h: WeekHours | null | undefined): Draft {
  const out = {} as Draft;
  for (const d of DAYS) {
    const v = h?.[d];
    out[d] = v ? { closed: false, open: v[0], close: v[1] } : { closed: !!h, open: '09:00', close: '22:00' };
  }
  return out;
}

/** "9" → "09:00", "930" → "09:30", "9.30" → "09:30"; anlaşılmazsa olduğu gibi bırakır (kayıtta uyarı çıkar). */
function tidy(t: string) {
  const s = t.trim().replace(/[.,\s]/g, ':');
  let m = s.match(/^(\d{1,2})$/);
  if (m) return `${m[1].padStart(2, '0')}:00`;
  m = s.match(/^(\d{1,2}):?(\d{2})$/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return s;
}

/**
 * Mekan sahibi paneli ve admin için saat düzenleyici.
 * Her gün: açık/kapalı + açılış/kapanış. Kapanış açılıştan küçükse gece yarısını geçer.
 */
export function HoursEditor({
  initial,
  onSave,
}: {
  initial: WeekHours | null | undefined;
  onSave: (h: WeekHours | null) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  useEffect(() => setDraft(toDraft(initial)), [initial]);

  const set = (d: DayKey, patch: Partial<Draft[DayKey]>) => {
    setMsg(null);
    setDraft((x) => ({ ...x, [d]: { ...x[d], ...patch } }));
  };
  const build = (): WeekHours => {
    const h: WeekHours = {};
    for (const d of DAYS) h[d] = draft[d].closed ? null : [tidy(draft[d].open), tidy(draft[d].close)];
    return h;
  };

  async function save(h: WeekHours | null) {
    const problem = hoursProblem(h);
    if (problem) return setMsg({ kind: 'error', text: problem });
    setBusy(true);
    try {
      await onSave(h);
      setMsg({ kind: 'ok', text: h ? 'Saatler kaydedildi. Öğrenciler “Şimdi açık” bilgisini görüyor.' : 'Saat bilgisi kaldırıldı.' });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  const input = (value: string, onChange: (v: string) => void, label: string) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      onBlur={() => onChange(tidy(value))}
      accessibilityLabel={label}
      placeholder="SS:DD"
      placeholderTextColor="#9C9488"
      maxLength={5}
      keyboardType="numbers-and-punctuation"
      style={{
        width: 70,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: colors.card,
        paddingHorizontal: 8,
        paddingVertical: 6,
        fontFamily: fonts.pixel,
        fontSize: 18,
        color: colors.ink,
        textAlign: 'center',
      }}
    />
  );

  return (
    <View>
      {DAYS.map((d) => (
        <Row key={d} style={{ gap: 8, paddingVertical: 4, flexWrap: 'wrap' }}>
          <Text style={{ width: 92, fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>{DAY_LABEL[d]}</Text>
          <Pressable
            onPress={() => set(d, { closed: !draft[d].closed })}
            accessibilityRole="switch"
            accessibilityState={{ checked: !draft[d].closed }}
            accessibilityLabel={`${DAY_LABEL[d]} açık mı`}
            style={{
              borderWidth: 2,
              borderColor: colors.ink,
              backgroundColor: draft[d].closed ? colors.grey : colors.greenSoft,
              paddingHorizontal: 8,
              paddingVertical: 6,
              minWidth: 64,
              alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.ink }}>{draft[d].closed ? 'KAPALI' : 'AÇIK'}</Text>
          </Pressable>
          {!draft[d].closed ? (
            <Row style={{ gap: 6 }}>
              {input(draft[d].open, (v) => set(d, { open: v }), `${DAY_LABEL[d]} açılış`)}
              <Small>–</Small>
              {input(draft[d].close, (v) => set(d, { close: v }), `${DAY_LABEL[d]} kapanış`)}
            </Row>
          ) : null}
        </Row>
      ))}
      <Small style={{ marginTop: 6 }}>
        Gece yarısını geçiyorsa kapanışı küçük yaz (ör. 18:00 – 02:00). 24 saat açık için 00:00 – 24:00.
      </Small>
      {msg ? <Banner kind={msg.kind} text={msg.text} /> : null}
      <Row style={{ gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
        <Button small title="SAATLERİ KAYDET" loading={busy} onPress={() => save(build())} />
        <Button
          small
          variant="secondary"
          title="Pazartesiyi her güne kopyala"
          onPress={() => {
            setMsg(null);
            setDraft((x) => Object.fromEntries(DAYS.map((d) => [d, { ...x.pzt }])) as Draft);
          }}
        />
        {initial ? <Button small variant="secondary" title="Saat bilgisini kaldır" onPress={() => save(null)} /> : null}
      </Row>
    </View>
  );
}
