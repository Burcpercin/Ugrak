import React, { useState } from 'react';
import { Pressable, Text } from '@/components/native';
import { Link, useRouter } from 'expo-router';
import { tr } from '@/i18n';
import { api, errorMessage } from '@/lib/api';
import { checkStudentEmail, useUniversities } from '@/lib/universities';
import { Logo } from '@/components/Brand';
import { Checkbox } from '@/components/Checkbox';
import { Banner, Box, Button, Field, H2, P, Row, Small } from '@/components/ui';
import { AuthLayout } from '@/components/AuthLayout';
import { colors } from '@/theme';
import { IconText } from '@/components/Icon';

export default function Kayit() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [isStudent, setIsStudent] = useState(false);
  const [kvkk, setKvkk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useUniversities(); // liste veritabanından gelince yeniden kontrol et
  const check = email.includes('@') ? checkStudentEmail(email) : null;

  const errors = {
    name: !name.trim() ? 'Bir takma ad seç.' : name.trim().length > 24 ? 'En fazla 24 karakter.' : null,
    email: !check ? 'Okul e-postanı gir.' : check.ok ? null : check.reason,
    password: password.length < 8 ? 'En az 8 karakter.' : null,
    password2: password2 !== password ? 'Şifreler aynı değil.' : null,
    isStudent: !isStudent ? 'Bu beyan gerekli.' : null,
    kvkk: !kvkk ? 'Aydınlatma metnini onaylamalısın.' : null,
  };
  const valid = Object.values(errors).every((e) => !e);

  async function submit() {
    setTouched(true);
    setError(null);
    if (!valid) return;
    setBusy(true);
    try {
      const { needsVerification } = await api.signUp({
        email,
        password,
        displayName: name,
        kvkkAccepted: kvkk,
      });
      if (needsVerification) {
        router.replace(`/dogrulama?mod=kayit&email=${encodeURIComponent(email.trim().toLowerCase())}`);
      } else {
        router.replace('/');
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const show = (k: keyof typeof errors) => (touched ? errors[k] : null);

  return (
    <AuthLayout>
      <Row style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <Logo size={28} />
        <Link href="/giris" asChild>
          <Pressable accessibilityRole="link" hitSlop={8}>
            <IconText icon="arrow-left" color={colors.link} textStyle={{ fontWeight: '700', fontSize: 14 }}>
              Girişe dön
            </IconText>
          </Pressable>
        </Link>
      </Row>

      <Box>
        <H2>Öğrenci kaydı</H2>
        <Small style={{ marginBottom: 14 }}>
          Kayıttan sonra okul adresine bir doğrulama maili gelir. Linke tıkladığında öğrenci olduğun doğrulanır.
        </Small>

        {error ? <Banner kind="error" text={error} /> : null}

        <Field
          label="Takma ad"
          placeholder="Yorumlarda görünen ad"
          value={name}
          onChangeText={setName}
          maxLength={24}
          error={show('name')}
        />

        <Field
          label="Okul e-postası"
          placeholder="ad.soyad@ogr.universite.edu.tr"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          inputMode="email"
          error={show('email') ?? (check && !check.ok ? check.reason : null)}
        />
        {check?.ok ? (
          <Banner kind="ok">
            <IconText icon="badge-check" color={colors.ink} iconColor={colors.green} size={16} textStyle={{ fontWeight: '700', fontSize: 14 }}>
              {check.university.name}
            </IconText>
            {check.university.campus_name ? <Small style={{ color: colors.ink }}>Kampüs: {check.university.campus_name}</Small> : null}
          </Banner>
        ) : null}

        <Field
          label="Şifre"
          placeholder="En az 8 karakter"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          error={show('password')}
        />
        <Field
          label="Şifre (tekrar)"
          placeholder="Şifreni tekrar yaz"
          value={password2}
          onChangeText={setPassword2}
          secureTextEntry
          autoComplete="new-password"
          error={show('password2')}
        />

        <Checkbox checked={isStudent} onChange={setIsStudent}>
          <P style={{ fontSize: 14 }}>Bu adresi kullanan aktif bir öğrenciyim.</P>
          {show('isStudent') ? <Small style={{ color: colors.red }}>{show('isStudent')}</Small> : null}
        </Checkbox>

        <Checkbox checked={kvkk} onChange={setKvkk}>
          <P style={{ fontSize: 14 }}>
            <Link href="/kvkk" style={{ color: colors.link, fontWeight: '700' }}>
              {tr('KVKK Aydınlatma Metni')}
            </Link>
            ’ni okudum; e-posta adresimin doğrulama ve hesap işlemleri için işlenmesini kabul ediyorum.
          </P>
          {show('kvkk') ? <Small style={{ color: colors.red }}>{show('kvkk')}</Small> : null}
        </Checkbox>

        <Button title="KAYIT OL" variant="accent" onPress={submit} loading={busy} style={{ marginTop: 4 }} />
      </Box>

      <Small style={{ marginTop: 16, textAlign: 'center' }}>
        Uğrak şimdilik sadece İstanbul’daki üniversitelerin öğrencilerine açık.
      </Small>
    </AuthLayout>
  );
}
