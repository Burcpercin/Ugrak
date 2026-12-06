import React, { useRef } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, isDemo } from '@/lib/api';
import { isNative } from '@/lib/useLayout';
import { colors, fonts, LIME } from '@/theme';
import { Logo } from './Brand';
import { Avatar } from './Avatar';
import { useAuth } from '@/lib/auth';
import { Badge, Box, H3, P, Row, Small } from './ui';
import { Icon, IconText, type IconName } from './Icon';
import { LangMenu } from './LangSwitch';
import { BanNotice } from './Moderation';

export type NavItem = { key: string; label: string };

/** Mekan ve admin panellerinin ortak iskeleti (masaüstü öncelikli, mobilde de çalışır). */
export function PanelShell({
  title,
  roleLabel,
  nav,
  active,
  onNav,
  header,
  children,
}: {
  title: string;
  roleLabel: string;
  nav: NavItem[];
  active: string;
  onNav: (k: string) => void;
  /** Kenar çubuğunda rol etiketinin altında (ör. mekan seçici) */
  header?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { profile, avatar, ban } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 860;
  const signOut = async () => {
    await api.signOut();
    router.replace('/giris');
  };

  // Telefonda sekmeler yatay kayar: seçili sekme ekranın dışında kalmasın
  const navScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const navList = nav.map((n) => {
    const on = n.key === active;
    return (
      <Pressable
        key={n.key}
        onPress={() => onNav(n.key)}
        onLayout={on && !wide ? (e) => navScroll.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 40), animated: false }) : undefined}
        style={{
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderWidth: 3,
          // Kenar çubuğu iki temada da koyu: seçili sekme her zaman parlak limon
          borderColor: on ? LIME : 'transparent',
          backgroundColor: on ? LIME : 'transparent',
          marginBottom: wide ? 4 : 0,
          marginRight: wide ? 0 : 8,
        }}
      >
        <Text style={{ fontFamily: fonts.pixel, fontSize: 18, color: on ? NIGHT_INK : '#fff' }}>{n.label}</Text>
      </Pressable>
    );
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {isDemo ? (
        <View style={{ backgroundColor: colors.orange, borderBottomWidth: 3, borderColor: colors.ink, paddingTop: 6 + (isNative ? insets.top : 0), paddingBottom: 6, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.ink, textAlign: 'center' }}>
            DEMO MODU · Veriler bu cihazda tutulur, mailler demo gelen kutusuna düşer
          </Text>
        </View>
      ) : isNative ? (
        <View style={{ height: insets.top, backgroundColor: colors.night }} />
      ) : null}

      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View
          style={{
            backgroundColor: colors.night,
            width: wide ? 236 : undefined,
            padding: 16,
          }}
        >
          <View style={wide ? { flex: 1 } : undefined}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: wide ? 18 : 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Logo size={22} onDark />
              <Text style={{ fontFamily: fonts.pixel, color: LIME, marginTop: 6, fontSize: 17 }}>{roleLabel}</Text>
            </View>
            {!wide ? (
              // Dar ekranda (telefon) kenar menüsü yok: dil, uygulamaya dönüş ve çıkış burada (iki satır).
              <View style={{ alignItems: 'flex-end', gap: 8 }}>
                <LangMenu onDark compact />
                <Row style={{ gap: 8 }}>
                  <SideButton icon="arrow-left" label="Uygulama" onPress={() => router.replace('/kesfet')} role="link" />
                  <SideButton icon="log-out" label="Çıkış" onPress={signOut} />
                </Row>
              </View>
            ) : null}
          </Row>
          {header ? <View style={{ marginBottom: wide ? 16 : 10 }}>{header}</View> : null}
          {wide ? (
            <View>{navList}</View>
          ) : (
            <ScrollView ref={navScroll} horizontal showsHorizontalScrollIndicator={false}>
              {navList}
            </ScrollView>
          )}
          </View>
          {wide ? (
            // Hesap kısmı kenar çubuğunun en altına sabit
            <View style={{ borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.18)', paddingTop: 14, gap: 12 }}>
              {/* Mekan sahibi / admin de karakterini değiştirebilir */}
              <Pressable
                onPress={() => router.push('/avatar')}
                accessibilityRole="link"
                accessibilityLabel="Karakterimi düzenle"
                style={({ hovered }: any) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 6,
                  marginHorizontal: -6,
                  backgroundColor: hovered ? 'rgba(255,255,255,0.07)' : 'transparent',
                })}
              >
                <Avatar config={avatar} size={36} framed bg={colors.orangeSoft} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text raw numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: 17, color: '#fff' }}>
                    {profile?.display_name ?? ''}
                  </Text>
                  <Small style={{ color: 'rgba(255,255,255,0.65)' }}>Karakterimi düzenle</Small>
                </View>
                <Icon name="pencil" size={15} color="rgba(255,255,255,0.65)" />
              </Pressable>
              <View style={{ alignSelf: 'flex-start' }}>
                <LangMenu onDark compact />
              </View>
              <Row style={{ gap: 8 }}>
                <SideButton icon="arrow-left" label="Uygulama" onPress={() => router.replace('/kesfet')} role="link" grow />
                <SideButton icon="log-out" label="Çıkış" onPress={signOut} grow />
              </Row>
            </View>
          ) : null}
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: wide ? 28 : 16, paddingBottom: 60 + (isNative ? insets.bottom : 0) }}>
          <View style={{ maxWidth: 980, width: '100%' }}>
            <Text style={{ fontFamily: fonts.pixel, fontSize: wide ? 36 : 29, color: colors.ink, marginBottom: 16 }}>
              {title}
            </Text>
            {ban ? <BanNotice ban={ban} owner={profile?.role === 'venue_owner'} /> : null}
            {children}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const NIGHT_INK = '#14182B';

