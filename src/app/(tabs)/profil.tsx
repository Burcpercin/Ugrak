import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '@/components/native';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, demoTools, errorMessage, isDemo } from '@/lib/api';
import { REVERIFY_WINDOW_DAYS, useAuth } from '@/lib/auth';
import type { AvatarConfig, ReviewItem, VenueListItem } from '@/lib/types';
import { universityById, useUniversities } from '@/lib/universities';
import { column, useLayout } from '@/lib/useLayout';
import { useVenues } from '@/lib/useVenues';
import { Avatar } from '@/components/Avatar';
import { DemoInbox } from '@/components/DemoInbox';
import { StudentPage } from '@/components/StudentPage';
import { Badge, Banner, Box, Button, Divider, H2, H3, P, Row, ScoreTile, Small } from '@/components/ui';
import { colors } from '@/theme';
import { Icon, IconText, IconTitle } from '@/components/Icon';
import { Checkbox } from '@/components/Checkbox';
import { BadgeShelf } from '@/components/Badges';
import { AppearanceSettings } from '@/components/Appearance';
import { BanNotice } from '@/components/Moderation';
import { dateLocale, t } from '@/i18n';

export default function Profil() {
  const router = useRouter();
  const { profile, daysLeft, refreshProfile, access, avatar, ban } = useAuth();
  const { isWide } = useLayout();
  const { venues, favorites } = useVenues();
  const [reviews, setReviews] = useState<(ReviewItem & { venue_name: string; is_hidden?: boolean })[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useUniversities();
  const uni = universityById(profile?.university_id);

  useFocusEffect(
    useCallback(() => {
      if (access === 'guest' || access === 'owner' || access === 'admin') return;
      api.myReviews().then(setReviews).catch(() => setReviews([]));
    }, [access]),
  );

  const favVenues = (venues ?? []).filter((v) => favorites.includes(v.id));

  if (access === 'guest') {
    return (
      <StudentPage hasTabBar>
        <GuestProfile avatar={avatar} favVenues={favVenues} />
      </StudentPage>
    );
  }
  if (!profile) return null;

  if (access === 'owner' || access === 'admin') {
    return (
      <StudentPage hasTabBar>
        <StaffProfile kind={access} name={profile.display_name} email={profile.email} avatar={profile.avatar} />
      </StudentPage>
    );
  }

  const until = profile.verified_at
    ? new Date(new Date(profile.verified_at).getTime() + 365 * 24 * 3600 * 1000).toLocaleDateString(dateLocale())
    : '—';
  // ----- Sol sütun: kimlik, hesap, sunum araçları -----
  const left = (
    <View style={{ gap: 18 }}>
      <Box>
        <View style={{ alignItems: isWide ? 'center' : 'flex-start', gap: 10 }}>
          <Avatar config={profile.avatar} size={isWide ? 110 : 78} framed />
          <View style={{ alignItems: isWide ? 'center' : 'flex-start' }}>
            <H2 raw>{profile.display_name}</H2>
            <Small raw numberOfLines={1}>{profile.email}</Small>
            <P style={{ fontSize: 14, marginTop: 2, textAlign: isWide ? 'center' : 'left' }}>{uni?.name ?? '—'}</P>
            <View style={{ marginTop: 8 }}>
              {access === 'banned' ? (
                <Badge icon="ban" bg={colors.red} fg="#fff" text={ban?.permanent ? 'HESAP YASAKLI' : 'HESAP ASKIDA'} />
              ) : access === 'student' ? (
                <Badge icon="badge-check" bg={colors.green} fg="#fff" text="DOĞRULANMIŞ ÖĞRENCİ" />
              ) : (
                <Badge icon="lock" bg={colors.yellow} text="DOĞRULAMA SÜRESİ DOLDU" />
              )}
            </View>
          </View>
        </View>
        <Divider />
        {access === 'banned' && ban ? (
          <BanNotice ban={ban} style={{ marginBottom: 0 }} />
        ) : access === 'student' ? (
          <View style={{ gap: 8 }}>
            <Small style={{ color: colors.ink }}>
              {t('Öğrenci doğrulaman {0} tarihine kadar geçerli ({1} gün).', until ?? '', daysLeft)}{' '}
              {daysLeft <= REVERIFY_WINDOW_DAYS
                ? 'Bitmesine az kaldı; okul adresine gelen kodla şimdi yenileyebilirsin.'
                : `Bitmesine ${REVERIFY_WINDOW_DAYS} gün kala okul adresine hatırlatma maili gelir.`}
            </Small>
            {daysLeft <= REVERIFY_WINDOW_DAYS ? (
              <Button small title="DOĞRULAMAYI YENİLE" onPress={() => router.push('/dogrulama?mod=yenile')} />
            ) : null}
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Small style={{ color: colors.ink }}>
              {t('Doğrulaman {0} tarihinde doldu. Gezebilirsin; puan vermek ve kod almak için yenile.', until ?? '')}
            </Small>
            <Button small title="DOĞRULAMAYI YENİLE" onPress={() => router.push('/dogrulama?mod=yenile')} />
          </View>
        )}
        <Button
          small
          variant="secondary"
          title="Karakterimi düzenle"
          onPress={() => router.push('/avatar')}
          style={{ marginTop: 12, alignSelf: isWide ? 'stretch' : 'flex-start' }}
        />
      </Box>
    </View>
  );

  // ----- Rozetler + ayarlar (masaüstünde sağ sütunda, geniş alanda) -----
  const settings = (
    <View style={{ gap: 18 }}>
      <BadgeShelf />
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: 18, alignItems: isWide ? 'stretch' : undefined }}>
        <View style={{ flex: isWide ? 1 : undefined }}>
          <NotifySettings />
        </View>
        <View style={{ flex: isWide ? 1 : undefined }}>
          <AppearanceSettings />
        </View>
      </View>
    </View>
  );

  // ----- Hesap + demo araçları -----
  const account = (
    <View style={{ gap: 18 }}>
      <Box bg={colors.paper}>
        <H3 style={{ marginBottom: 6 }}>Hesap</H3>
        <Pressable onPress={() => router.push('/kvkk')}>
          <P style={{ color: colors.link, fontWeight: '700' }}>KVKK Aydınlatma Metni</P>
        </Pressable>
        <Pressable onPress={() => router.push('/hesap-sil')} style={{ marginTop: 6 }}>
          <P style={{ color: colors.red, fontWeight: '700' }}>Hesabımı ve verilerimi sil</P>
        </Pressable>
        <Button
          small
          variant="danger"
          title="Çıkış yap"
          onPress={async () => {
            await api.signOut();
            router.replace('/kesfet');
          }}
          style={{ marginTop: 12, alignSelf: 'flex-start' }}
        />
      </Box>

      {isDemo ? (
        <Banner kind="demo" title="SUNUM ARAÇLARI (sadece demo)">
          <Small style={{ color: colors.ink, marginBottom: 8 }}>
            “10 gün kalsın”: her sabah çalışan hatırlatma zamanlayıcısını taklit eder; uyarı bandı çıkar ve hatırlatma
            maili aşağıdaki demo gelen kutusuna düşer. “1 yıl geriye al”: doğrulamayı bitirir, uygulama seni yeniden
            doğrulama ekranına yönlendirir.
          </Small>
          {msg ? <Small style={{ color: colors.red, marginBottom: 6 }}>{msg}</Small> : null}
          <View style={{ gap: 10 }}>
            <Button
              small
              variant="secondary"
              title="Bitmesine 10 gün kalsın (hatırlatma)"
              onPress={async () => {
                try {
                  setMsg(null);
                  await demoTools.nearExpiry();
                  await refreshProfile();
                } catch (e) {
                  setMsg(errorMessage(e));
                }
              }}
            />
            <Button
              small
              variant="accent"
              title="Doğrulamayı 1 yıl geriye al"
              onPress={async () => {
                try {
                  await demoTools.expireVerification();
                  await refreshProfile();
                  router.replace('/dogrulama?mod=yenile');
                } catch (e) {
                  setMsg(errorMessage(e));
                }
              }}
            />
            <Button
              small
              variant="secondary"
              title="Demo verilerini sıfırla"
              onPress={async () => {
                await demoTools.reset();
                router.replace('/giris');
              }}
            />
          </View>
          {access === 'student' && daysLeft <= REVERIFY_WINDOW_DAYS ? (
            <View style={{ marginTop: 12 }}>
              <DemoInbox email={profile.email} kind="reminder" />
            </View>
          ) : null}
        </Banner>
      ) : null}
    </View>
  );

  // ----- Sağ sütun: favoriler ve yorumlar -----
  const right = (
    <View style={{ gap: 26 }}>
      <View>
        <H2 style={{ marginBottom: 10 }}>Favorilerim ({favVenues.length})</H2>
        {favVenues.length === 0 ? (
          <IconText icon="heart">Mekan kartlarındaki kalp ile favori ekleyebilirsin.</IconText>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
            {favVenues.map((v) => (
              <View key={v.id} style={{ width: isWide ? '50%' : '100%', paddingHorizontal: 6 }}>
                <Box onPress={() => router.push(`/mekan/${v.id}`)} style={{ marginBottom: 10 }} bg={colors.paper}>
                  <Row style={{ gap: 10 }}>
                    <ScoreTile value={v.stats.avg_overall} size={40} />
                    <View style={{ flex: 1 }}>
                      <H3 raw style={{ fontSize: 18 }} numberOfLines={1}>
                        {v.name}
                      </H3>
                      <Small raw>{v.district}</Small>
                    </View>
                    <Icon name="heart" size={20} color={colors.red} fill={colors.red} />
                  </Row>
                </Box>
              </View>
            ))}
          </View>
        )}
      </View>

      <View>
        <H2 style={{ marginBottom: 10 }}>Yorumlarım ({reviews.length})</H2>
        {reviews.length === 0 ? (
          <Small>Henüz yorum yapmadın. Bir mekana gidip 4 kriterde puan ver.</Small>
        ) : (
          reviews.map((r) => (
            <Box key={r.id} onPress={() => router.push(`/mekan/${r.venue_id}`)} style={{ marginBottom: 10 }}>
              <Row style={{ gap: 12, alignItems: 'flex-start' }}>
                <ScoreTile value={(r.price + r.study + r.portion + r.vibe) / 4} size={40} />
                <View style={{ flex: 1 }}>
                  <Row style={{ justifyContent: 'space-between', gap: 8 }}>
                    <H3 raw style={{ fontSize: 18, flex: 1 }} numberOfLines={1}>
                      {r.venue_name}
                    </H3>
                    <Small>{new Date(r.updated_at).toLocaleDateString(dateLocale())}</Small>
                  </Row>
                  {r.is_hidden ? (
                    <Small style={{ color: colors.red, marginTop: 2 }}>
                      Bu yorum kurallara uymadığı için Uğrak ekibi tarafından gizlendi; başkaları görmüyor.
                    </Small>
                  ) : null}
                  <Small numberOfLines={2} style={{ color: colors.ink, marginTop: 2 }}>
                    {r.comment || 'Yorum yazılmamış, sadece puan.'}
                  </Small>
                  <Small style={{ marginTop: 4 }}>
                    Fiyat {r.price} · Ders {r.study} · Porsiyon {r.portion} · Ortam {r.vibe}
                  </Small>
                </View>
              </Row>
            </Box>
          ))
        )}
      </View>
    </View>
  );

  return (
    <StudentPage hasTabBar>
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: 28, alignItems: 'flex-start' }}>
          <View style={{ width: 320, gap: 18 }}>
            {left}
            {account}
          </View>
          <View style={[column(isWide, 1), { gap: 26 }]}>
            {right}
            {settings}
          </View>
        </View>
      ) : (
        // Telefonda: kimlik → favoriler/yorumlar → rozetler/ayarlar → hesap
        <View style={{ gap: 22 }}>
          {left}
          {right}
          {settings}
          {account}
        </View>
      )}
    </StudentPage>
  );
}

