import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text, TextInput } from '@/components/native';
import { api, errorMessage } from '@/lib/api';
import { findBlocked, maskTerm, normalizeText, parseTerms, type BlockedTerm } from '@/lib/profanity';
import { Pill } from '@/components/PanelKit';
import { Banner, Box, Button, H3, Loading, Row, Small } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { colors, fonts } from '@/theme';
import { t } from '@/i18n';

// =====================================================================
// Yasaklı ifadeler (20_profanity_filter). Liste varsayılan olarak maskeli
// görünür (s****r); dokununca açılır. Silme anında yapılır, birkaç saniye
// "Geri al" ile geri eklenebilir. "Dene" kutusu aynı eşleşme kuralını
// (src/lib/profanity.ts = veritabanındaki contains_blocked) burada çalıştırır.
// =====================================================================

type Mode = BlockedTerm['mode'];
type Filter = 'hepsi' | Mode;
const PAGE = 20;
const MODE_LABEL: Record<Mode, string> = { exact: 'Kelimenin tamamı', prefix: 'Başı' };

export function BlockedTerms() {
  const [terms, setTerms] = useState<BlockedTerm[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setTerms(await api.adminBlockedTerms());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    if (open && !terms) void reload();
  }, [open, terms, reload]);

  return (
    <Box style={{ marginTop: 22 }} bg={colors.paper}>
      <Row style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <H3 style={{ fontSize: 20 }}>Yasaklı ifadeler</H3>
          <Small>Yorum, cevap, şikayet notu, takma ad, kampanya ve başvuru metinlerinde bu ifadeler varsa kayıt engellenir.</Small>
        </View>
        <Button small variant="secondary" title={open ? 'Gizle' : 'Listeyi aç'} onPress={() => setOpen((v) => !v)} />
      </Row>
      {open ? (
        <View style={{ marginTop: 12 }}>
          {error ? <Banner kind="error" text={error} /> : null}
          {msg ? <Banner kind="ok" text={msg} /> : null}
          <AddTerms
            onDone={async (text) => {
              setMsg(text);
              await reload();
            }}
          />
          <TryBox terms={terms ?? []} />
          {!terms && !error ? <Loading /> : null}
          {terms ? <TermList terms={terms} reload={reload} onError={setError} /> : null}
        </View>
      ) : null}
    </Box>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <Text style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink, marginTop: 6, marginBottom: 6 }}>{children}</Text>;
}

const inputStyle = () => ({
  borderWidth: 3,
  borderColor: colors.ink,
  backgroundColor: colors.card,
  color: colors.ink,
  paddingHorizontal: 10,
  paddingVertical: 9,
  fontSize: 15,
});

