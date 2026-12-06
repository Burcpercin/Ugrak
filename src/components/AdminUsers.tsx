import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AdminUser, ModerationAction, ModerationLogItem } from '@/lib/types';
import { colors } from '@/theme';
import { Badge, Banner, Box, Button, Field, H3, Loading, P, Row, Small } from './ui';
import { ConfirmButton, Pill, Sheet, fmtDate, fmtDateTime } from './PanelKit';
import { untilText } from './Moderation';
import { BlockedTerms } from './admin/BlockedTerms';

// =====================================================================
// Admin → Kullanıcılar: arama, uyarı / askı / kalıcı yasak, yasaklı ifadeler.
// Bütün kurallar veritabanında da kontrol edilir (21_bans_suspensions, 20_profanity_filter).
// =====================================================================

const ROLE_LABEL: Record<AdminUser['role'], string> = { student: 'ÖĞRENCİ', venue_owner: 'MEKAN', admin: 'ADMİN' };

type Choice = { key: string; action: ModerationAction; days?: 7 | 30; label: string; help: (owner: boolean) => string };

const CHOICES: Choice[] = [
  {
    key: 'uyari',
    action: 'uyari',
    label: 'Uyarı',
    help: () => 'Hesap etkilenmez. Kullanıcı bir sonraki girişte uyarıyı ve gerekçeyi görür.',
  },
  {
    key: 'aski7',
    action: 'aski',
    days: 7,
    label: '7 gün askı',
    help: (o) => askiHelp(o, 7),
  },
  {
    key: 'aski30',
    action: 'aski',
    days: 30,
    label: '30 gün askı',
    help: (o) => askiHelp(o, 30),
  },
  {
    key: 'kalici',
    action: 'kalici',
    label: 'Kalıcı yasak',
    help: (o) =>
      o
        ? 'Hesaba bir daha giriş yapılamaz, açık oturumları kapanır. Yorumlara yazdığı cevaplar kaldırılır (metinler kayıtta saklanır), aktif kampanyaları durur. Aynı e-postayla yeni hesap açılamaz.'
        : 'Hesaba bir daha giriş yapılamaz, açık oturumları kapanır ve bütün yorumları gizlenir (yasak kalkarsa geri açılır). Aynı e-postayla yeni hesap açılamaz.',
  },
];

function askiHelp(owner: boolean, days: number) {
  return owner
    ? `${days} gün boyunca kampanya açamaz/değiştiremez, cevap yazamaz, saat ve fotoğraf değiştiremez. Kasada kod onayı açık kalır.`
    : `${days} gün boyunca puan veremez, yorum yazamaz/düzenleyemez, oy veremez, şikayet edemez, kod alamaz. Mevcut yorumları görünür kalır.`;
}

const LOG_LABEL: Record<ModerationAction, string> = {
  uyari: 'Uyarı',
  aski: 'Askı',
  kalici: 'Kalıcı yasak',
  kaldir: 'Kaldırıldı',
};

function banLabel(u: Pick<AdminUser, 'banned_until'>) {
  if (!u.banned_until) return null;
  return u.banned_until === 'infinity' ? 'KALICI YASAKLI' : `ASKIDA · ${untilText(u.banned_until)}`;
}

export function AdminUsers() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await api.adminUsers(query));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [query]);
  useEffect(() => {
    setData(null);
    void reload();
  }, [reload]);

  return (
    <View>
      <P style={{ fontSize: 14, color: colors.muted, marginBottom: 12 }}>
        Arama boşken dikkat gerektirenler önce gelir: askıdakiler, son 30 günde 3+ yorumu şikayetle gizlenenler ve
        yorumları hakkında açık şikayet olanlar.
      </P>
      <Row style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Field
            label="Ad ya da e-posta"
            value={q}
            onChangeText={setQ}
            placeholder="ör. ali ya da @istanbularel"
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => setQuery(q.trim())}
            maxLength={60}
          />
        </View>
        <Button small title="ARA" onPress={() => setQuery(q.trim())} style={{ marginBottom: 14 }} />
        {query ? (
          <Button
            small
            variant="secondary"
            title="Temizle"
            onPress={() => {
              setQ('');
              setQuery('');
            }}
            style={{ marginBottom: 14 }}
          />
        ) : null}
      </Row>
      {msg ? <Banner kind="ok" text={msg} /> : null}
      {error ? <Banner kind="error" text={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.length === 0 ? <Small>Kullanıcı bulunamadı.</Small> : null}
      {(data ?? []).map((u) => (
        <UserRow key={u.id} u={u} onOpen={() => { setMsg(null); setSelected(u); }} />
      ))}

      <ModerateSheet
        user={selected}
        onClose={() => setSelected(null)}
        onDone={async (m) => {
          setSelected(null);
          setMsg(m);
          await reload();
        }}
      />

      <BlockedTerms />
    </View>
  );
}

