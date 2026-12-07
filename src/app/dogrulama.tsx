import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { REVERIFY_WINDOW_DAYS, useAuth } from '@/lib/auth';
import { Logo } from '@/components/Brand';
import { DemoInbox } from '@/components/DemoInbox';
import { Banner, Box, Button, Field, H2, Loading, P, Row, Small } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';
import { colors } from '@/theme';
import { dateLocale, t } from '@/i18n';

export default function Dogrulama() {
  const params = useLocalSearchParams<{ mod?: string; email?: string }>();
  const mod = params.mod === 'yenile' ? 'yenile' : 'kayit';
  return mod === 'kayit' ? <KayitDogrulama email={params.email ?? ''} /> : <YillikDogrulama />;
}

// ---------------------------------------------------------------------
// 1) Kayıttan sonra: "mailine gelen linke tıkla"
// ---------------------------------------------------------------------

function KayitDogrulama({ email }: { email: string }) {
  const router = useRouter();
  const { session, refreshProfile } = useAuth();
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Link tıklanınca oturum açılır → uygulamaya devam
  useEffect(() => {
    if (session) {
      refreshProfile().then(() => router.replace('/'));
    }
  }, [session]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    setMsg(null);
    try {
      await api.resendVerification(email);
      setCooldown(60);
      // Supabase, adres zaten doğrulanmışsa mail göndermeden "başarılı" döner;
      // kullanıcı boşuna beklemesin diye bunu da söylüyoruz.
      setMsg({ kind: 'ok', text: 'Doğrulama maili tekrar gönderildi. Linke daha önce tıkladıysan hesabın zaten doğrulanmıştır; yeni mail gelmez, doğrudan giriş yapabilirsin.' });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    }
  }

  return (
    <AuthLayout>
      <View style={{ marginBottom: 14 }}>
        <Logo size={28} />
      </View>
      <Box>
        <H2>Mailini kontrol et</H2>
        <P style={{ marginTop: 6 }}>
          <P style={{ fontWeight: '700' }}>{email || 'Okul adresine'}</P> bir doğrulama linki gönderdik.
        </P>
        <View style={{ marginVertical: 12, gap: 6 }}>
          <Step n={1} text="Okul mail kutunu aç (Outlook / Gmail)." />
          <Step n={2} text="“Uğrak — Öğrenci adresini doğrula” mailindeki linke tıkla." />
          <Step n={3} text="Uygulamaya dön; öğrenci hesabın 1 yıl boyunca aktif olur." />
        </View>

        {msg ? <Banner kind={msg.kind} text={msg.text} /> : null}

        <Row style={{ gap: 10, flexWrap: 'wrap' }}>
          <Button
            small
            variant="secondary"
            title={cooldown > 0 ? `Tekrar gönder (${cooldown})` : 'Maili tekrar gönder'}
            disabled={cooldown > 0 || !email}
            onPress={resend}
          />
          <Button small title="Doğruladım, giriş yap" onPress={() => router.replace('/giris')} />
        </Row>
        <Small style={{ marginTop: 10 }}>Mail gelmediyse gereksiz/spam klasörüne de bak.</Small>
      </Box>

      <View style={{ marginTop: 18 }}>
        <DemoInbox email={email} kind="signup" />
      </View>
    </AuthLayout>
  );
}

// ---------------------------------------------------------------------
// 2) Yıllık yeniden doğrulama: okul adresine link + kod
//    Kod uzunluğu Supabase ayarına göre 6-10 hane olabilir; ikisini de kabul ediyoruz.
// ---------------------------------------------------------------------

