import React from 'react';
import { View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { REVERIFY_WINDOW_DAYS, useAuth } from '@/lib/auth';
import { colors, fonts } from '@/theme';
import { Box, Button, P, Row, Small } from './ui';
import { IconTitle } from './Icon';

/** Girişten sonra kullanıcının kaldığı sayfaya dönmesi için adres. */
export function loginHref(back?: string) {
  return back && back !== '/' ? `/giris?sonra=${encodeURIComponent(back)}` : '/giris';
}

/**
 * Sadece doğrulanmış öğrencinin yapabildiği bir işlemin yerine gösterilen kart.
 * Misafire kayıt/giriş, doğrulaması dolmuş öğrenciye yenileme önerir.
 * Kullanıcı zaten öğrenciyse children'ı (asıl işlemi) gösterir.
 */
export function StudentOnly({ what, children }: { what: string; children: React.ReactNode }) {
  const { access } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (access === 'student') return <>{children}</>;

  if (access === 'banned') {
    return (
      <Box bg={colors.redSoft} style={{ marginBottom: 12 }}>
        <IconTitle icon="ban" style={{ marginBottom: 4 }}>Hesabın askıda</IconTitle>
        <P style={{ fontSize: 14, marginBottom: 10 }}>
          Askı süresince {what} kapalı. Gerekçeyi ve bitiş tarihini profilinde görebilirsin.
        </P>
        <Button small variant="secondary" title="Profile git" onPress={() => router.push('/profil')} style={{ alignSelf: 'flex-start' }} />
      </Box>
    );
  }

  if (access === 'owner' || access === 'admin') {
    const owner = access === 'owner';
    return (
      <Box bg={colors.paper} style={{ marginBottom: 12 }}>
        <IconTitle icon="lock" style={{ marginBottom: 4 }}>
          {owner ? 'Mekan hesabıyla yapılamaz' : 'Admin hesabıyla yapılamaz'}
        </IconTitle>
        <P style={{ fontSize: 14, marginBottom: 10 }}>
          {what[0].toLocaleUpperCase('tr') + what.slice(1)} sadece doğrulanmış öğrencilere açık.{' '}
          {owner
            ? 'Mekan hesapları puan veremez ve kampanya kodu alamaz.'
            : 'Admin puan vermez, kod almaz; yorumlara Uğrak ekibi notu yazabilir.'}
        </P>
        <Button
          small
          variant="secondary"
          title={owner ? 'Mekan paneline git' : 'Admin paneline git'}
          onPress={() => router.push(owner ? '/panel' : '/admin')}
          style={{ alignSelf: 'flex-start' }}
        />
      </Box>
    );
  }

  if (access === 'expired') {
    return (
      <Box bg={colors.orangeSoft} style={{ marginBottom: 12 }}>
        <IconTitle icon="lock" style={{ marginBottom: 4 }}>Doğrulaman yenilenmeli</IconTitle>
        <P style={{ fontSize: 14, marginBottom: 10 }}>
          {what[0].toLocaleUpperCase('tr') + what.slice(1)} için yıllık öğrenci doğrulamanı yenilemen gerekiyor. Okul
          adresine gelen kodla 1 dakika sürer.
        </P>
        <Button small title="DOĞRULAMAYI YENİLE" onPress={() => router.push('/dogrulama?mod=yenile')} style={{ alignSelf: 'flex-start' }} />
      </Box>
    );
  }

  return (
    <Box bg={colors.paper} style={{ marginBottom: 12 }}>
      <IconTitle icon="lock" style={{ marginBottom: 4 }}>Öğrencilere özel</IconTitle>
      <P style={{ fontSize: 14, marginBottom: 10 }}>
        {what[0].toLocaleUpperCase('tr') + what.slice(1)} için okul e-postanla doğrulanmış bir öğrenci hesabı gerekiyor.
      </P>
      <Row style={{ gap: 10, flexWrap: 'wrap' }}>
        <Button small variant="accent" title="KAYIT OL" onPress={() => router.push('/kayit')} />
        <Button small variant="secondary" title="Giriş yap" onPress={() => router.push(loginHref(pathname))} />
      </Row>
    </Box>
  );
}

/** Misafir ya da doğrulaması dolmuş kullanıcı için sayfa üstünde ince bilgi şeridi. */
export function AccessStrip() {
  const { access, daysLeft } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  if (access === 'student' && daysLeft <= REVERIFY_WINDOW_DAYS) {
    return (
      <Box bg={colors.orangeSoft} style={{ marginBottom: 16 }} padded={false}>
        <Row style={{ padding: 12, gap: 12, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink, letterSpacing: 1 }}>
              DOĞRULAMAN {daysLeft} GÜN SONRA BİTİYOR
            </Small>
            <Small style={{ color: colors.ink, marginTop: 2 }}>
              Puan vermeye ve kampanya kodu almaya devam etmek için okul adresine gelen kodla şimdi yenile.
            </Small>
          </View>
          <Button small title="ŞİMDİ YENİLE" onPress={() => router.push('/dogrulama?mod=yenile')} />
        </Row>
      </Box>
    );
  }
  if (access === 'student' || access === 'pending') return null;
  if (access === 'banned') {
    return (
      <Box bg={colors.redSoft} style={{ marginBottom: 16 }} padded={false}>
        <Row style={{ padding: 12, gap: 12, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink, letterSpacing: 1 }}>
              HESABIN ASKIDA
            </Small>
            <Small style={{ color: colors.ink, marginTop: 2 }}>
              Gezebilirsin; puan verme, yorum, şikayet ve kampanya kodu bu sürede kapalı.
            </Small>
          </View>
          <Button small variant="secondary" title="AYRINTILAR" onPress={() => router.push('/profil')} />
        </Row>
      </Box>
    );
  }
  if (access === 'owner' || access === 'admin') {
    const owner = access === 'owner';
    return (
      <Box bg={owner ? colors.greenSoft : colors.blueSoft} style={{ marginBottom: 16 }} padded={false}>
        <Row style={{ padding: 12, gap: 12, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink, letterSpacing: 1 }}>
              {owner ? 'MEKAN HESABIYLA GEZİYORSUN' : 'ADMİN OLARAK GEZİYORSUN'}
            </Small>
            <Small style={{ color: colors.ink, marginTop: 2 }}>
              {owner
                ? 'Öğrencilerin gördüğü sayfaları görüyorsun. Puan verme ve kod alma kapalı.'
                : 'Puan verme ve kod alma kapalı. Mekan sayfalarında yorumlara Uğrak ekibi notu yazabilirsin.'}
            </Small>
          </View>
          <Button small title={owner ? 'MEKAN PANELİ' : 'ADMİN PANELİ'} onPress={() => router.push(owner ? '/panel' : '/admin')} />
        </Row>
      </Box>
    );
  }
  const expired = access === 'expired';
  return (
    <Box bg={expired ? colors.orangeSoft : colors.blueSoft} style={{ marginBottom: 16 }} padded={false}>
      <Row style={{ padding: 12, gap: 12, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Small style={{ fontFamily: fonts.pixel, fontSize: 15, lineHeight: 18, color: colors.ink, letterSpacing: 1 }}>
            {expired ? 'DOĞRULAMAN DOLDU' : 'MİSAFİR OLARAK GEZİYORSUN'}
          </Small>
          <Small style={{ color: colors.ink, marginTop: 2 }}>
            {expired
              ? 'Puan vermek ve kampanya kodu almak için yıllık doğrulamanı yenile.'
              : 'Her şeyi görebilirsin. Kampanya kodu almak ve puan vermek için öğrenci hesabı aç.'}
          </Small>
        </View>
        {/* Butonlar tek grup: dar ekranda birlikte alta iner, yan yana ve aynı hizada kalır */}
        <Row style={{ gap: 10, alignItems: 'center' }}>
          <Button
            small
            variant={expired ? 'primary' : 'accent'}
            title={expired ? 'YENİLE' : 'KAYIT OL'}
            onPress={() => router.push(expired ? '/dogrulama?mod=yenile' : '/kayit')}
          />
          {!expired ? (
            <Button small variant="secondary" title="GİRİŞ" onPress={() => router.push(loginHref(pathname))} />
          ) : null}
        </Row>
      </Row>
    </Box>
  );
}
