import React from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { useLayout, PAGE_WIDTH } from '@/lib/useLayout';
import { universityById, useUniversities } from '@/lib/universities';
import { isDemo } from '@/lib/api';
import { colors, fonts } from '@/theme';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { useUnreadCount } from '@/lib/notifications';
import { Logo } from './Brand';
import { Badge } from './ui';
import { LangMenu } from './LangSwitch';

const LINKS = [
  { href: '/kesfet', label: 'Keşfet', icon: 'compass' },
  { href: '/kampanyalar', label: 'Kampanyalar', icon: 'ticket' },
  { href: '/profil', label: 'Profil', icon: 'user' },
] as const;

/** Öğrenci tarafının üst menüsü. Web'de tam menü, telefonda sade başlık. */
export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, avatar, access } = useAuth();
  const { isWide, isNative, width } = useLayout();
  // Çok dar telefonlarda (ör. iPhone SE) sekme yazıları sığsın diye ikonlar gizlenir.
  const tinyNav = width < 360;
  const insets = useSafeAreaInsets();
  useUniversities();
  const uni = universityById(profile?.university_id);

  const active = (href: string) =>
    pathname === href || (href === '/kesfet' && pathname.startsWith('/mekan'));

  // Öğrenciye zil (okunmamış bildirim sayısı)
  const student = access === 'student' || access === 'expired' || access === 'banned';
  const unread = useUnreadCount(student);
  const bell = student ? <Bell count={unread} onPress={() => router.navigate('/bildirimler')} /> : null;

  // Mekan sahibine ve admine kendi paneline giden sekme (önceden sadece Profil'deki butondaydı)
  const panel =
    access === 'owner'
      ? ({ href: '/panel', label: 'Mekan Paneli', short: 'Panel', icon: 'store' } as const)
      : access === 'admin'
        ? ({ href: '/admin', label: 'Admin Paneli', short: 'Admin', icon: 'shield-check' } as const)
        : null;

  // Telefonda: sade başlık (logo + avatar). Sayfalar arası geçiş alttaki sekme çubuğundan.
  if (isNative) {
    return (
      <View
        style={{
          backgroundColor: colors.card,
          borderBottomWidth: 3,
          borderColor: colors.ink,
          paddingTop: insets.top + 8,
          paddingBottom: 10,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => router.navigate('/kesfet')} accessibilityRole="link" accessibilityLabel="Uğrak ana sayfa">
            <Logo size={24} />
          </Pressable>
          {isDemo ? <Badge text="DEMO" /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {panel ? (
            <Pressable
              onPress={() => router.navigate(panel.href)}
              accessibilityRole="link"
              accessibilityLabel={panel.label}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.orange, paddingHorizontal: 10, paddingVertical: 4 }}
            >
              <Icon name={panel.icon} size={15} color={colors.ink} strokeWidth={2.25} />
              <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.ink }}>{panel.short}</Text>
            </Pressable>
          ) : null}
          {bell}
          <Pressable onPress={() => router.navigate('/profil')} accessibilityRole="link" accessibilityLabel="Profilim" hitSlop={8}>
            <Avatar config={avatar} size={28} framed bg={colors.orangeSoft} />
          </Pressable>
          <LangMenu compact />
        </View>
      </View>
    );
  }

  const links = (narrow: boolean) =>
    [...LINKS, ...(panel ? [{ href: panel.href, label: narrow ? panel.short : panel.label, icon: panel.icon }] : [])].map((l) => {
      const on = active(l.href);
      return (
        <Pressable
          key={l.href}
          onPress={() => router.push(l.href)}
          accessibilityRole="link"
          accessibilityState={{ selected: on }}
          style={({ hovered }: any) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: narrow ? 6 : 8,
            paddingHorizontal: narrow ? 6 : 12,
            paddingVertical: narrow ? 6 : 8,
            borderWidth: 3,
            borderColor: on ? colors.ink : 'transparent',
            backgroundColor: on ? colors.orange : hovered ? colors.orangeSoft : 'transparent',
            ...(narrow ? { flexGrow: 1, flexBasis: 'auto' } : null),
          })}
        >
          {narrow && tinyNav ? null : <Icon name={l.icon} color={colors.ink} size={narrow ? 15 : 17} strokeWidth={2.25} />}
          <Text numberOfLines={1} style={{ fontFamily: fonts.pixel, fontSize: narrow ? 16 : 18, color: colors.ink }}>
            {l.label}
          </Text>
        </Pressable>
      );
    });

  const avatarLink = (
    <Pressable
      onPress={() => router.push('/profil')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      accessibilityRole="link"
      accessibilityLabel="Profilim"
    >
      {isWide ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text raw={access !== 'guest'} style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink }}>
            {access === 'guest' ? 'Misafir' : profile?.display_name}
          </Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>
            {access === 'guest'
              ? 'Giriş yap / kayıt ol'
              : access === 'owner'
                ? 'Mekan hesabı'
                : access === 'admin'
                  ? 'Admin · Uğrak ekibi'
                : `${uni?.short_name ?? ''} · ${access === 'student' ? 'Öğrenci' : access === 'banned' ? 'Askıda' : 'Doğrulama gerekli'}`}
          </Text>
        </View>
      ) : null}
      <Avatar config={avatar} size={30} framed bg={colors.orangeSoft} />
    </Pressable>
  );

  const logo = (
    <Pressable onPress={() => router.push('/kesfet')} accessibilityRole="link" accessibilityLabel="Uğrak ana sayfa">
      <Logo size={isWide ? 30 : 24} />
    </Pressable>
  );

  // Dar ekran (telefon tarayıcısı): üstte logo + avatar, altında eşit genişlikte üç sekme.
  if (!isWide) {
    return (
      <View style={{ backgroundColor: colors.card, borderBottomWidth: 3, borderColor: colors.ink }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {logo}
              {isDemo ? <Badge text="DEMO" /> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {bell}
              {avatarLink}
              <LangMenu compact />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 4 }}>{links(true)}</View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: colors.card, borderBottomWidth: 3, borderColor: colors.ink }}>
      <View
        style={{
          width: '100%',
          maxWidth: PAGE_WIDTH,
          alignSelf: 'center',
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 28,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {logo}
          {isDemo ? <Badge text="DEMO" /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexGrow: 1 }}>{links(false)}</View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          {bell}
          {avatarLink}
          <LangMenu />
        </View>
      </View>
    </View>
  );
}

/** Zil: okunmamış bildirim sayısıyla. Sadece öğrenci hesaplarında görünür. */
function Bell({ count, onPress, size = 20 }: { count: number; onPress: () => void; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={count > 0 ? `Bildirimler, ${count} okunmamış` : 'Bildirimler'}
      hitSlop={8}
      style={{ padding: 4 }}
    >
      <Icon name="bell" size={size} color={colors.ink} strokeWidth={2.25} />
      {count > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -6,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 3,
            backgroundColor: colors.red,
            borderWidth: 2,
            borderColor: colors.paper,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800', lineHeight: 12 }}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