function YillikDogrulama() {
  const router = useRouter();
  const { ready, session, profile, verified, daysLeft, refreshProfile } = useAuth();
  // Son 14 günde süresi bitmeden yenilenebilir; daha erken gerek yok.
  const early = verified && daysLeft <= REVERIFY_WINDOW_DAYS;
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    // Oturum yüklenmeden karar verme: maildeki linkle doğrudan açılınca giriş ekranına atmasın
    if (ready && !session) router.replace('/giris');
  }, [ready, session]);

  const email = profile?.email ?? session?.email ?? '';

  async function send() {
    setMsg(null);
    setBusy(true);
    try {
      await api.requestReverify(email);
      setSent(true);
      setMsg({ kind: 'ok', text: `${email} adresine yenileme linki ve doğrulama kodu gönderildi. Linke dokunabilir ya da kodu buraya yazabilirsin.` });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(c = code) {
    setMsg(null);
    setBusy(true);
    try {
      await api.confirmReverify(email, c);
      await refreshProfile();
      router.replace('/');
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!ready || (session && !profile)) {
    return (
      <AuthLayout>
        <Loading />
      </AuthLayout>
    );
  }

  if (verified && !early) {
    return (
      <AuthLayout>
        <Box>
          <H2>Doğrulaman güncel</H2>
          <P style={{ marginVertical: 8 }}>Öğrenci doğrulaman hâlâ geçerli, bir şey yapmana gerek yok.</P>
          <Button title="Uygulamaya dön" onPress={() => router.replace('/')} />
        </Box>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <View style={{ marginBottom: 14 }}>
        <Logo size={28} />
      </View>
      <Box bg={colors.amberSoft}>
        <H2>Yıllık doğrulama</H2>
        <P style={{ marginTop: 6 }}>
          Uğrak’ta öğrencilik her yıl yeniden doğrulanır. Böylece mezun olan ya da okulu bırakan hesaplar puan veremez
          ve öğrenci kampanyalarını kullanamaz.
        </P>
        {profile?.verified_at ? (
          <Small style={{ marginTop: 6, color: colors.ink }}>
            Son doğrulama: {new Date(profile.verified_at).toLocaleDateString(dateLocale())}
          </Small>
        ) : null}
        {early ? (
          <Small style={{ marginTop: 6, color: colors.ink, fontWeight: '700' }}>
            {t('Doğrulaman {0} gün sonra bitiyor. Şimdi yenilersen yeni 1 yıllık süre bugünden başlar.', daysLeft)}
          </Small>
        ) : null}
      </Box>

      <Box style={{ marginTop: 16 }}>
        {msg ? <Banner kind={msg.kind} text={msg.text} /> : null}
        <Field label="Okul e-postan" value={email} editable={false} />
        {!sent ? (
          <Button title="KOD GÖNDER" onPress={send} loading={busy} />
        ) : (
          <>
            <Field
              label="E-postadaki kod"
              placeholder="000000"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 10))}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={10}
            />
            <Button title="DOĞRULA" variant="success" onPress={() => confirm()} loading={busy} disabled={code.length < 6} />
            <Button small variant="secondary" title="Kodu tekrar gönder" onPress={send} style={{ marginTop: 10 }} />
          </>
        )}
        <Small style={{ marginTop: 12 }}>
          Okul mailine artık erişemiyorsan (mezuniyet vb.) hesabın görüntüleme modunda kalır.
        </Small>
      </Box>

      {sent ? (
        <View style={{ marginTop: 18 }}>
          <DemoInbox
            email={email}
            kind="otp"
            onUseCode={(c) => {
              setCode(c);
              confirm(c);
            }}
          />
        </View>
      ) : null}

      <View style={{ marginTop: 16, alignItems: 'center' }}>
        {early ? (
          // Süresi henüz bitmedi: uygulamayı kullanmaya devam edebilir
          <Button small variant="secondary" title="Şimdi değil, uygulamaya dön" onPress={() => router.replace('/')} />
        ) : (
          <Button small variant="secondary" title="Çıkış yap" onPress={() => api.signOut()} />
        )}
      </View>
    </AuthLayout>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <Row style={{ gap: 10, alignItems: 'flex-start' }}>
      <View
        style={{
          width: 24,
          height: 24,
          backgroundColor: colors.blue,
          borderWidth: 2,
          borderColor: colors.ink,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Small style={{ color: '#fff', fontWeight: '700' }}>{n}</Small>
      </View>
      <P style={{ flex: 1, fontSize: 14 }}>{text}</P>
    </Row>
  );
}
