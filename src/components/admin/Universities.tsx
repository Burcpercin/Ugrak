import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Pressable, TextInput } from '@/components/native';
import { api, errorMessage } from '@/lib/api';
import type { AdminUniversity } from '@/lib/types';
import { domainProblem, loadUniversities, normalizeDomains, universityProblem } from '@/lib/universities';
import { matchesSearch } from '@/lib/search';
import { Pill, Sheet } from '@/components/PanelKit';
import { Badge, Banner, Box, Button, Field, Loading, P, Row, Small } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { colors, fonts } from '@/theme';
import { t } from '@/i18n';

// =====================================================================
// ÜNİVERSİTELER: kayıt olunabilecek üniversiteler ve e-posta alan adları.
// Kurallar veritabanında (24_universities_stats: universities_validate); burada
// aynı kurallar anında gösterilir. Üniversite silinmez, kapatılır.
// =====================================================================

type Draft = { id?: number; name: string; short_name: string; domains: string[]; is_active: boolean };
type Filter = 'hepsi' | 'acik' | 'kapali';

export function Universities() {
  const [list, setList] = useState<AdminUniversity[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('hepsi');
  const [edit, setEdit] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setList(await api.adminUniversities());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const shown = useMemo(
    () =>
      (list ?? []).filter(
        (u) =>
          (filter === 'hepsi' || (filter === 'acik') === u.is_active) &&
          matchesSearch(q, u.name, u.short_name, u.domains.join(' ')),
      ),
    [list, filter, q],
  );
  const activeCount = (list ?? []).filter((u) => u.is_active).length;

  return (
    <View>
      <P style={{ fontSize: 14, color: colors.muted, marginBottom: 12 }}>
        Öğrenciler sadece buradaki açık üniversitelerin e-posta adresleriyle kayıt olabilir. Alt alan adları (ör. ogr.ornek.edu.tr)
        otomatik kabul edilir.
      </P>
      <Row style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 4 }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Field label="Ara" value={q} onChangeText={setQ} placeholder="ad, kısa ad ya da alan adı" autoCapitalize="none" />
        </View>
        <Button
          small
          variant="accent"
          icon="circle-plus"
          title="Üniversite ekle"
          onPress={() => {
            setMsg(null);
            setEdit({ name: '', short_name: '', domains: [], is_active: true });
          }}
          style={{ marginBottom: 14 }}
        />
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        <Pill label="Tümü" active={filter === 'hepsi'} onPress={() => setFilter('hepsi')} />
        <Pill label="Açık" active={filter === 'acik'} onPress={() => setFilter('acik')} />
        <Pill label="Kapalı" active={filter === 'kapali'} onPress={() => setFilter('kapali')} />
      </Row>
      {msg ? <Banner kind="ok" text={msg} /> : null}
      {error ? <Banner kind="error" text={error} /> : null}
      {!list && !error ? <Loading /> : null}
      {list ? (
        <Small style={{ marginBottom: 8 }}>{t('{0} üniversite · {1} açık', list.length, activeCount)}</Small>
      ) : null}
      {list && shown.length === 0 ? (
        <Box bg={colors.paper}>
          <P style={{ fontSize: 14 }}>Aramana uyan üniversite yok.</P>
        </Box>
      ) : null}
      {shown.map((u) => (
        <Pressable
          key={u.id}
          onPress={() => {
            setMsg(null);
            setEdit({ id: u.id, name: u.name, short_name: u.short_name, domains: u.domains, is_active: u.is_active });
          }}
          accessibilityRole="button"
          accessibilityLabel={t('{0} düzenle', u.name)}
          style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.divider }}
        >
          <Row style={{ gap: 10, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Row style={{ gap: 8, flexWrap: 'wrap' }}>
                <P raw style={{ fontSize: 15, fontWeight: '700', color: u.is_active ? colors.ink : colors.muted }}>
                  {u.name}
                </P>
                {!u.is_active ? <Badge text="KAPALI" bg={colors.grey} /> : null}
              </Row>
              <Small raw numberOfLines={2}>
                {`${u.short_name} · ${u.domains.join(', ')}`}
              </Small>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Small style={{ color: colors.ink, fontWeight: '700' }}>{t('{0} öğrenci', u.students)}</Small>
              <Small style={{ color: colors.muted }}>
                {u.campuses ? t('{0} kampüs', u.campuses) : 'Kampüs yok'}
              </Small>
            </View>
          </Row>
        </Pressable>
      ))}
      <Small style={{ marginTop: 10 }}>
        Kampüsü olmayan üniversitenin öğrencisine “Nereye göre?” için konum sorulur. Kampüsleri Kampüsler sekmesinden ekleyebilirsin.
      </Small>

      <UniversitySheet
        draft={edit}
        others={list ?? []}
        onClose={() => setEdit(null)}
        onSaved={async (text) => {
          setEdit(null);
          setMsg(text);
          await reload();
          await loadUniversities(() => api.listUniversities(), true);
        }}
      />
    </View>
  );
}

