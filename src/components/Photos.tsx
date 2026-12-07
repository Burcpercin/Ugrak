import React, { useCallback, useEffect, useState } from 'react';
import { Image, Modal, Platform, ScrollView, View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { api, errorMessage } from '@/lib/api';
import { MAX_PHOTOS, pickPhoto } from '@/lib/photos';
import type { VenuePhoto } from '@/lib/types';
import { CATEGORY_LABEL, colors, fonts } from '@/theme';
import { Banner, Button, Row, Small } from './ui';
import { Icon, type IconName } from './Icon';

/** Kategoriye göre ikon (kapak yer tutucusu ve mekan sayfası başlığı). */
export const CATEGORY_ICON: Record<string, IconName> = {
  kafe: 'coffee',
  restoran: 'soup',
  fastfood: 'sandwich',
  tatli: 'cake-slice',
  bar: 'beer',
  'kutuphane-kafe': 'book-open',
};

/** Fotoğraf yoksa kategoriye göre sade bir kapak. */
export function PhotoPlaceholder({
  category,
  height,
  fill,
  caption = true,
}: {
  category: string;
  height: number;
  fill?: boolean;
  /** "Kafe · fotoğraf yok" yazısı (mekan kartında sade görünsün diye kapatılabilir) */
  caption?: boolean;
}) {
  return (
    <View
      style={[
        { height, backgroundColor: colors.grey, alignItems: 'center', justifyContent: 'center', gap: 8 },
        fill && { height: undefined, minHeight: height, flex: 1 },
      ]}
    >
      <Icon name={CATEGORY_ICON[category] ?? 'map-pin'} size={Math.round(height / 3.5)} color={colors.muted} strokeWidth={1.5} />
      {caption ? <Small>{CATEGORY_LABEL[category] ?? ''} · fotoğraf yok</Small> : null}
    </View>
  );
}

/** Mekan sayfası: büyük fotoğraf + küçük resimler. Büyük fotoğrafa basınca tam ekran açılır. */
/** wide: masaüstünde geniş kapak (16:9); telefonda 4:3. */
export function PhotoGallery({
  photos,
  category,
  name,
  wide,
}: {
  photos: VenuePhoto[] | undefined;
  category: string;
  name: string;
  wide?: boolean;
}) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const list = photos ?? [];
  useEffect(() => setI(0), [list.length]);
  if (list.length === 0) return <PhotoPlaceholder category={category} height={wide ? 170 : 150} />;
  const idx = Math.min(i, list.length - 1);
  const cur = list[idx];
  return (
    <View>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Fotoğrafı tam ekran aç"
        style={{ width: '100%', aspectRatio: wide ? 16 / 9 : 4 / 3, backgroundColor: colors.grey }}
      >
        <Image
          source={{ uri: cur.url }}
          accessibilityLabel={`${name} fotoğrafı ${idx + 1}/${list.length}`}
          resizeMode="cover"
          style={{ width: '100%', height: '100%' }}
        />
        {/* Sağ altta "tam ekran" işareti + kaçıncı fotoğraf */}
        <View
          style={{
            position: 'absolute',
            right: 10,
            bottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: 'rgba(20,24,43,0.78)',
            paddingHorizontal: 8,
            paddingVertical: 5,
          }}
        >
          <Icon name="maximize-2" size={14} color="#fff" />
          <Text raw style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
            {idx + 1}/{list.length}
          </Text>
        </View>
      </Pressable>
      {list.length > 1 ? (
        // flexGrow 0: küçük resim şeridi uzayıp küçük resimleri dikine germesin
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 8, flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 8, alignItems: 'flex-start' }}
        >
          {list.map((p, k) => (
            <Pressable
              key={p.id}
              onPress={() => setI(k)}
              accessibilityRole="button"
              accessibilityLabel={`Fotoğraf ${k + 1}`}
              style={{ borderWidth: 3, borderColor: k === idx ? colors.accentText : colors.ink }}
            >
              <Image source={{ uri: p.url }} style={{ width: 64, height: 48 }} resizeMode="cover" />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <PhotoViewer photos={list} index={idx} visible={open} name={name} onIndex={setI} onClose={() => setOpen(false)} />
    </View>
  );
}

/** Tam ekran fotoğraf: fotoğrafın tamamı kesilmeden görünür; oklarla (web'de klavye okları da) gezilir. */
function PhotoViewer({
  photos,
  index,
  visible,
  name,
  onIndex,
  onClose,
}: {
  photos: VenuePhoto[];
  index: number;
  visible: boolean;
  name: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const n = photos.length;
  const go = useCallback((d: number) => onIndex((index + d + n) % n), [index, n, onIndex]);
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && n > 1) go(1);
      else if (e.key === 'ArrowLeft' && n > 1) go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, go, n, onClose]);
  if (!visible || n === 0) return null;
  const cur = photos[Math.min(index, n - 1)];
  const arrow = (dir: -1 | 1) => (
    <Pressable
      onPress={() => go(dir)}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Önceki fotoğraf' : 'Sonraki fotoğraf'}
      style={{
        position: 'absolute',
        top: '50%',
        marginTop: -24,
        [dir < 0 ? 'left' : 'right']: 12,
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.paper,
        borderWidth: 3,
        borderColor: colors.ink,
      }}
    >
      <Icon name={dir < 0 ? 'chevron-left' : 'chevron-right'} size={26} color={colors.ink} />
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0C0E1A' }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text raw style={{ color: '#fff', fontWeight: '700', fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
            {name} · {Math.min(index, n - 1) + 1}/{n}
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper, borderWidth: 3, borderColor: colors.ink }}
          >
            <Icon name="x" size={24} color={colors.ink} />
          </Pressable>
        </Row>
        <View style={{ flex: 1, paddingHorizontal: 12, paddingBottom: 16 }}>
          <Image
            source={{ uri: cur.url }}
            accessibilityLabel={`${name} fotoğrafı ${Math.min(index, n - 1) + 1}/${n}`}
            resizeMode="contain"
            style={{ flex: 1, width: '100%' }}
          />
          {n > 1 ? arrow(-1) : null}
          {n > 1 ? arrow(1) : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Mekan sahibi paneli ve admin için fotoğraf yönetimi: ekle, sil, kapak yap.
 * Yetki sunucuda da kontrol edilir (sadece kendi mekanı / admin).
 */
export function PhotoManager({ venueId, onChanged }: { venueId: string; onChanged?: () => void }) {
  const [photos, setPhotos] = useState<VenuePhoto[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const reload = useCallback(async () => {
    try {
      setPhotos(await api.venuePhotos(venueId));
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    }
  }, [venueId]);
  useEffect(() => {
    reload();
  }, [reload]);

  async function run(key: string, fn: () => Promise<void>, ok: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      await reload();
      onChanged?.();
      setMsg({ kind: 'ok', text: ok });
    } catch (e) {
      setMsg({ kind: 'error', text: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  }

  const full = (photos?.length ?? 0) >= MAX_PHOTOS;
  return (
    <View>
      <Small style={{ marginBottom: 10 }}>
        En fazla {MAX_PHOTOS} fotoğraf. İlk fotoğraf kapak olur. Yüklemeden önce fotoğraf küçültülür ve içindeki konum bilgisi
        silinir. Müşterilerin yüzü net görünen fotoğraf yükleme (KVKK).
      </Small>
      <Row style={{ flexWrap: 'wrap', gap: 10 }}>
        {(photos ?? []).map((p, k) => (
          <View key={p.id} style={{ width: 150, borderWidth: 3, borderColor: k === 0 ? colors.accentText : colors.ink, backgroundColor: colors.card }}>
            <Image source={{ uri: p.url }} style={{ width: '100%', height: 100 }} resizeMode="cover" accessibilityLabel={`Fotoğraf ${k + 1}`} />
            <View style={{ padding: 6, gap: 4 }}>
              {k === 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="star" size={14} color={colors.accentText} fill={colors.accentText} />
                  <Text style={{ fontFamily: fonts.pixel, fontSize: 15, color: colors.accentText }}>KAPAK</Text>
                </View>
              ) : (
                <Pressable
                  onPress={() => run(`kapak-${p.id}`, () => api.setVenueCover(p.id), 'Kapak fotoğrafı değişti.')}
                  disabled={!!busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Fotoğraf ${k + 1}'i kapak yap`}
                >
                  <Small style={{ color: colors.link, fontWeight: '700' }}>Kapak yap</Small>
                </Pressable>
              )}
              <Pressable
                onPress={() => run(`sil-${p.id}`, () => api.deleteVenuePhoto(p.id), 'Fotoğraf silindi.')}
                disabled={!!busy}
                accessibilityRole="button"
                accessibilityLabel={`Fotoğraf ${k + 1}'i sil`}
              >
                <Small style={{ color: colors.red, fontWeight: '700' }}>{busy === `sil-${p.id}` ? 'Siliniyor…' : 'Sil'}</Small>
              </Pressable>
            </View>
          </View>
        ))}
      </Row>
      {photos && photos.length === 0 ? <Small style={{ marginBottom: 8 }}>Henüz fotoğraf yok.</Small> : null}
      {msg ? <Banner kind={msg.kind} text={msg.text} /> : null}
      <Button
        small
        icon={full ? undefined : 'camera'}
        title={full ? 'EN FAZLA 6 FOTOĞRAF' : 'FOTOĞRAF EKLE'}
        disabled={full || !!busy}
        loading={busy === 'ekle'}
        style={{ alignSelf: 'flex-start', marginTop: 10 }}
        onPress={async () => {
          setMsg(null);
          let picked;
          try {
            picked = await pickPhoto();
          } catch (e) {
            return setMsg({ kind: 'error', text: errorMessage(e) });
          }
          if (!picked) return;
          await run('ekle', () => api.addVenuePhoto(venueId, picked), 'Fotoğraf eklendi; öğrenciler mekan sayfasında görüyor.');
        }}
      />
    </View>
  );
}