function UserRow({ u, onOpen }: { u: AdminUser; onOpen: () => void }) {
  const ban = banLabel(u);
  const flag = u.auto_hidden_30d >= 3;
  return (
    <Box style={{ marginBottom: 10 }} bg={ban ? colors.redSoft : flag ? colors.amberSoft : colors.card}>
      <Row style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Row style={{ gap: 8, flexWrap: 'wrap' }}>
            <H3 raw style={{ fontSize: 18 }}>{u.display_name}</H3>
            <Badge text={ROLE_LABEL[u.role]} bg={u.role === 'venue_owner' ? colors.greenSoft : u.role === 'admin' ? colors.blueSoft : colors.paper} />
            {ban ? <Badge icon="ban" text={ban} bg={colors.red} fg="#fff" /> : null}
            {flag ? <Badge icon="triangle-alert" text="DİKKAT" bg={colors.yellow} /> : null}
          </Row>
          <Small raw numberOfLines={1}>{u.email}</Small>
          <Small>
            {u.role === 'venue_owner' ? (u.venues.length ? u.venues.join(', ') : 'Mekanı yok') : (u.university ?? '—')} · kayıt{' '}
            {fmtDate(u.created_at)}
          </Small>
          <Small style={{ marginTop: 2, color: colors.ink }}>
            {u.review_count} yorum · {u.hidden_count} gizli · {u.open_reports} açık şikayet · {u.warning_count} uyarı
            {flag ? ` · son 30 günde ${u.auto_hidden_30d} yorumu otomatik gizlendi` : ''}
          </Small>
          {u.ban_reason ? <Small style={{ marginTop: 2 }}>Gerekçe: {u.ban_reason}</Small> : null}
        </View>
        {u.role !== 'admin' ? <Button small variant={ban ? 'secondary' : 'primary'} title="İşlem" onPress={onOpen} /> : null}
      </Row>
    </Box>
  );
}

/**
 * Bir kullanıcıya işlem uygulama penceresi. Kullanıcılar sekmesinden ya da
 * Şikayetler / Yorumlar sekmesindeki "Yazar" kısayolundan açılır.
 */
