import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AvatarColor, AvatarConfig } from '@/lib/types';
import {
  AVATAR_BGS,
  Avatar,
  BEARD_STYLES,
  DEFAULT_AVATAR,
  EXTRA_COLORS,
  EYE_COLORS,
  EYE_STYLES,
  FRAME_COLORS,
  GLASSES_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  MOUTH_STYLES,
  SHIRTS,
  SKINS,
  TOP_STYLES,
  normalizeAvatar,
  randomAvatar,
  resolveColor,
  shade,
} from '@/components/Avatar';
import { Banner, Box, Button, Field, H2, Loading, Row, Screen, Small } from '@/components/ui';
import { Icon, IconText, type IconName } from '@/components/Icon';
import { LIME, activeTheme, colors, fonts } from '@/theme';
import { useLayout } from '@/lib/useLayout';

// =====================================================================
// Karakter düzenleme. Seçenekler küçük karakter önizlemeleriyle gösterilir;
// renkler hazır listeden ya da "Daha fazla renk"ten (serbest #RRGGBB) seçilir.
// Kayıt öncesi normalizeAvatar ile düzeltilir; veritabanı kuralı aynısıdır (22_avatar_v3).
// =====================================================================

type Tab = 'yuz' | 'sac' | 'kiyafet' | 'aksesuar' | 'arka';
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'yuz', label: 'Yüz', icon: 'smile' },
  { key: 'sac', label: 'Saç', icon: 'scissors' },
  { key: 'kiyafet', label: 'Kıyafet', icon: 'shirt' },
  { key: 'aksesuar', label: 'Aksesuar', icon: 'glasses' },
  { key: 'arka', label: 'Arka plan', icon: 'image' },
];