/** Koyu kenar çubuğundaki küçük çerçeveli düğme (Uygulama / Çıkış) */
function SideButton({
  icon,
  label,
  onPress,
  role = 'button',
  grow,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  role?: 'button' | 'link';
  grow?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ hovered, pressed }: any) => ({
        flexGrow: grow ? 1 : 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderWidth: 2,
        borderColor: hovered || pressed ? LIME : 'rgba(255,255,255,0.35)',
      })}
    >
      {({ hovered, pressed }: any) => (
        <>
          <Icon name={icon} size={15} color={hovered || pressed ? LIME : '#fff'} />
          <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: hovered || pressed ? LIME : '#fff' }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Kpi({ label, value, note, bg = colors.card }: { label: string; value: string; note?: string; bg?: string }) {
  return (
    // Satırda eşit genişlik: masaüstünde 3'lü, telefonda 2'li ızgara (Row alignItems: stretch ile eşit yükseklik)
    <Box bg={bg} fill style={{ flexGrow: 1, flexBasis: '30%', minWidth: 140 }}>
      <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink }}>{label}</Small>
      <Text style={{ fontWeight: '900', fontSize: 32, color: colors.ink, marginTop: 4 }}>{value}</Text>
      {note ? <Small>{note}</Small> : null}
    </Box>
  );
}

/** Basit tablo: başlık satırı + satırlar. Dar ekranda yatay kayar. */
export function Table({
  columns,
  rows,
}: {
  columns: { key: string; label: string; width: number }[];
  rows: Record<string, React.ReactNode>[];
}) {
  const total = columns.reduce((a, c) => a + c.width, 0);
  const { width } = useWindowDimensions();
  // Telefonda tablo sığmaz (yatay kaydırma fark edilmiyordu): her satır bir kart olur,
  // ilk sütun başlık, diğerleri "etiket: değer" satırları.
  if (width < 640) {
    const [head, ...rest] = columns;
    const cell = (v: React.ReactNode) =>
      typeof v === 'string' || typeof v === 'number' ? <P style={{ fontSize: 14 }}>{v}</P> : v;
    return (
      <Box padded={false}>
        {rows.map((r, i) => (
          <View
            key={i}
            style={{ padding: 12, gap: 4, backgroundColor: i % 2 ? colors.paper : colors.card, borderTopWidth: i ? 1 : 0, borderColor: colors.divider }}
          >
            <View>{typeof r[head.key] === 'string' ? <P raw style={{ fontSize: 15, fontWeight: '700' }}>{r[head.key]}</P> : r[head.key]}</View>
            {rest.map((c) => (
              <Row key={c.key} style={{ justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                <Small>{c.label}</Small>
                <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>{cell(r[c.key])}</View>
              </Row>
            ))}
          </View>
        ))}
      </Box>
    );
  }
  return (
    <Box padded={false}>
      <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ minWidth: total, flexGrow: 1 }}>
          <Row style={{ backgroundColor: colors.night, paddingVertical: 8 }}>
            {columns.map((c) => (
              <Text key={c.key} style={{ flexGrow: c.width, flexBasis: c.width, paddingHorizontal: 10, color: '#fff', fontFamily: fonts.pixel, fontSize: 16 }}>
                {c.label}
              </Text>
            ))}
          </Row>
          {rows.map((r, i) => (
            <Row
              key={i}
              style={{
                paddingVertical: 9,
                backgroundColor: i % 2 ? colors.paper : colors.card,
                borderTopWidth: i ? 1 : 0,
                borderColor: colors.divider,
              }}
            >
              {columns.map((c) => (
                <View key={c.key} style={{ flexGrow: c.width, flexBasis: c.width, paddingHorizontal: 10 }}>
                  {typeof r[c.key] === 'string' || typeof r[c.key] === 'number' ? (
                    <P style={{ fontSize: 14 }}>{r[c.key]}</P>
                  ) : (
                    r[c.key]
                  )}
                </View>
              ))}
            </Row>
          ))}
        </View>
      </ScrollView>
    </Box>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: 10, marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
      <H3>{children}</H3>
      {right}
    </Row>
  );
}

export function V2Note({ text }: { text: string }) {
  return (
    <View style={{ marginTop: 6, marginBottom: 12 }}>
      <Badge text={`V2 · ${text}`} bg={colors.blueSoft} />
    </View>
  );
}
