import React, { useEffect, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { api } from '@/lib/api';
import { useAuth, type BanInfo } from '@/lib/auth';
import type { ModerationAction, ModerationNotice } from '@/lib/types';
import { colors } from '@/theme';
import { Box, Button, P, Small } from './ui';
import { IconTitle, type IconName } from './Icon';
import { Sheet } from './PanelKit';
import { dateLocale } from '@/i18n';

/** "12.12.2026 14:30" — kalıcıysa "süresiz" */
export function untilText(until: string | null | undefined) {
  if (!until) return '';
  if (until === 'infinity') return 'süresiz';
  return new Date(until).toLocaleString(dateLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Askı/yasak süresince neyin yapılamayacağı (rol bazında). */
function limitsText(owner: boolean) {
  return owner
    ? 'Panelini görebilir ve kasada öğrenci kodlarını onaylayabilirsin. Kampanya açamaz, yorumlara cevap yazamaz, saat ve fotoğraf değiştiremezsin.'
    : 'Mekanları ve kampanyaları görebilirsin. Puan veremez, yorum yazamaz, oy veremez, şikayet edemez ve kampanya kodu alamazsın.';
}

/** Profilde ve panelde gösterilen askı/yasak kutusu. */
export function BanNotice({ ban, owner, style }: { ban: BanInfo; owner?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Box bg={colors.redSoft} style={[{ marginBottom: 16 }, style]}>
      <IconTitle icon="ban" style={{ marginBottom: 4 }}>
        {ban.permanent ? 'Hesabın kalıcı olarak yasaklandı' : 'Hesabın askıda'}
      </IconTitle>
      {ban.reason ? <P style={{ fontSize: 14 }}>Gerekçe: {ban.reason}</P> : null}
      {!ban.permanent ? <P style={{ fontSize: 14 }}>Bitiş: {untilText(ban.until)}</P> : null}
      <Small style={{ marginTop: 6, color: colors.ink }}>{limitsText(!!owner)}</Small>
      <Small style={{ marginTop: 6 }}>Bir hata olduğunu düşünüyorsan Uğrak ekibine yazabilirsin.</Small>
    </Box>
  );
}

const NOTICE: Record<ModerationAction, { icon: IconName; title: string; bg: () => string }> = {
  uyari: { icon: 'triangle-alert', title: 'Uğrak ekibinden uyarı', bg: () => colors.amberSoft },
  aski: { icon: 'ban', title: 'Hesabın askıya alındı', bg: () => colors.redSoft },
  kalici: { icon: 'ban', title: 'Hesabın kalıcı olarak yasaklandı', bg: () => colors.redSoft },
  kaldir: { icon: 'shield-check', title: 'Askın kaldırıldı', bg: () => colors.greenSoft },
};

/**
 * Girişten sonra bir kez: kullanıcının henüz görmediği uyarı / askı bildirimlerini
 * gösterir. "Anladım" deyince bir daha çıkmaz. Admin için çalışmaz.
 */
export function ModerationNotices() {
  const { profile, refreshProfile } = useAuth();
  const [items, setItems] = useState<ModerationNotice[]>([]);
  const [busy, setBusy] = useState(false);
  const checked = useRef<string | null>(null);
  const uid = profile && profile.role !== 'admin' ? profile.id : null;

  useEffect(() => {
    if (!uid || checked.current === uid) return;
    checked.current = uid;
    api
      .myModerationNotices()
      .then(setItems)
      .catch(() => setItems([]));
  }, [uid]);

  if (!uid || items.length === 0) return null;
  const owner = profile?.role === 'venue_owner';
  const close = async () => {
    setBusy(true);
    try {
      await api.ackModerationNotices();
    } catch {
      // bir sonraki girişte tekrar gösterilir
    }
    setBusy(false);
    setItems([]);
    refreshProfile();
  };

  return (
    <Sheet visible title="Hesabınla ilgili bildirim" onClose={close}>
      <View style={{ gap: 12 }}>
        {items.map((n) => {
          const k = NOTICE[n.action];
          return (
            <Box key={n.id} bg={k.bg()}>
              <IconTitle icon={k.icon} style={{ marginBottom: 4 }}>
                {k.title}
              </IconTitle>
              <P style={{ fontSize: 14 }}>{n.action === 'kaldir' ? 'Not' : 'Gerekçe'}: {n.reason}</P>
              {n.action === 'aski' ? <P style={{ fontSize: 14 }}>Bitiş: {untilText(n.until)}</P> : null}
              {n.action === 'aski' || n.action === 'kalici' ? (
                <Small style={{ marginTop: 6, color: colors.ink }}>{limitsText(owner)}</Small>
              ) : n.action === 'uyari' ? (
                <Small style={{ marginTop: 6, color: colors.ink }}>
                  Hesabın etkilenmedi. Kurallara uymayan içerikler tekrarlanırsa hesabın askıya alınabilir.
                </Small>
              ) : (
                <Small style={{ marginTop: 6, color: colors.ink }}>Uğrak'ı yeniden tam olarak kullanabilirsin.</Small>
              )}
              <Small style={{ marginTop: 4 }}>{new Date(n.created_at).toLocaleDateString(dateLocale())}</Small>
            </Box>
          );
        })}
        <Button title="ANLADIM" loading={busy} onPress={close} />
      </View>
    </Sheet>
  );
}
