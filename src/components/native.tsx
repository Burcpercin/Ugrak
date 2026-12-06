// react-native'in Text, TextInput ve Pressable bileşenlerinin dil destekli hâli.
// Uygulamadaki bütün dosyalar bunları buradan alır; metin ekrana yazılırken seçili
// dile çevrilir (src/i18n). Kullanıcının yazdığı metinler için <Text raw> kullanılır.
import React, { forwardRef } from 'react';
import {
  Pressable as RNPressable,
  Text as RNText,
  TextInput as RNTextInput,
  type PressableProps,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { getLang, tr } from '@/i18n';

function translateChildren(children: React.ReactNode): React.ReactNode {
  if (getLang() === 'tr') return children;
  if (typeof children === 'string') return tr(children);
  if (Array.isArray(children)) return children.map((c) => (typeof c === 'string' ? tr(c) : c));
  return children;
}

const trOpt = (s: unknown) => (typeof s === 'string' ? tr(s) : (s as undefined));

export type AppTextProps = TextProps & { /** Kullanıcı içeriği: çevrilmez */ raw?: boolean };

export const Text = forwardRef<React.ComponentRef<typeof RNText>, AppTextProps>(function Text({ children, raw, accessibilityLabel, ...rest }, ref) {
  return (
    <RNText ref={ref} accessibilityLabel={raw ? accessibilityLabel : trOpt(accessibilityLabel)} {...rest}>
      {raw ? children : translateChildren(children)}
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