/** Misafirin profil sekmesi: cihazdaki karakter ve favoriler + kayıt çağrısı. */
function GuestProfile({ avatar, favVenues }: { avatar: AvatarConfig | null; favVenues: VenueListItem[] }) {
  const router = useRouter();
  const { isWide } = useLayout();
  return (
    <View style={{ flexDirection: isWide ? 'row' : 'column', gap: 28, alignItems: 'flex-start' }}>
      <View style={{ width: isWide ? 320 : '100%', gap: 18 }}>
        <Box>
          <View style={{ alignItems: isWide ? 'center' : 'flex-start', gap: 10 }}>
            <Avatar config={avatar} size={isWide ? 110 : 78} framed />
            <H2>Misafir</H2>
            <Badge text="GİRİŞ YAPILMADI" bg={colors.blueSoft} />
          </View>
          <Button
            small
            variant="secondary"
            title={avatar ? 'Karakterimi düzenle' : 'Karakter oluştur'}
            onPress={() => router.push('/avatar')}
            style={{ marginTop: 12, alignSelf: isWide ? 'stretch' : 'flex-start' }}
          />
          <IconText icon="lock" style={{ marginTop: 10 }}>
            Karakterin ve favorilerin sadece bu cihazda saklanır, sunucuya gönderilmez.
          </IconText>
        </Box>

        <Box bg={colors.orangeSoft}>
          <H3 style={{ marginBottom: 4 }}>Öğrenci misin?</H3>
          <P style={{ fontSize: 14, marginBottom: 10 }}>
            Okul e-postanla kayıt ol; kampanya kodu al, mekanlara puan ver. Favorilerin ve karakterin hesabına taşınır.
          </P>
          <Row style={{ gap: 10, flexWrap: 'wrap' }}>
            <Button small variant="accent" title="KAYIT OL" onPress={() => router.push('/kayit')} />
            <Button small variant="secondary" title="Giriş yap" onPress={() => router.push('/giris?sonra=%2Fprofil')} />
          </Row>
        </Box>

        <AppearanceSettings />

        <Box bg={colors.paper}>
          <Pressable onPress={() => router.push('/kvkk')}>
            <P style={{ color: colors.link, fontWeight: '700' }}>KVKK Aydınlatma Metni</P>
          </Pressable>
        </Box>
      </View>

      <View style={column(isWide, 1)}>
        <H2 style={{ marginBottom: 10 }}>Favorilerim ({favVenues.length})</H2>
        {favVenues.length === 0 ? (
          <IconText icon="heart">Mekan kartlarındaki kalp ile favori ekleyebilirsin.</IconText>
        ) : (
          favVenues.map((v) => (
            <Box key={v.id} onPress={() => router.push(`/mekan/${v.id}`)} style={{ marginBottom: 10 }} bg={colors.paper}>
              <Row style={{ gap: 10 }}>
                <ScoreTile value={v.stats.avg_overall} size={40} />
                <View style={{ flex: 1 }}>
                  <H3 raw style={{ fontSize: 18 }} numberOfLines={1}>
                    {v.name}
                  </H3>
                  <Small raw>{v.district}</Small>
                </View>
                <Icon name="heart" size={20} color={colors.red} fill={colors.red} />
              </Row>
            </Box>
          ))
        )}
      </View>
    </View>
  );
}