export function ModerateSheet({
  user,
  onClose,
  onDone,
}: {
  user: AdminUser | null;
  onClose: () => void;
  onDone: (msg: string) => void | Promise<void>;
}) {
  const { profile } = useAuth();
  const [choice, setChoice] = useState<string>('uyari');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<ModerationLogItem[] | null>(null);

  useEffect(() => {
    setReason('');
    setTouched(false);
    setError(null);
    setLog(null);
    setChoice(user?.banned_until ? 'kaldir' : 'uyari');
    if (user) api.adminModerationLog(user.id).then(setLog).catch(() => setLog([]));
  }, [user]);

  if (!user) return null;
  const owner = user.role === 'venue_owner';
  const banned = !!user.banned_until;
  const permanent = user.banned_until === 'infinity';
  const self = profile?.id === user.id;
  const options: Choice[] = [
    ...CHOICES.filter((c) => !(permanent && c.action === 'aski')),
    ...(banned
      ? [{ key: 'kaldir', action: 'kaldir' as const, label: 'Askıyı kaldır', help: () => 'Hesap hemen normale döner. Kalıcı yasakla gizlenen yorumlar geri açılır; kaldırılan cevaplar ve durdurulan kampanyalar geri gelmez.' }]
      : []),
  ];
  const c = options.find((x) => x.key === choice) ?? options[0];
  const trimmed = reason.trim();
  const reasonError = trimmed.length < 5 ? 'Gerekçe en az 5 karakter olmalı. Kullanıcı bu metni görür.' : null;

  const apply = async () => {
    setTouched(true);
    if (reasonError) return;
    setBusy(true);
    setError(null);
    try {
      const until = await api.adminModerate(user.id, c.action, trimmed, c.days);
      await onDone(
        c.action === 'uyari'
          ? `${user.display_name} uyarıldı.`
          : c.action === 'kaldir'
            ? `${user.display_name} için askı/yasak kaldırıldı.`
            : c.action === 'kalici'
              ? `${user.display_name} kalıcı olarak yasaklandı.`
              : `${user.display_name} ${untilText(until)} tarihine kadar askıya alındı.`,
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title={user.display_name} onClose={onClose}>
      <Small raw>{user.email}</Small>
      <Small style={{ marginBottom: 10 }}>
        {ROLE_LABEL[user.role]} · {user.review_count} yorum · {user.hidden_count} gizli · {user.open_reports} açık şikayet
      </Small>
      {banned ? <Banner kind="error" title={banLabel(user) ?? ''} text={user.ban_reason ? `Gerekçe: ${user.ban_reason}` : undefined} /> : null}

      {self || user.role === 'admin' ? (
        <Banner kind="warn" text={self ? 'Kendi hesabına işlem yapamazsın.' : 'Adminlere işlem yapılamaz.'} />
      ) : (
        <>
          <Row style={{ flexWrap: 'wrap', marginBottom: 6 }}>
            {options.map((o) => (
              <Pill key={o.key} label={o.label} active={o.key === c.key} onPress={() => setChoice(o.key)} />
            ))}
          </Row>
          <Small style={{ marginBottom: 12, color: colors.ink }}>{c.help(owner)}</Small>
          <Field
            label={c.action === 'kaldir' ? 'Not (kullanıcı görür)' : 'Gerekçe (kullanıcı görür)'}
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={300}
            placeholder={c.action === 'kaldir' ? 'ör. İtirazı haklı bulundu' : 'ör. Yorumlarında tekrarlayan hakaret'}
            error={touched ? reasonError : null}
            hint={`${trimmed.length}/300`}
            style={{ minHeight: 80, textAlignVertical: 'top' }}
          />
          {error ? <Banner kind="error" text={error} /> : null}
          <ConfirmButton
            title={c.action === 'kaldir' ? 'KALDIR' : 'UYGULA'}
            confirmTitle="EMİN MİSİN? TEKRAR DOKUN"
            variant={c.action === 'kalici' ? 'danger' : 'primary'}
            loading={busy}
            onConfirm={apply}
          />
        </>
      )}

      <H3 style={{ fontSize: 18, marginTop: 18, marginBottom: 6 }}>Geçmiş</H3>
      {!log ? <Loading /> : null}
      {log && log.length === 0 ? <Small>Bu kullanıcıya daha önce işlem yapılmamış.</Small> : null}
      {(log ?? []).map((m) => (
        <View key={m.id} style={{ borderTopWidth: 1, borderColor: colors.divider, paddingVertical: 6 }}>
          <Small style={{ color: colors.ink }}>
            {LOG_LABEL[m.action]}
            {m.action === 'aski' && m.until ? ` (bitiş ${untilText(m.until)})` : ''} · {fmtDateTime(m.created_at)} ·{' '}
            {m.admin_name ?? 'silinmiş admin'}
            {m.seen_at ? ' · görüldü' : ''}
          </Small>
          <Small raw>{m.reason}</Small>
          {m.action === 'kalici' && m.details?.login_blocked === false ? (
            <Small style={{ color: colors.red }}>
              Giriş engeli konulamadı (Supabase Auth yetkisi). Yasak yine geçerli: hesap hiçbir şey yazamaz ve uygulama açılınca oturumu kapatılır.
            </Small>
          ) : null}
        </View>
      ))}
    </Sheet>
  );
}

/** Şikayetler / Yorumlar sekmesindeki "Yazar" kısayolu: yorumun yazarını bulup pencereyi açar. */
export function AuthorButton({ reviewId, onDone }: { reviewId: string; onDone?: (msg: string) => void | Promise<void> }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        small
        variant="secondary"
        title="Yazar"
        icon="user-x"
        loading={busy}
        accessibilityHint="Yorumu yazan kişiye uyarı, askı ya da yasak uygula"
        onPress={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await api.adminUsers('', reviewId);
            if (r[0]) setUser(r[0]);
            else setError('Yazar bulunamadı (hesap silinmiş olabilir).');
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
      {error ? <Small style={{ color: colors.red }}>{error}</Small> : null}
      <ModerateSheet
        user={user}
        onClose={() => setUser(null)}
        onDone={async (m) => {
          setUser(null);
          await onDone?.(m);
        }}
      />
    </>
  );
}
