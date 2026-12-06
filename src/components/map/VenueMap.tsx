import React, { useMemo, useState } from 'react';
import { Modal, View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VenueListItem } from '@/lib/types';
import { openLabel, openState } from '@/lib/hours';
import { formatDistance } from '@/lib/universities';
import { CATEGORY_LABEL, colors, fonts } from '@/theme';
import { priceText } from '../VenueCard';
import { Button, H3, Row, ScoreTile, Small } from '../ui';
import { MapFrame } from './MapFrame';
import type { MapInbound, MapOrigin, MapOutbound } from './mapHtml';
import { IconText } from '../Icon';
import { trackScreenOnce } from '@/lib/usage';
import { openDirections } from '@/lib/directions';

type Item = { v: VenueListItem; d: number | null };

/**
 * Keşfet'teki küçük harita. Listeyle aynı filtreli mekanları gösterir.
 * Dokununca tam ekran açılır; orada pine dokununca mekan kartı çıkar.
 * Harita yüklenemezse kutu gizlenir, liste normal çalışır.
 */
export function VenueMap({
  items,
  origin,
  height = 180,
  onOpenVenue,
}: {
  items: Item[];
  origin: MapOrigin | null;
  height?: number;
  onOpenVenue: (id: string) => void;
}) {
  const [open, setOpenRaw] = useState(false);
  const setOpen = (v: boolean) => {
    if (v) trackScreenOnce('harita');
    setOpenRaw(v);
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const insets = useSafeAreaInsets();

  const points = useMemo(
    () =>
      items.map(({ v }) => ({
        id: v.id,
        name: v.name,
        lat: v.lat,
        lng: v.lng,
        score: v.stats.avg_overall,
        campaign: v.campaigns.length > 0,
        category: v.category,
        open: (() => {
          const st = openState(v.hours);
          return st.known ? st.open : null;
        })(),
      })),
    [items],
  );
  // Konum varsa harita konumun çevresine odaklanır: 3 km içindekiler, yoksa en yakın 5 mekan.
  const focusIds = useMemo(() => {
    if (!origin) return null;
    const near = items.filter((x) => x.d != null && x.d <= 3000);
    const pick = near.length >= 2 ? near : [...items].sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity)).slice(0, 5);
    return pick.map((x) => x.v.id);
  }, [items, origin]);
  // Filtre değişince harita yeniden ortalanır; sadece seçim değişince kaydırılmaz.
  const miniData = useMemo<MapInbound>(() => ({ type: 'data', points, origin, selectedId: null, fit: true, focusIds }), [points, origin, focusIds]);
  const fullBase = useMemo<MapInbound>(() => ({ type: 'data', points, origin, selectedId: null, fit: true, focusIds }), [points, origin, focusIds]);
  const fullData = useMemo<MapInbound>(
    () => (selected ? { ...fullBase, selectedId: selected, fit: false } : fullBase),
    [fullBase, selected],
  );

  const sel = selected ? items.find((x) => x.v.id === selected) ?? null : null;
  const onMsg = (m: MapOutbound) => {
    if (m.type === 'error') setFailed(true);
    if (m.type === 'select') setSelected(m.id);
  };

  if (failed) return null;

  return (
    <>
      <View
        style={{ height, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.grey, marginBottom: 16, overflow: 'hidden' }}
      >
        <MapFrame interactive={false} data={miniData} onMessage={onMsg} testID="mini-harita" />
        {/* Küçük harita kaydırılmaz; üstündeki şeffaf alan dokununca büyütür */}
        <Pressable
          onPress={() => {
            setSelected(null);
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Haritayı büyüt, ${items.length} mekan`}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <View
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              backgroundColor: colors.paper,
              borderWidth: 2,
              borderColor: colors.ink,
              paddingHorizontal: 8,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontFamily: fonts.pixel, fontSize: 16, color: colors.ink }}>⤢ HARİTADA GÖR · {items.length} MEKAN</Text>
          </View>
        </Pressable>
      </View>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.paper, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 3, borderColor: colors.ink }}>
            <View style={{ flexShrink: 1 }}>
              <H3>Harita</H3>
              <Small numberOfLines={1}>
                {items.length} mekan{origin ? ` · ${origin.label}` : ''}
              </Small>
            </View>
            <Button small variant="secondary" title="Küçült" onPress={() => setOpen(false)} />
          </Row>
          <View style={{ flex: 1 }}>
            {open ? <MapFrame interactive data={fullData} onMessage={onMsg} testID="buyuk-harita" /> : null}
          </View>
          {sel ? (
            <View style={{ borderTopWidth: 3, borderColor: colors.ink, backgroundColor: colors.card, padding: 12 }}>
              <Row style={{ gap: 12, alignItems: 'center' }}>
                <ScoreTile value={sel.v.stats.avg_overall} />
                <View style={{ flex: 1 }}>
                  <H3 raw numberOfLines={1}>{sel.v.name}</H3>
                  <Small numberOfLines={1}>
                    {CATEGORY_LABEL[sel.v.category] ?? sel.v.category} · {priceText(sel.v.price_level)}
                    {sel.d != null ? ` · ${formatDistance(sel.d)}` : ''}
                  </Small>
                  {openLabel(openState(sel.v.hours)) ? (
                    <IconText icon="clock" numberOfLines={1}>
                      {openLabel(openState(sel.v.hours))}
                    </IconText>
                  ) : null}
                  {sel.v.campaigns.length > 0 ? (
                    <IconText icon="ticket" color={colors.accentText} textStyle={{ fontWeight: '700' }} numberOfLines={1}>
                      {sel.v.campaigns[0].discount_text} · {sel.v.campaigns[0].title}
                    </IconText>
                  ) : null}
                </View>
              </Row>
              <Row style={{ gap: 10, marginTop: 10 }}>
                <Button
                  iconRight="arrow-right"
                  title="MEKANA GİT"
                  style={{ flexGrow: 1 }}
                  onPress={() => {
                    setOpen(false);
                    onOpenVenue(sel.v.id);
                  }}
                />
                <Button
                  variant="secondary"
                  icon="navigation"
                  title="Yol tarifi"
                  accessibilityHint="Google Maps'te açılır"
                  onPress={() => void openDirections(sel.v.lat, sel.v.lng, sel.d)}
                />
              </Row>
            </View>
          ) : (
            <View style={{ borderTopWidth: 3, borderColor: colors.ink, backgroundColor: colors.card, padding: 12 }}>
              <Small>Bir pine dokun: mekanın kartı ve yol tarifi burada açılır.</Small>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}
