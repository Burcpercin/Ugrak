import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable } from '@/components/native';
import { useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { bumpUnread, timeAgo } from '@/lib/notifications';
import type { AppNotification } from '@/lib/types';
import { AuthGate } from '@/components/AuthGate';
import { StudentPage } from '@/components/StudentPage';
import { Icon, IconText } from '@/components/Icon';
import { Banner, Box, Button, H1, H3, Loading, P, Small } from '@/components/ui';
import { colors, fonts } from '@/theme';

/** Bildirimler: favori mekanlardaki yeni kampanyalar. Açılınca hepsi okundu sayılır. */
export default function Bildirimler() {
  return (
    <AuthGate>
      <BildirimListesi />
    </AuthGate>
  );
}

function BildirimListesi() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const on = !!profile?.notify_campaigns;

  const load = useCallback(async () => {
    try {
      const list = await api.listNotifications();
      setItems(list);
      if (list.some((n) => !n.read_at)) {
        await api.markNotificationsRead(null);
        bumpUnread();
      }
    } catch (e) {
      setError(errorMessage(e));
      setItems([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      await api.setNotifyCampaigns(true);
      await refreshProfile();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StudentPage>
      <H1 style={{ marginBottom: 6 }}>Bildirimler</H1>
      <P style={{ color: colors.muted, marginBottom: 16 }}>Favori mekanlarındaki yeni kampanyalar burada görünür.</P>
      {error ? <Banner kind="error" text={error} /> : null}
      {!on ? (
        <Box bg={colors.blueSoft} style={{ marginBottom: 16 }}>
          <H3 style={{ marginBottom: 4 }}>Kampanya bildirimleri kapalı</H3>
          <P style={{ fontSize: 14, marginBottom: 10 }}>
            Açarsan favorilerine eklediğin mekanlarda yeni kampanya çıkınca haber veririz. Günde en fazla 5
            bildirim; istediğin an Profil'den kapatabilirsin.
          </P>
          <Button small icon="check" title="BİLDİRİMLERİ AÇ" loading={busy} onPress={enable} style={{ alignSelf: 'flex-start' }} />
        </Box>
      ) : null}
      {items === null ? (
        <Loading />
      ) : items.length === 0 ? (
        <Box bg={colors.paper}>
          <IconText icon="heart" textStyle={{ fontSize: 14, lineHeight: 19 }}>
            Henüz bildirim yok. Mekan kartlarındaki kalp ile favori ekle; o mekanlarda yeni kampanya çıkınca burada görürsün.
          </IconText>
        </Box>
      ) : (
        <View style={{ gap: 10 }}>
          {items.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => n.venue_id && router.push(`/mekan/${n.venue_id}`)}
              accessibilityRole="link"
              accessibilityLabel={`${n.title}. ${n.body ?? ''}`}
            >
              <Box bg={n.read_at ? colors.card : colors.orangeSoft} padded={false}>
                <View style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center' }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderWidth: 3,
                      borderColor: colors.ink,
                      backgroundColor: colors.orange,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="ticket" size={20} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <P raw style={{ fontFamily: fonts.pixel, fontSize: 19, lineHeight: 22 }} numberOfLines={2}>
                      {n.title}
                    </P>
                    {n.body ? (
                      <Small raw numberOfLines={2} style={{ color: colors.ink }}>
                        {n.body}
                      </Small>
                    ) : null}
                    <Small style={{ marginTop: 2 }}>
                      {timeAgo(n.created_at)}
                      {n.read_at ? '' : ' · yeni'}
                    </Small>
                  </View>
                  <Icon name="arrow-right" size={18} color={colors.ink} />
                </View>
              </Box>
            </Pressable>
          ))}
        </View>
      )}
    </StudentPage>
  );
}
