import React, { useRef, useState } from 'react';
import { Modal, View, useWindowDimensions } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { usePrefs } from '@/lib/themePref';
import { tr, type Lang } from '@/i18n';
import { colors, fonts, LIME } from '@/theme';
import { Icon } from './Icon';

const LANGS: { key: Lang; label: string; name: string }[] = [
  { key: 'tr', label: 'TR', name: 'Türkçe' },
  { key: 'en', label: 'EN', name: 'English' },
];

/**
 * Dil seçici (TR / EN). Seçim sadece bu cihazda saklanır.
 * `onDark`: koyu zeminde (panel kenar çubuğu) kullanılırken.
 */
export function LangSwitch({
  onDark = false,
  size = 'md',
  align = 'flex-start',
}: {
  onDark?: boolean;
  size?: 'sm' | 'md';
  /** Sütun içinde nereye yaslanacağı (genişliği doldurmasın diye) */
  align?: 'flex-start' | 'flex-end' | 'center';
}) {
  const { prefs, setPrefs } = usePrefs();
  const ink = onDark ? '#FFFFFF' : colors.ink;
  const fs = size === 'sm' ? 14 : 16;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={tr('Dil')}
      style={{ flexDirection: 'row', alignSelf: align, borderWidth: 2, borderColor: ink }}
    >
      {LANGS.map((l, i) => {
        const on = prefs.lang === l.key;
        return (
          <Pressable
            key={l.key}
            onPress={() => {
              if (!on) void setPrefs({ lang: l.key });
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={l.name}
            hitSlop={4}
            style={({ hovered }: any) => ({
              paddingHorizontal: size === 'sm' ? 6 : 8,
              paddingVertical: size === 'sm' ? 1 : 3,
              backgroundColor: on ? (onDark ? '#C6F432' : colors.ink) : hovered ? (onDark ? 'rgba(255,255,255,0.12)' : colors.orangeSoft) : 'transparent',
              borderLeftWidth: i > 0 ? 2 : 0,
              borderColor: ink,
            })}
          >
            <Text raw style={{ fontFamily: fonts.pixel, fontSize: fs, color: on ? (onDark ? '#14182B' : colors.bg) : ink }}>
              {l.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const MENU_W = 168;
const MENU_H = 2 * 44 + 6;

/**
 * Açılır dil kutusu (üst menüde profilin sağında, panellerde ve giriş ekranlarında).
 * Kutuya dokununca altında (yer yoksa üstünde) iki seçenekli bir liste açılır.
 */
export function LangMenu({ onDark = false, compact = false }: { onDark?: boolean; compact?: boolean }) {
  const { prefs, setPrefs } = usePrefs();
  const [open, setOpen] = useState<{ x: number; y: number } | null>(null);
  const btn = useRef<React.ComponentRef<typeof View>>(null);
  const win = useWindowDimensions();
  const cur = LANGS.find((l) => l.key === prefs.lang) ?? LANGS[0];
  const ink = onDark ? '#FFFFFF' : colors.ink;

  const show = () => {
    const node = btn.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
    node?.measureInWindow?.((x, y, w, h) => {
      const left = Math.max(8, Math.min(x + w - MENU_W, win.width - MENU_W - 8));
      const below = y + h + 6;
      const top = below + MENU_H > win.height - 8 ? Math.max(8, y - MENU_H - 6) : below;
      setOpen({ x: left, y: top });
    });
  };

  return (
    <>
      <View ref={btn} collapsable={false}>
        <Pressable
          onPress={show}
          accessibilityRole="button"
          accessibilityLabel={`${tr('Dil')}: ${cur.name}`}
          aria-haspopup="menu"
          aria-expanded={!!open}
          hitSlop={6}
          style={({ hovered }: any) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: compact ? 4 : 6,
            borderWidth: 2,
            borderColor: ink,
            paddingHorizontal: compact ? 6 : 8,
            paddingVertical: compact ? 3 : 5,
            backgroundColor: hovered ? (onDark ? 'rgba(255,255,255,0.12)' : colors.orangeSoft) : 'transparent',
          })}
        >
          <Icon name="globe" size={compact ? 14 : 16} color={ink} strokeWidth={2.25} />
          <Text raw style={{ fontFamily: fonts.pixel, fontSize: compact ? 15 : 17, color: ink }}>
            {cur.label}
          </Text>
          <Icon name="chevron-down" size={compact ? 13 : 15} color={ink} strokeWidth={2.5} />
        </Pressable>
      </View>
      <Modal visible={!!open} transparent animationType="none" onRequestClose={() => setOpen(null)}>
        <Pressable style={{ flex: 1 }} onPress={() => setOpen(null)} accessibilityLabel="Kapat">
          {open ? (
            <View
              accessibilityRole="menu"
              style={{
                position: 'absolute',
                left: open.x,
                top: open.y,
                width: MENU_W,
                backgroundColor: colors.card,
                borderWidth: 3,
                borderColor: colors.ink,
                shadowColor: colors.ink,
                shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 0,
                elevation: 6,
              }}
            >
              {LANGS.map((l, i) => {
                const on = l.key === prefs.lang;
                return (
                  <Pressable
                    key={l.key}
                    onPress={() => {
                      setOpen(null);
                      if (!on) void setPrefs({ lang: l.key });
                    }}
                    accessibilityRole="menuitem"
                    aria-checked={on}
                    accessibilityState={{ checked: on }}
                    style={({ hovered }: any) => ({
                      height: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingHorizontal: 12,
                      borderTopWidth: i ? 2 : 0,
                      borderColor: colors.divider,
                      backgroundColor: on ? LIME : hovered ? colors.orangeSoft : 'transparent',
                    })}
                  >
                    <Text raw style={{ fontFamily: fonts.pixel, fontSize: 16, color: on ? '#14182B' : colors.ink, width: 26 }}>
                      {l.label}
                    </Text>
                    <Text raw style={{ flex: 1, fontSize: 14, color: on ? '#14182B' : colors.ink, fontWeight: on ? '700' : '400' }}>
                      {l.name}
                    </Text>
                    {on ? <Icon name="check" size={16} color="#14182B" strokeWidth={2.75} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