function UniversitySheet({
  draft,
  others,
  onClose,
  onSaved,
}: {
  draft: Draft | null;
  others: AdminUniversity[];
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
}) {
  const [d, setD] = useState<Draft | null>(draft);
  const [domainInput, setDomainInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setD(draft);
    setDomainInput('');
    setError(null);
    setTouched(false);
  }, [draft]);

  if (!d) return <Sheet visible={false} title="" onClose={onClose}>{null}</Sheet>;
  const set = (p: Partial<Draft>) => setD({ ...d, ...p });

  const pending = normalizeDomains(domainInput.split(/[\s,;]+/));
  const pendingProblem = pending.map(domainProblem).find(Boolean) ?? null;
  const addDomains = () => {
    if (!pending.length || pendingProblem) return;
    set({ domains: normalizeDomains([...d.domains, ...pending]) });
    setDomainInput('');
  };
  // Kutuda yazılı kalmış alan adı da kayda dahil edilir
  const finalDomains = normalizeDomains([...d.domains, ...(pendingProblem ? [] : pending)]);
  const problem = universityProblem({ ...d, domains: finalDomains }, others);

  async function save() {
    setTouched(true);
    if (!d || problem) return;
    setBusy(true);
    setError(null);
    try {
      await api.adminSaveUniversity({ ...d, domains: finalDomains });
      await onSaved(t(d.id ? '{0} kaydedildi.' : '{0} eklendi.', d.short_name.trim()));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={d.id ? 'Üniversiteyi düzenle' : 'Yeni üniversite'} onClose={onClose}>
      <Field label="Üniversite adı" value={d.name} onChangeText={(v) => set({ name: v })} maxLength={100} placeholder="İstanbul Örnek Üniversitesi" />
      <Field label="Kısa ad" value={d.short_name} onChangeText={(v) => set({ short_name: v })} maxLength={20} placeholder="Örnek" hint="Listelerde ve profilde görünür." />

      <Small style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink, marginBottom: 6 }}>E-POSTA ALAN ADLARI</Small>
      <Row style={{ flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {d.domains.length === 0 ? <Small>Henüz alan adı yok.</Small> : null}
        {d.domains.map((x) => (
          <Row key={x} style={{ borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.card, paddingLeft: 8, gap: 4 }}>
            <Small raw style={{ color: colors.ink }}>
              {x}
            </Small>
            <Pressable
              onPress={() => set({ domains: d.domains.filter((y) => y !== x) })}
              accessibilityRole="button"
              accessibilityLabel={t('{0} kaldır', x)}
              hitSlop={6}
              style={{ padding: 6 }}
            >
              <Icon name="x" size={14} color={colors.ink} strokeWidth={2.5} />
            </Pressable>
          </Row>
        ))}
      </Row>
      <Row style={{ gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <TextInput
            value={domainInput}
            onChangeText={setDomainInput}
            onSubmitEditing={addDomains}
            placeholder="ornek.edu.tr"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            accessibilityLabel="Alan adı ekle"
            style={{
              borderWidth: 3,
              borderColor: domainInput && pendingProblem ? colors.red : colors.ink,
              backgroundColor: colors.card,
              color: colors.ink,
              paddingHorizontal: 10,
              paddingVertical: 9,
              fontSize: 15,
            }}
          />
        </View>
        <Button small variant="secondary" title="Ekle" icon="circle-plus" onPress={addDomains} disabled={!pending.length || !!pendingProblem} />
      </Row>
      {domainInput && pendingProblem ? (
        <Small style={{ color: colors.red, marginTop: 4 }}>{pendingProblem}</Small>
      ) : (
        <Small style={{ marginTop: 4 }}>
          Öğrenci e-postasında @ işaretinden sonraki kısım. Ana alan adını yazman yeterli; ogr. gibi alt alan adları otomatik eşleşir.
        </Small>
      )}

      <Small style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink, marginTop: 14, marginBottom: 6 }}>DURUM</Small>
      <Row style={{ flexWrap: 'wrap' }}>
        <Pill label="Açık" active={d.is_active} onPress={() => set({ is_active: true })} />
        <Pill label="Kapalı" active={!d.is_active} onPress={() => set({ is_active: false })} />
      </Row>
      {!d.is_active ? (
        <Small style={{ marginBottom: 8 }}>
          Kapalı üniversitenin adresiyle yeni hesap açılamaz ve listede görünmez. Mevcut öğrencilerin hesabı etkilenmez.
        </Small>
      ) : null}

      {touched && problem ? <Banner kind="error" text={problem} /> : null}
      {error ? <Banner kind="error" text={error} /> : null}
      <Button title="KAYDET" variant="success" icon="check" onPress={save} loading={busy} style={{ marginTop: 8 }} />
    </Sheet>
  );
}
