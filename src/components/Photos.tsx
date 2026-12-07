import React, { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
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

/** Mekan sayfası: büyük fotoğraf + küçük resimler. */
/** fill: bulunduğu kutunun boş yüksekliğini doldur (masaüstünde yan kutuyla aynı boy). */
export function PhotoGallery({
  photos,
  category,
  name,
  fill,
}: {
  photos: VenuePhoto[] | undefined;
  category: string;
  name: string;
  fill?: boolean;
}) {
  const [i, setI] = useState(0);
  const list = photos ?? [];
  useEffect(() => setI(0), [list.length]);
  if (list.length === 0) return <PhotoPlaceholder category={category} height={fill ? 220 : 150} fill={fill} />;
  const cur = list[Math.min(i, list.length - 1)];
  return (
    <View style={fill ? { flex: 1 } : undefined}>
      {/* Fotoğraf kesilmeden (contain) ortada durur; kalan boşluğu aynı fotoğrafın bulanık hali doldurur.
          Masaüstünde (fill) alan yan kutuyla aynı boya uzar, telefonda 4:3 kalır. */}
      <View
        style={[
          { width: '100%', overflow: 'hidden', backgroundColor: colors.ink },
          fill ? { flex: 1, minHeight: 220 } : { aspectRatio: 4 / 3 },
        ]}
      >
        <Image
          source={{ uri: cur.url }}
          blurRadius={24}
          resizeMode="cover"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale: 1.2 }], opacity: 0.75 }}
        />
        <Image
          source={{ uri: cur.url }}
          accessibilityLabel={`${name} fotoğrafı ${i + 1}/${list.length}`}
          resizeMode="contain"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      </View>
      {list.length > 1 ? (
        // flexGrow 0: geniş ekranda kart yüksekliği uzayınca boş alanı ana fotoğraf alsın,
        // küçük resim şeridi uzayıp küçük resimleri dikine germesin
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
              style={{ borderWidth: 3, borderColor: k === i ? colors.accentText : colors.ink }}
            >
              <Image source={{ uri: p.url }} style={{ width: 64, height: 48 }} resizeMode="cover" />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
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
