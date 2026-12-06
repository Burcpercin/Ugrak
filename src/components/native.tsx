// react-native'in Text, TextInput ve Pressable bileşenlerinin dil destekli hâli.
// Uygulamadaki bütün dosyalar bunları buradan alır; metin ekrana yazılırken seçili
// dile çevrilir (src/i18n). Kullanıcının yazdığı metinler için <Text raw> kullanılır.
import React, { forwardRef } from 'react';
import {
  Platform,
  StyleSheet,
  Pressable as RNPressable,
  Text as RNText,
  TextInput as RNTextInput,
  type PressableProps,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { getLang, tr } from '@/i18n';
import { fonts } from '@/theme';

function translateChildren(children: React.ReactNode): React.ReactNode {
  if (getLang() === 'tr') return children;
  if (typeof children === 'string') return tr(children);
  if (Array.isArray(children)) return children.map((c) => (typeof c === 'string' ? tr(c) : c));
  return children;
}

const trOpt = (s: unknown) => (typeof s === 'string' ? tr(s) : (s as undefined));

export type AppTextProps = TextProps & { /** Kullanıcı içeriği: çevrilmez */ raw?: boolean };

// Pixel yazı tipinde (Jersey 10) bazı işaretler yok; tarayıcı/telefon başka bir yazı tipinden
// alınca bozuk görünür (ör. ₺). Bu karakterler pixel metnin içinde sade bir yazı tipiyle çizilir.
const MISSING_IN_PIXEL = /([₺€])/;
const FALLBACK_FONT = Platform.select({ web: 'Arial, Helvetica, sans-serif', ios: 'System', default: 'sans-serif' });

function fixPixelGlyphs(children: React.ReactNode): React.ReactNode {
  const fix = (c: React.ReactNode, key?: number): React.ReactNode => {
    if (typeof c !== 'string' || !MISSING_IN_PIXEL.test(c)) return c;
    return (
      <React.Fragment key={key}>
        {c.split(MISSING_IN_PIXEL).map((part, i) =>
          MISSING_IN_PIXEL.test(part) ? (
            <RNText key={i} style={{ fontFamily: FALLBACK_FONT, fontWeight: '700' }}>
              {part}
            </RNText>
          ) : (
            part
          ),
        )}
      </React.Fragment>
    );
  };
  return Array.isArray(children) ? children.map((c, i) => fix(c, i)) : fix(children);
}

export const Text = forwardRef<React.ComponentRef<typeof RNText>, AppTextProps>(function Text({ children, raw, accessibilityLabel, ...rest }, ref) {
  let content = raw ? children : translateChildren(children);
  if (StyleSheet.flatten(rest.style)?.fontFamily === fonts.pixel) content = fixPixelGlyphs(content);
  return (
    <RNText ref={ref} accessibilityLabel={raw ? accessibilityLabel : trOpt(accessibilityLabel)} {...rest}>
      {content}
    </RNText>
  );
});

export const TextInput = forwardRef<React.ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput(
  { placeholder, accessibilityLabel, ...rest },
  ref,
) {
  return <RNTextInput ref={ref} placeholder={trOpt(placeholder)} accessibilityLabel={trOpt(accessibilityLabel)} {...rest} />;
});

export const Pressable = forwardRef<React.ComponentRef<typeof RNPressable>, PressableProps>(function Pressable(
  { accessibilityLabel, accessibilityHint, ...rest },
  ref,
) {
  // web: aria-label ve title (fare ile üzerine gelince çıkan ipucu) da çevrilir
  const r = rest as { 'aria-label'?: string; title?: string };
  const extra: Record<string, string> = {};
  if (typeof r['aria-label'] === 'string') extra['aria-label'] = tr(r['aria-label']);
  if (typeof r.title === 'string') extra.title = tr(r.title);
  return <RNPressable ref={ref} accessibilityLabel={trOpt(accessibilityLabel)} accessibilityHint={trOpt(accessibilityHint)} {...rest} {...extra} />;
});