/** Mekan sahibinin ve adminin profil sekmesi: karakter, hesap ve panele geçiş. */
function StaffProfile({
  kind,
  name,
  email,
  avatar,
}: {
  kind: 'owner' | 'admin';
  name: string;
  email: string;
  avatar: AvatarConfig | null;
}) {
  const router = useRouter();
  const owner = kind === 'owner';
  return (
    <View style={{ gap: 18, maxWidth: 560 }}>
      <Box>
        <Row style={{ gap: 16, alignItems: 'center' }}>
          <Avatar config={avatar} size={78} framed />
          <View style={{ flex: 1, minWidth: 0 }}>
            <H2 numberOfLines={1}>{name}</H2>
            <Small numberOfLines={1}>{email}</Small>
            <View style={{ marginTop: 8 }}>
              {owner ? (
                <Badge icon="store" text="MEKAN HESABI" bg={colors.greenSoft} />
              ) : (
                <Badge icon="shield-check" text="ADMİN · UĞRAK EKİBİ" bg={colors.blueSoft} />
              )}
            </View>
          </View>
        </Row>
        <Row style={{ gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <Button
            icon={owner ? 'store' : 'shield-check'}
            title={owner ? 'MEKAN PANELİ' : 'ADMİN PANELİ'}
            onPress={() => router.push(owner ? '/panel' : '/admin')}
          />
          <Button variant="secondary" title="Karakterimi düzenle" onPress={() => router.push('/avatar')} />
        </Row>
        {!owner ? (
          <Small style={{ marginTop: 12 }}>
            Admin olarak puan vermez, kampanya kodu almazsın. Mekan sayfalarındaki yorumlara “Uğrak ekibi” notu
            yazabilirsin.
          </Small>
        ) : null}
      </Box>
      <AppearanceSettings />

      <Box bg={colors.paper}>
        <H3 style={{ marginBottom: 6 }}>Hesap</H3>
        <Pressable onPress={() => router.push('/kvkk')}>
          <P style={{ color: colors.link, fontWeight: '700' }}>KVKK Aydınlatma Metni</P>
        </Pressable>
        <Small style={{ marginTop: 4 }}>
          {owner
            ? 'Mekan hesabını kapatmak ya da mekan bilgilerini değiştirmek için Uğrak ekibiyle iletişime geç.'
            : 'Admin hesapları uygulamadan silinmez; Supabase panelinden yönetilir.'}
        </Small>
        <Button
          small
          variant="danger"
          title="Çıkış yap"
          onPress={async () => {
            await api.signOut();
            router.replace('/kesfet');
          }}
          style={{ marginTop: 12, alignSelf: 'flex-start' }}
        />
      </Box>
      {isDemo && !owner ? (
        <Banner kind="demo" title="SUNUM ARAÇLARI (sadece demo)">
          <Button
            small
            variant="secondary"
            title="Demo verilerini sıfırla"
            onPress={async () => {
              await demoTools.reset();
              router.replace('/giris');
            }}
          />
        </Banner>
      ) : null}
    </View>
  );
}

/** Kampanya bildirimi tercihi (varsayılan kapalı) ve bildirimler sayfasına geçiş. */
function NotifySettings() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const on = !!profile?.notify_campaigns;
  return (
    <Box bg={colors.paper}>
      <IconTitle icon="bell" size={18} style={{ marginBottom: 8 }}>
        Bildirimler
      </IconTitle>
      <Checkbox
        checked={on}
        onChange={async (v) => {
          if (busy) return;
          setBusy(true);
          setErr(null);
          try {
            await api.setNotifyCampaigns(v);
            await refreshProfile();
          } catch (e) {
            setErr(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Favori mekanlarımda yeni kampanya çıkınca haber ver
      </Checkbox>
      <Small style={{ marginTop: 6 }}>Günde en fazla 5 bildirim. Sadece favorilerine eklediğin mekanlar için.</Small>
      {err ? <Small style={{ color: colors.red, marginTop: 4 }}>{err}</Small> : null}
      <Pressable onPress={() => router.push('/bildirimler')} accessibilityRole="link" style={{ marginTop: 10, alignSelf: 'flex-start' }}>
        <IconText icon="arrow-right" color={colors.link} textStyle={{ fontWeight: '700' }}>
          Bildirimlerimi gör
        </IconText>
      </Pressable>
    </Box>
  );
}