function AddTerms({ onDone }: { onDone: (msg: string) => Promise<void> }) {
  const [raw, setRaw] = useState('');
  const [mode, setMode] = useState<Mode>('prefix');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseTerms(raw);

  async function add() {
    if (!parsed.ok.length || parsed.bad.length) return;
    setBusy(true);
    setError(null);
    const failed: string[] = [];
    for (const term of parsed.ok) {
      try {
        await api.adminSetBlockedTerm(term, mode, true);
      } catch (e) {
        failed.push(`${maskTerm(term)}: ${errorMessage(e)}`);
      }
    }
    setBusy(false);
    const added = parsed.ok.length - failed.length;
    if (failed.length) setError(failed.join('\n'));
    else setRaw('');
    if (added) await onDone(t('{0} ifade eklendi.', added));
  }

  return (
    <View style={{ marginBottom: 14 }}>
      <SectionLabel>YENİ İFADE</SectionLabel>
      <TextInput
        value={raw}
        onChangeText={setRaw}
        onSubmitEditing={add}
        placeholder="kelime1, kelime2, kelime3"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Eklenecek ifadeler"
        style={[inputStyle(), raw && parsed.bad.length ? { borderColor: colors.red } : null]}
      />
      <Small style={{ marginTop: 4, color: raw && parsed.bad.length ? colors.red : colors.muted }}>
        {raw && parsed.bad.length
          ? t('Sadece harf, 2-30 karakter ve tek kelime olmalı: {0}', parsed.bad.join(', '))
          : 'Birden fazla ifadeyi virgülle ayırarak tek seferde ekleyebilirsin.'}
      </Small>
      <Row style={{ flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
        <Pill label="Başı" active={mode === 'prefix'} onPress={() => setMode('prefix')} />
        <Pill label="Kelimenin tamamı" active={mode === 'exact'} onPress={() => setMode('exact')} />
        <Button
          small
          icon="circle-plus"
          title={parsed.ok.length > 1 ? t('{0} İFADE EKLE', parsed.ok.length) : 'EKLE'}
          loading={busy}
          disabled={!parsed.ok.length || parsed.bad.length > 0}
          onPress={add}
          style={{ marginBottom: 8 }}
        />
      </Row>
      <Small>
        “Başı”: o kelimeyle başlayan her kelime (ekli hâller dahil). “Kelimenin tamamı”: sadece o kelime. Büyük harf, ş/ç/ğ/ü/ö ve s1k,
        @mk gibi yazımlar otomatik eşleşir. Masum kelimeleri yakalamamak için kısa kökleri “kelimenin tamamı” olarak ekle.
      </Small>
      {error ? <Banner kind="error" text={error} /> : null}
    </View>
  );
}

function TryBox({ terms }: { terms: BlockedTerm[] }) {
  const [text, setText] = useState('');
  const hit = text.trim() ? findBlocked(text, terms) : null;
  const hitMode = hit ? terms.find((x) => x.term === hit)?.mode : undefined;
  return (
    <View style={{ marginBottom: 14 }}>
      <SectionLabel>DENE</SectionLabel>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Bir cümle yaz, engellenip engellenmeyeceğini gör"
        autoCorrect={false}
        accessibilityLabel="Denenecek metin"
        style={inputStyle()}
      />
      {text.trim() ? (
        <Row style={{ gap: 6, marginTop: 6 }}>
          <Icon name={hit ? 'ban' : 'check'} size={16} color={hit ? colors.red : colors.green} strokeWidth={2.5} />
          <Small style={{ color: colors.ink, fontWeight: '700', flex: 1 }}>
            {hit ? t('Engellenir: “{0}” ({1})', hit, MODE_LABEL[hitMode ?? 'exact']) : 'Engellenmez, kaydedilir.'}
          </Small>
        </Row>
      ) : null}
    </View>
  );
}

function TermList({ terms, reload, onError }: { terms: BlockedTerm[]; reload: () => Promise<void>; onError: (m: string | null) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('hepsi');
  const [limit, setLimit] = useState(PAGE);
  const [revealAll, setRevealAll] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [undo, setUndo] = useState<BlockedTerm | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (undoTimer.current ? clearTimeout(undoTimer.current) : undefined), []);

  const needle = normalizeText(q.trim());
  const shown = useMemo(
    () =>
      [...terms]
        .filter((x) => (filter === 'hepsi' || x.mode === filter) && (!needle || x.term.includes(needle)))
        .sort((a, b) => a.term.localeCompare(b.term, 'tr')),
    [terms, filter, needle],
  );
  useEffect(() => setLimit(PAGE), [filter, needle]);

  async function remove(x: BlockedTerm) {
    setBusy(x.term);
    onError(null);
    try {
      await api.adminSetBlockedTerm(x.term, x.mode, false);
      setUndo(x);
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = setTimeout(() => setUndo(null), 8000);
      await reload();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    if (!undo) return;
    const x = undo;
    setUndo(null);
    try {
      await api.adminSetBlockedTerm(x.term, x.mode, true);
      await reload();
    } catch (e) {
      onError(errorMessage(e));
    }
  }

  const isOpen = (term: string) => revealAll || revealed.has(term);
  const toggle = (term: string) =>
    setRevealed((s) => {
      const n = new Set(s);
      if (n.has(term)) n.delete(term);
      else n.add(term);
      return n;
    });

  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <SectionLabel>{t('LİSTE ({0})', terms.length)}</SectionLabel>
        <Pressable
          onPress={() => setRevealAll((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ checked: revealAll }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
        >
          <Icon name={revealAll ? 'eye-off' : 'eye'} size={16} color={colors.link} />
          <Text style={{ color: colors.link, fontWeight: '700', fontSize: 14 }}>{revealAll ? 'Hepsini gizle' : 'Hepsini göster'}</Text>
        </Pressable>
      </Row>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Listede ara"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Listede ara"
        style={[inputStyle(), { marginBottom: 8 }]}
      />
      <Row style={{ flexWrap: 'wrap' }}>
        <Pill label="Tümü" active={filter === 'hepsi'} onPress={() => setFilter('hepsi')} />
        <Pill label="Kelimenin tamamı" active={filter === 'exact'} onPress={() => setFilter('exact')} />
        <Pill label="Başı" active={filter === 'prefix'} onPress={() => setFilter('prefix')} />
      </Row>

      {undo ? (
        <Row style={{ gap: 10, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.card, padding: 8, marginBottom: 8 }}>
          <Small style={{ flex: 1, color: colors.ink }}>{t('“{0}” silindi.', isOpen(undo.term) ? undo.term : maskTerm(undo.term))}</Small>
          <Button small variant="secondary" icon="undo-2" title="Geri al" onPress={restore} />
        </Row>
      ) : null}

      {shown.length === 0 ? <Small style={{ marginVertical: 8 }}>Aramana uyan ifade yok.</Small> : null}
      {shown.slice(0, limit).map((x) => (
        <Row key={x.term} style={{ gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.divider }}>
          <Pressable
            onPress={() => toggle(x.term)}
            accessibilityRole="button"
            accessibilityLabel={isOpen(x.term) ? x.term : t('Gizli ifade, göstermek için dokun')}
            style={{ flex: 1, minWidth: 0, paddingVertical: 2 }}
          >
            <Text raw style={{ fontSize: 15, color: colors.ink, fontWeight: '700', letterSpacing: isOpen(x.term) ? 0 : 1 }}>
              {isOpen(x.term) ? x.term : maskTerm(x.term)}
            </Text>
          </Pressable>
          <View style={{ borderWidth: 1, borderColor: colors.ink, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: x.mode === 'prefix' ? colors.blueSoft : colors.grey }}>
            <Small style={{ color: colors.ink, fontSize: 12 }}>{MODE_LABEL[x.mode]}</Small>
          </View>
          <Pressable
            onPress={() => remove(x)}
            disabled={busy === x.term}
            accessibilityRole="button"
            accessibilityLabel={t('{0} sil', isOpen(x.term) ? x.term : maskTerm(x.term))}
            hitSlop={8}
            style={{ padding: 6, opacity: busy === x.term ? 0.4 : 1 }}
          >
            <Icon name="trash-2" size={17} color={colors.red} />
          </Pressable>
        </Row>
      ))}
      {shown.length > limit ? (
        <Button
          small
          variant="secondary"
          icon="chevron-down"
          title={t('Daha fazla göster ({0})', shown.length - limit)}
          onPress={() => setLimit((l) => l + PAGE)}
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
        />
      ) : null}
      <Small style={{ marginTop: 8 }}>Satıra dokununca ifade görünür. Silinen ifade birkaç saniye içinde geri alınabilir.</Small>
    </View>
  );
}
