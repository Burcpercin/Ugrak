import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text, TextInput } from '@/components/native';
import { errorMessage } from '@/lib/api';
import { DAYS, DAY_LABEL, type DayKey, type WeekHours, dayText, hoursProblem, istanbulNow, openLabel, openState } from '@/lib/hours';
import { colors, fonts } from '@/theme';
import { Badge, Banner, Button, Row, Small } from './ui';
import { upper } from '@/i18n';

/** Kartta / haritada kısa durum: "AÇIK · kapanış 23:00". Saat bilgisi yoksa hiçbir şey. */
export function OpenBadge({ hours }: { hours: WeekHours | null | undefined }) {
  const st = openState(hours);
  const text = openLabel(st);
  if (!st.known || !text) return null;
  return <Badge icon="clock" text={upper(text)} bg={st.open ? colors.greenSoft : colors.grey} />;
}

/** Mekan sayfasında haftalık tablo: satırlar dönüşümlü zeminli, bugün limon zeminle seçili, kapalı günler kırmızı. */
export function HoursTable({ hours }: { hours: WeekHours | null | undefined }) {
  if (!hours) return <Small>Çalışma saatleri henüz girilmedi.</Small>;
  const today = DAYS[istanbulNow().day];
  return (
    <View style={{ marginTop: 4 }}>
      {DAYS.map((d, k) => {
        const isToday = d === today;
        const h = hours[d];
        return (
          <Row
            key={d}
            style={[
              { justifyContent: 'space-between', paddingVertical: 7, paddingHorizontal: 8, gap: 8 },
              k % 2 === 1 && { backgroundColor: colors.paper },
              isToday && { backgroundColor: colors.orange, borderWidth: 2, borderColor: colors.ink },
            ]}
          >
            <Small style={{ color: colors.ink, fontWeight: isToday ? '700' : '400' }}>
              {DAY_LABEL[d]}
              {isToday ? ' (bugün)' : ''}
            </Small>
            <Small style={{ color: !h ? colors.red : isToday ? colors.ink : colors.blue, fontWeight: isToday || !h ? '700' : '600' }}>
              {dayText(h)}
            </Small>
          </Row>
        );
      })}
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
