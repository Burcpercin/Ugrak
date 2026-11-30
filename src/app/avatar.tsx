import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AvatarConfig } from '@/lib/types';
import {
  AVATAR_BGS,
  Avatar,
  BEARD_STYLES,
  DEFAULT_AVATAR,
  EYE_STYLES,
  GLASSES_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  MOUTH_STYLES,
  SHIRTS,
  SKINS,
  TOP_STYLES,
  normalizeAvatar,
  randomAvatar,
} from '@/components/Avatar';
import { Banner, Box, Button, Chip, Field, H2, H3, Loading, Row, Screen, Small } from '@/components/ui';
import { colors } from '@/theme';
import { useLayout } from '@/lib/useLayout';
import { IconText } from '@/components/Icon';

export default function AvatarScreen() {
  const router = useRouter();
  const { ilk } = useLocalSearchParams<{ ilk?: string }>();
  const first = ilk === '1';
  const { session, profile, setProfile, ready, guestAvatar, setGuestAvatar } = useAuth();
  // Misafir de karakter oluşturabilir; karakter sadece bu cihazda saklanır.
  const guest = ready && !session;
  const [cfg, setCfg] = useState<AvatarConfig>(() => normalizeAvatar(DEFAULT_AVATAR));
  const [tab, setTab] = useState<Tab>('yuz');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isWide } = useLayout();

  useEffect(() => {
    if (profile) {
      if (profile.avatar && Object.keys(profile.avatar).length) setCfg(normalizeAvatar(profile.avatar));
      // İlk kez karakter oluşturan öğrenci misafirken yaptığı karakterle başlar.
      else if (guestAvatar) setCfg(normalizeAvatar(guestAvatar));
      setName(profile.display_name);
    } else if (guest && guestAvatar) {
      setCfg(normalizeAvatar(guestAvatar));
    }
  }, [profile?.id, guest]);

  if (!ready || (session && !profile)) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const set = <K extends keyof AvatarConfig>(k: K, v: AvatarConfig[K]) => setCfg((c) => normalizeAvatar({ ...c, [k]: v }));

  async function save() {
    setError(null);
    setBusy(true);
    try {
      if (guest) {
        await setGuestAvatar(normalizeAvatar(cfg));
        router.replace('/profil');
        return;
      }
      const trimmed = name.trim();
      if (trimmed.length < 1 || trimmed.length > 24) throw new Error('Takma ad 1-24 karakter olmalı.');
      const p = await api.updateProfile({ avatar: normalizeAvatar(cfg), display_name: trimmed });
      setProfile(p);
      router.replace(first ? '/kesfet?hosgeldin=1' : '/profil');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  // Sahne (karakter önizlemesi)
  const stage = (
    <View>
      <Box padded={false} bg="#9ED3F5">
        <View style={{ height: isWide ? 340 : 210, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: 22, left: 28, width: 46, height: 14, backgroundColor: '#fff' }} />
          <View style={{ position: 'absolute', top: 14, left: 40, width: 22, height: 10, backgroundColor: '#fff' }} />
          <View style={{ position: 'absolute', top: 40, right: 36, width: 38, height: 12, backgroundColor: '#fff' }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: isWide ? 48 : 34, backgroundColor: '#6BBF59', borderTopWidth: 3, borderColor: colors.ink }} />
          <View style={{ marginBottom: isWide ? 30 : 20 }}>
            <Avatar config={cfg} size={isWide ? 220 : 144} />
          </View>
          <View style={{ position: 'absolute', top: 10, right: 10, alignItems: 'center' }}>
            <Avatar config={cfg} size={38} framed />
            <Small style={{ color: colors.ink, marginTop: 2, fontSize: 11 }}>yorumlarda</Small>
          </View>
        </View>
      </Box>
      <Row style={{ gap: 10, marginTop: 14 }}>
        <Button small variant="accent" icon="dices" title="Rastgele" onPress={() => setCfg(randomAvatar())} />
        <Button small variant="secondary" title="Sıfırla" onPress={() => setCfg(normalizeAvatar(DEFAULT_AVATAR))} />
      </Row>
    </View>
  );

  // Seçenekler ve kaydet
  const controls = (
    <View>
      <Box>
        {guest ? (
          <IconText icon="lock" style={{ marginBottom: 12 }}>
            Misafir karakterin sadece bu cihazda saklanır. Kayıt olursan karakterin hesabına taşınır.
          </IconText>
        ) : (
          <Field label="Takma ad" value={name} onChangeText={setName} maxLength={24} />
        )}

        <Row style={{ flexWrap: 'wrap', marginTop: 2, marginBottom: 6 }}>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} active={tab === t.key} onPress={() => setTab(t.key)} />
          ))}
        </Row>

        {tab === 'yuz' ? (
          <View>
            <H3 style={styles.section}>Ten rengi</H3>
            <Swatches colors={SKINS} value={cfg.skin} onChange={(i) => set('skin', i)} />
            <H3 style={styles.section}>Gözler</H3>
            <Options opts={EYE_STYLES} value={cfg.eyes} onChange={(v) => set('eyes', v)} />
            <H3 style={styles.section}>Ağız</H3>
            <Options opts={MOUTH_STYLES} value={cfg.mouth} onChange={(v) => set('mouth', v)} />
            <H3 style={styles.section}>Sakal / bıyık</H3>
            <Options opts={BEARD_STYLES} value={cfg.beard} onChange={(v) => set('beard', v)} />
            <H3 style={styles.section}>Çil</H3>
            <Toggle value={!!cfg.freckles} onChange={(v) => set('freckles', v)} />
          </View>
        ) : null}

        {tab === 'sac' ? (
          <View>
            <H3 style={styles.section}>Saç modeli</H3>
            <Options opts={HAIR_STYLES} value={cfg.hairStyle} onChange={(v) => set('hairStyle', v)} />
            <H3 style={styles.section}>
              {cfg.hairStyle === 'bere' || cfg.hairStyle === 'kep' ? 'Saç rengi (altta kalan)' : 'Saç rengi'}
            </H3>
            <Swatches colors={HAIR_COLORS} value={cfg.hairColor} onChange={(i) => set('hairColor', i)} />
          </View>
        ) : null}

        {tab === 'kiyafet' ? (
          <View>
            <H3 style={styles.section}>Kıyafet</H3>
            <Options opts={TOP_STYLES} value={cfg.top} onChange={(v) => set('top', v)} />
            <H3 style={styles.section}>{cfg.hairStyle === 'bere' || cfg.hairStyle === 'kep' ? 'Renk (bere / kep de bu renkte)' : 'Renk'}</H3>
            <Swatches colors={SHIRTS} value={cfg.shirt} onChange={(i) => set('shirt', i)} />
          </View>
        ) : null}

        {tab === 'aksesuar' ? (
          <View>
            <H3 style={styles.section}>Gözlük</H3>
            <Options opts={GLASSES_STYLES} value={cfg.glassesType} onChange={(v) => set('glassesType', v)} />
            <H3 style={styles.section}>Takılar</H3>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip icon="headphones" label="Kulaklık" active={!!cfg.headphones} onPress={() => set('headphones', !cfg.headphones)} />
              <Chip label="Küpe" active={!!cfg.earring} onPress={() => set('earring', !cfg.earring)} />
              <Chip label="Atkı" active={!!cfg.scarf} onPress={() => set('scarf', !cfg.scarf)} />
            </Row>
            <H3 style={styles.section}>Arka plan (yorumlarda)</H3>
            <Swatches colors={AVATAR_BGS} value={cfg.bg ?? 0} onChange={(i) => set('bg', i)} />
          </View>
        ) : null}
      </Box>

      {error ? (
        <View style={{ marginTop: 14 }}>
          <Banner kind="error" text={error} />
        </View>
      ) : null}

      <Row style={{ gap: 12, marginTop: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button title={first ? 'TAMAM, BAŞLA!' : 'KAYDET'} variant="success" onPress={save} loading={busy} style={{ flexGrow: 1 }} />
        {!first ? <Button small variant="secondary" title="Vazgeç" onPress={() => router.back()} /> : null}
      </Row>
    </View>
  );

  return (
    <Screen maxWidth={isWide ? 1000 : 480} contentStyle={{ paddingTop: isWide ? 40 : 16 }}>
      <H2 style={{ marginBottom: 4, fontSize: isWide ? 36 : 26 }}>{first ? 'Karakterini oluştur' : 'Karakterini düzenle'}</H2>
      <Small style={{ marginBottom: 18 }}>
        {guest ? 'Uygulamada bu pixel karakterle gezeceksin.' : 'Yorumlarda bu pixel karakterle görüneceksin.'}
      </Small>
      {isWide ? (
        <Row style={{ gap: 28, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{stage}</View>
          <View style={{ flex: 1 }}>{controls}</View>
        </Row>
      ) : (
        <View style={{ gap: 16 }}>
          {stage}
          {controls}
        </View>
      )}
    </Screen>
  );
}

function Swatches({ colors: list, value, onChange }: { colors: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <Row style={{ flexWrap: 'wrap', gap: 10 }}>
      {list.map((c, i) => (
        <Pressable
          key={c}
          onPress={() => onChange(i)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === i }}
          style={{
            width: 36,
            height: 36,
            backgroundColor: c,
            borderWidth: 3,
            borderColor: colors.ink,
            transform: [{ translateY: value === i ? -3 : 0 }], // hep tanımlı (bkz. ui.tsx Box notu)
          }}
        >
          {value === i ? (
            <View style={{ position: 'absolute', bottom: -9, left: 11, width: 8, height: 4, backgroundColor: colors.ink }} />
          ) : null}
        </Pressable>
      ))}
    </Row>
  );
}

const styles = { section: { fontSize: 18, marginTop: 8, marginBottom: 8 } };

type Tab = 'yuz' | 'sac' | 'kiyafet' | 'aksesuar';
const TABS: { key: Tab; label: string }[] = [
  { key: 'yuz', label: 'Yüz' },
  { key: 'sac', label: 'Saç' },
  { key: 'kiyafet', label: 'Kıyafet' },
  { key: 'aksesuar', label: 'Aksesuar' },
];

function Options<T extends string>({ opts, value, onChange }: { opts: { key: T; label: string }[]; value: T | undefined; onChange: (v: T) => void }) {
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      {opts.map((o) => (
        <Chip key={o.key} label={o.label} active={value === o.key} onPress={() => onChange(o.key)} />
      ))}
    </Row>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      <Chip label="Yok" active={!value} onPress={() => onChange(false)} />
      <Chip label="Var" active={value} onPress={() => onChange(true)} />
    </Row>
  );
}