export default function AvatarScreen() {
  const router = useRouter();
  const { ilk } = useLocalSearchParams<{ ilk?: string }>();
  const first = ilk === '1';
  const { session, profile, setProfile, ready, guestAvatar, setGuestAvatar } = useAuth();
  // Misafir de karakter oluşturabilir; karakter sadece bu cihazda saklanır.
  const guest = ready && !session;
  const [cfg, setCfg] = useState<AvatarConfig>(() => normalizeAvatar(DEFAULT_AVATAR));
  const [history, setHistory] = useState<AvatarConfig[]>([]);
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

  // Her değişiklik geri alınabilir (son 30 adım)
  const change = (next: AvatarConfig) => {
    setHistory((h) => [...h.slice(-29), cfg]);
    setCfg(normalizeAvatar(next));
  };
  const set = <K extends keyof AvatarConfig>(k: K, v: AvatarConfig[K]) => change({ ...cfg, [k]: v });
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setCfg(prev);
  };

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

  const hat = cfg.hairStyle === 'bere' || cfg.hairStyle === 'kep';

  // ---------------------------------------------------------------- sahne
  const stage = (
    <View>
      <Stage cfg={cfg} big={isWide} />
      <Row style={{ gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        <Button small variant="accent" icon="dices" title="Rastgele" onPress={() => change(randomAvatar())} />
        <Button
          small
          variant="secondary"
          icon="undo-2"
          title="Geri al"
          onPress={undo}
          disabled={history.length === 0}
          accessibilityHint="Son değişikliği geri alır"
        />
        <Button small variant="secondary" title="Sıfırla" onPress={() => change(normalizeAvatar(DEFAULT_AVATAR))} />
      </Row>
      {/* Uygulamada nasıl görüneceği */}
      <Box style={{ marginTop: 16 }} bg={colors.paper}>
        <Small style={{ marginBottom: 10 }}>Uygulamada böyle görüneceksin</Small>
        <Row style={{ gap: 14, alignItems: 'center' }}>
          <Avatar config={cfg} size={44} framed />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: 18, color: colors.ink }}>
              {(guest ? 'Misafir' : name.trim()) || 'Takma adın'}
            </Text>
            <Small numberOfLines={1}>“Priz bol, çayı da güzel.” · yorum kartında</Small>
          </View>
          <Avatar config={cfg} size={30} framed />
        </Row>
      </Box>
    </View>
  );

  // ---------------------------------------------------------------- seçenekler
  const panel = (
    <View>
      {tab === 'yuz' ? (
        <View>
          <Section title="Ten rengi">
            <ColorPicker list={SKINS} value={cfg.skin} onChange={(v) => set('skin', v)} label="Ten rengi" />
          </Section>
          <Section title="Göz şekli">
            <OptionGrid opts={EYE_STYLES} value={cfg.eyes} base={cfg} field="eyes" onChange={(v) => set('eyes', v)} zoom />
          </Section>
          <Section title="Göz rengi">
            <ColorPicker list={EYE_COLORS} value={cfg.eyeColor ?? 0} onChange={(v) => set('eyeColor', v)} label="Göz rengi" />
          </Section>
          <Section title="Ağız">
            <OptionGrid opts={MOUTH_STYLES} value={cfg.mouth} base={cfg} field="mouth" onChange={(v) => set('mouth', v)} zoom />
          </Section>
          <Section title="Sakal / bıyık">
            <OptionGrid opts={BEARD_STYLES} value={cfg.beard} base={cfg} field="beard" onChange={(v) => set('beard', v)} zoom />
          </Section>
          <Section title="Ayrıntılar">
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Toggle label="Allık" value={!!cfg.blush} onChange={(v) => set('blush', v)} />
              <Toggle label="Çil" value={!!cfg.freckles} onChange={(v) => set('freckles', v)} />
            </Row>
          </Section>
        </View>
      ) : null}

      {tab === 'sac' ? (
        <View>
          <Section title="Saç modeli">
            <OptionGrid opts={HAIR_STYLES} value={cfg.hairStyle} base={cfg} field="hairStyle" onChange={(v) => set('hairStyle', v)} />
          </Section>
          {cfg.hairStyle !== 'kel' ? (
            <Section title={hat ? 'Saç rengi (şapkanın altında kalan)' : 'Saç rengi'}>
              <ColorPicker list={HAIR_COLORS} value={cfg.hairColor} onChange={(v) => set('hairColor', v)} label="Saç rengi" />
            </Section>
          ) : (
            <Section title="Kaş rengi">
              <ColorPicker list={HAIR_COLORS} value={cfg.hairColor} onChange={(v) => set('hairColor', v)} label="Kaş rengi" />
            </Section>
          )}
          {hat ? (
            <Section title={cfg.hairStyle === 'bere' ? 'Bere rengi' : 'Kep rengi'}>
              <ColorPicker
                list={SHIRTS}
                value={cfg.hatColor ?? shade(resolveColor(cfg.shirt, SHIRTS, SHIRTS[0]), -40)}
                onChange={(v) => set('hatColor', v)}
                label="Şapka rengi"
              />
            </Section>
          ) : null}
        </View>
      ) : null}

      {tab === 'kiyafet' ? (
        <View>
          <Section title="Kıyafet">
            <OptionGrid opts={TOP_STYLES} value={cfg.top} base={cfg} field="top" onChange={(v) => set('top', v)} />
          </Section>
          <Section title="Renk">
            <ColorPicker list={SHIRTS} value={cfg.shirt} onChange={(v) => set('shirt', v)} label="Kıyafet rengi" />
          </Section>
        </View>
      ) : null}

      {tab === 'aksesuar' ? (
        <View>
          <Section title="Gözlük">
            <OptionGrid
              opts={GLASSES_STYLES}
              value={cfg.glassesType}
              base={cfg}
              field="glassesType"
              onChange={(v) => set('glassesType', v)}
              zoom
            />
          </Section>
          {cfg.glassesType && cfg.glassesType !== 'yok' ? (
            <Section title="Çerçeve rengi">
              <ColorPicker list={FRAME_COLORS} value={cfg.glassesColor ?? 0} onChange={(v) => set('glassesColor', v)} label="Çerçeve rengi" />
            </Section>
          ) : null}
          <Section title="Takılar">
            <Row style={{ flexWrap: 'wrap', gap: 8 }}>
              <Toggle label="Kulaklık" icon="headphones" value={!!cfg.headphones} onChange={(v) => set('headphones', v)} />
              <Toggle label="Atkı" value={!!cfg.scarf} onChange={(v) => set('scarf', v)} />
              <Toggle label="Küpe" value={!!cfg.earring} onChange={(v) => set('earring', v)} />
            </Row>
          </Section>
          {cfg.headphones ? (
            <Section title="Kulaklık rengi">
              <ColorPicker list={SHIRTS} value={cfg.headphoneColor ?? '#3A4252'} onChange={(v) => set('headphoneColor', v)} label="Kulaklık rengi" />
            </Section>
          ) : null}
          {cfg.scarf ? (
            <Section title="Atkı rengi">
              <ColorPicker list={SHIRTS} value={cfg.scarfColor ?? 4} onChange={(v) => set('scarfColor', v)} label="Atkı rengi" />
            </Section>
          ) : null}
        </View>
      ) : null}

      {tab === 'arka' ? (
        <Section title="Arka plan (yorumlarda ve profilde)">
          <ColorPicker list={AVATAR_BGS} value={cfg.bg ?? 0} onChange={(v) => set('bg', v)} label="Arka plan" />
        </Section>
      ) : null}
    </View>
  );

  const controls = (
    <View>
      <Box padded={false}>
        <View style={{ padding: 16, paddingBottom: 6 }}>
          {guest ? (
            <IconText icon="lock" style={{ marginBottom: 12 }}>
              Misafir karakterin sadece bu cihazda saklanır. Kayıt olursan karakterin hesabına taşınır.
            </IconText>
          ) : (
            <Field label="Takma ad" value={name} onChangeText={setName} maxLength={24} />
          )}
        </View>
        {/* Sekmeler */}
        <View
          accessibilityRole="tablist"
          style={{ flexDirection: 'row', borderTopWidth: 3, borderBottomWidth: 3, borderColor: colors.ink, backgroundColor: colors.paper }}
        >
          {TABS.map((t, i) => {
            const on = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
                accessibilityLabel={t.label}
                style={({ hovered }: any) => ({
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 10,
                  gap: 3,
                  borderLeftWidth: i === 0 ? 0 : 2,
                  borderColor: colors.ink,
                  backgroundColor: on ? colors.orange : hovered ? colors.orangeSoft : 'transparent',
                })}
              >
                <Icon name={t.icon} size={18} color={colors.ink} />
                {isWide || on ? (
                  <Text style={{ fontFamily: fonts.pixel, fontSize: 14, color: colors.ink }} numberOfLines={1}>
                    {t.label}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <View style={{ padding: 16, paddingTop: 6 }}>{panel}</View>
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
    <Screen maxWidth={isWide ? 1080 : 520} contentStyle={{ paddingTop: isWide ? 36 : 16 }}>
      <H2 style={{ marginBottom: 4, fontSize: isWide ? 36 : 26 }}>{first ? 'Karakterini oluştur' : 'Karakterini düzenle'}</H2>
      <Small style={{ marginBottom: 18 }}>
        {guest ? 'Uygulamada bu pixel karakterle gezeceksin.' : 'Yorumlarda bu pixel karakterle görüneceksin.'}
      </Small>
      {isWide ? (
        <Row style={{ gap: 28, alignItems: 'flex-start' }}>
          <View style={{ width: 400 }}>{stage}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{controls}</View>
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

// ---------------------------------------------------------------- sahne
/** Gündüz (açık tema) ya da gece (koyu tema) pixel manzara üzerinde karakter. */
function Stage({ cfg, big }: { cfg: AvatarConfig; big: boolean }) {
  const night = activeTheme === 'koyu';
  const h = big ? 360 : 230;
  const sky = night ? '#1B2550' : '#9ED3F5';
  const ground = night ? '#2E5A3A' : '#6BBF59';
  const groundDark = night ? '#244A2F' : '#58A847';
  return (
    <Box padded={false} bg={sky}>
      <View style={{ height: h, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
        {night ? (
          <>
            {/* ay ve yıldızlar */}
            <View style={{ position: 'absolute', top: 24, right: 34, width: 30, height: 30, backgroundColor: '#F4F1DE' }} />
            <View style={{ position: 'absolute', top: 24, right: 26, width: 14, height: 14, backgroundColor: sky }} />
            {[
              [30, 28], [70, 60], [120, 22], [180, 48], [60, 110], [230, 90], [150, 120],
            ].map(([l, t], i) => (
              <View key={i} style={{ position: 'absolute', left: l, top: t, width: 4, height: 4, backgroundColor: i % 2 ? LIME : '#FFFFFF' }} />
            ))}
          </>
        ) : (
          <>
            <View style={{ position: 'absolute', top: 26, left: 28, width: 54, height: 14, backgroundColor: '#fff' }} />
            <View style={{ position: 'absolute', top: 16, left: 42, width: 26, height: 10, backgroundColor: '#fff' }} />
            <View style={{ position: 'absolute', top: 54, right: 36, width: 44, height: 12, backgroundColor: '#fff' }} />
            <View style={{ position: 'absolute', top: 46, right: 48, width: 20, height: 8, backgroundColor: '#fff' }} />
          </>
        )}
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: big ? 52 : 36,
            backgroundColor: ground,
            borderTopWidth: 3,
            borderColor: '#14182B',
          }}
        >
          <View style={{ flexDirection: 'row', gap: 18, marginTop: 8, marginLeft: 12 }}>
            {Array.from({ length: 14 }).map((_, i) => (
              <View key={i} style={{ width: 6, height: 4, backgroundColor: groundDark }} />
            ))}
          </View>
        </View>
        <View style={{ marginBottom: big ? 30 : 20 }}>
          <Avatar config={cfg} size={big ? 230 : 150} />
        </View>
      </View>
    </Box>
  );
}

// ---------------------------------------------------------------- yardımcılar
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink, marginBottom: 8 }}>{title}</Text>
      {children}
    </View>
  );
}

/** Her seçeneği o seçenekle çizilmiş küçük bir karakterle gösterir. zoom: yüze yakınlaştır. */
function OptionGrid<K extends keyof AvatarConfig, T extends string>({
  opts,
  value,
  base,
  field,
  onChange,
  zoom,
}: {
  opts: { key: T; label: string }[];
  value: T | undefined;
  base: AvatarConfig;
  field: K;
  onChange: (v: T) => void;
  zoom?: boolean;
}) {
  const size = zoom ? 96 : 60;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {opts.map((o) => {
        const on = value === o.key;
        const preview = { ...base, [field]: o.key } as AvatarConfig;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
            accessibilityLabel={o.label}
            style={({ hovered }: any) => ({
              width: 84,
              alignItems: 'center',
              borderWidth: on ? 3 : 2,
              borderColor: on ? colors.ink : hovered ? colors.ink : colors.divider,
              backgroundColor: on ? colors.orangeSoft : colors.card,
              paddingTop: 6,
              paddingBottom: 6,
              transform: [{ translateY: on ? -2 : 0 }],
            })}
          >
            {/* yakınlaştırmada karakterin yüzü görünür, gövde kesilir */}
            <View style={{ width: 66, height: zoom ? 56 : 66, overflow: 'hidden', alignItems: 'center' }}>
              <View style={{ marginTop: zoom ? -size * 0.14 : 0 }}>
                <Avatar config={preview} size={size} />
              </View>
            </View>
            <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 14, textAlign: 'center', color: colors.ink, fontWeight: on ? '700' : '400', marginTop: 4, paddingHorizontal: 3 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Hazır renkler + "Daha fazla renk" (serbest renk olarak kaydedilir). */
function ColorPicker({
  list,
  value,
  onChange,
  label,
}: {
  list: string[];
  value: AvatarColor | undefined;
  onChange: (v: AvatarColor) => void;
  label: string;
}) {
  const current = resolveColor(value, list, list[0]);
  const custom = typeof value === 'string' && !list.includes(current);
  const [more, setMore] = useState(custom);
  const extras = useMemo(() => EXTRA_COLORS.filter((c) => !list.includes(c)), [list]);
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((c, i) => (
          <Swatch key={c + i} color={c} on={current === c} onPress={() => onChange(i)} label={`${label} ${i + 1}`} />
        ))}
        <Pressable
          onPress={() => setMore((m) => !m)}
          accessibilityRole="button"
          accessibilityState={{ expanded: more }}
          accessibilityLabel="Daha fazla renk"
          style={({ hovered }: any) => ({
            height: 34,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: more || hovered ? colors.orangeSoft : colors.card,
          })}
        >
          <Icon name="palette" size={15} color={colors.ink} />
          <Text style={{ fontSize: 13, color: colors.ink, fontWeight: '700' }}>{more ? 'Daha az' : 'Daha fazla renk'}</Text>
        </Pressable>
      </View>
      {more ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, maxWidth: 12 * 30 }}>
          {extras.map((c) => (
            <Swatch key={c} color={c} small on={current === c} onPress={() => onChange(c)} label={`${label} ${c}`} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Swatch({ color, on, onPress, label, small }: { color: string; on: boolean; onPress: () => void; label: string; small?: boolean }) {
  const s = small ? 24 : 34;
  // Seçili işaretin rengi: açık renklerde koyu, koyu renklerde açık
  const n = parseInt(color.slice(1), 16);
  const light = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
      accessibilityLabel={label}
      hitSlop={small ? 3 : 0}
      style={{
        width: s,
        height: s,
        backgroundColor: color,
        borderWidth: on ? 3 : 2,
        borderColor: colors.ink,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ translateY: on ? -2 : 0 }],
        shadowColor: colors.ink,
        shadowOffset: { width: on ? 2 : 0, height: on ? 2 : 0 },
        shadowOpacity: on ? 1 : 0,
        shadowRadius: 0,
      }}
    >
      {on ? <Icon name="check" size={small ? 12 : 16} color={light ? '#14182B' : '#FFFFFF'} /> : null}
    </Pressable>
  );
}

function Toggle({ label, value, onChange, icon }: { label: string; value: boolean; onChange: (v: boolean) => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      aria-checked={value}
      accessibilityLabel={label}
      style={({ hovered }: any) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: value ? colors.orange : hovered ? colors.orangeSoft : colors.card,
      })}
    >
      <View
        style={{
          width: 16,
          height: 16,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: value ? colors.ink : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {value ? <Icon name="check" size={11} color={colors.orange} /> : null}
      </View>
      {icon ? <Icon name={icon} size={15} color={colors.ink} /> : null}
      <Text style={{ fontFamily: fonts.pixel, fontSize: 15, color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}
