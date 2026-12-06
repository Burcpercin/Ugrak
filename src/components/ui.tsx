import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isNative } from '@/lib/useLayout';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { Pressable, Text, TextInput } from '@/components/native';
import { border, colors, fonts, scoreColor, shadow } from '@/theme';
import { Icon, type IconName } from './Icon';

// ---------------------------------------------------------------------
// Yazı
// ---------------------------------------------------------------------

type TProps = {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Kullanıcının yazdığı metin: dile göre çevrilmez */
  raw?: boolean;
};

export const H1 = ({ children, style, raw }: TProps) => (
  <Text raw={raw} style={[s.h1, style]}>
    {children}
  </Text>
);
export const H2 = ({ children, style, raw }: TProps) => (
  <Text raw={raw} style={[s.h2, style]}>
    {children}
  </Text>
);
export const H3 = ({ children, style, numberOfLines, raw }: TProps) => (
  <Text raw={raw} style={[s.h3, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
export const P = ({ children, style, numberOfLines, raw }: TProps) => (
  <Text raw={raw} style={[s.p, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
export const Small = ({ children, style, numberOfLines, raw }: TProps) => (
  <Text raw={raw} style={[s.small, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);

// ---------------------------------------------------------------------
// Sayfa iskeleti
// ---------------------------------------------------------------------

export function Screen({
  children,
  wide = false,
  maxWidth,
  scroll = true,
  bg = colors.bg,
  contentStyle,
  safeTop = true,
  safeBottom = true,
}: {
  children: React.ReactNode;
  wide?: boolean;
  /** İçerik genişliği (px). Verilmezse wide ? 1180 : 480. */
  maxWidth?: number;
  scroll?: boolean;
  bg?: string;
  contentStyle?: StyleProp<ViewStyle>;
  /** Mobilde üstteki durum çubuğu / çentik kadar boşluk bırak (üstte başlık yoksa). */
  safeTop?: boolean;
  /** Mobilde alttaki ana ekran çizgisi kadar boşluk bırak (alt sekme çubuğu yoksa). */
  safeBottom?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // Güvenli alan boşlukları sadece telefonda; web'de tarayıcı bunu kendisi çözer.
  const padTop = isNative && safeTop ? insets.top : 0;
  const padBottom = isNative && safeBottom ? insets.bottom : 0;

  const inner = (
    <View style={[s.inner, { maxWidth: maxWidth ?? (wide ? 1180 : 480) }, contentStyle]}>{children}</View>
  );
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[s.scrollContent, { paddingTop: padTop, paddingBottom: 40 + padBottom }]}
      keyboardShouldPersistTaps="handled"
    >
      {inner}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingTop: padTop, paddingBottom: padBottom }}>{inner}</View>
  );
  return (
    <View style={[s.screen, { backgroundColor: bg }]}>
      {isNative ? (
        // iOS'ta klavye açılınca form alanları klavyenin altında kalmasın
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </View>
  );
}

// ---------------------------------------------------------------------
// Pixel kutu: kalın çerçeve + sert gölge (her platformda aynı görünür)
// ---------------------------------------------------------------------

export function Box({
  children,
  style,
  bg = colors.card,
  shadowOffset = shadow,
  onPress,
  padded = true,
  fill = false,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  bg?: string;
  shadowOffset?: number;
  onPress?: () => void;
  padded?: boolean;
  /** Bulunduğu alanın tüm yüksekliğini kapla (ızgarada yan yana kartlar aynı boyda olsun). */
  fill?: boolean;
  accessibilityLabel?: string;
}) {
  const content = (pressed: boolean) => (
    <View style={[{ marginRight: shadowOffset, marginBottom: shadowOffset }, fill && { flex: 1 }, style]}>
      <View
        style={[
          s.shadow,
          { top: shadowOffset, left: shadowOffset, right: -shadowOffset, bottom: -shadowOffset },
        ]}
      />
      <View
        style={[
          s.box,
          { backgroundColor: bg },
          padded && { padding: 14 },
          fill && { flex: 1 },
          // transform her zaman tanımlı kalır: telefondaki yeni çizim motoru (Fabric)
          // transform kaldırıldığında boş değerle çöküyor; sadece değeri değiştiriyoruz.
          { transform: [{ translateX: pressed ? 2 : 0 }, { translateY: pressed ? 2 : 0 }] },
        ]}
      >
        {children}
      </View>
    </View>
  );
  if (!onPress) return content(false);
  // Not: Burada accessibilityRole="button" KULLANILMIYOR. Web'de bu rol gerçek bir
  // <button> etiketi üretir; kartın içinde favori kalbi gibi başka butonlar olduğunda
  // "<button> cannot contain a nested <button>" hatası çıkar. Rolsüz Pressable web'de
  // tıklanabilir ve klavyeyle odaklanabilir bir <div> olarak çizilir.
  return (
    <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel} style={fill ? { flex: 1 } : undefined}>
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Buton
// ---------------------------------------------------------------------

// Renkler çizim anında okunur (tema değişebilir)
const BTN = {
  primary: () => ({ bg: colors.blue, fg: '#fff' }),
  accent: () => ({ bg: colors.orange, fg: colors.ink }),
  success: () => ({ bg: colors.green, fg: '#fff' }),
  secondary: () => ({ bg: colors.card, fg: colors.ink }),
  danger: () => ({ bg: colors.red, fg: '#fff' }),
  /** Geri alınabilir ama dikkat isteyen işlem (kapat, kaldır): açık kırmızı zemin */
  dangerSoft: () => ({ bg: colors.redSoft, fg: colors.ink }),
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  small,
  style,
  icon,
  iconRight,
  accessibilityHint,
}: {
  title: string;
  onPress?: () => void;
  variant?: keyof typeof BTN;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Yazının solundaki ikon */
  icon?: IconName;
  /** Yazının sağındaki ikon (ör. "Kodu al →") */
  iconRight?: IconName;
  /** Ekran okuyucu için ek açıklama (ör. "Google Maps'te açılır") */
  accessibilityHint?: string;
}) {
  const c = BTN[variant]();
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off }}
      style={[{ marginRight: 3, marginBottom: 3, opacity: off ? 0.55 : 1 }, style]}
    >
      {({ pressed }) => (
        <View>
          <View style={[s.shadow, { top: 3, left: 3, right: -3, bottom: -3 }]} />
          <View
            style={[
              s.btn,
              small && s.btnSmall,
              { backgroundColor: c.bg },
              { transform: [{ translateX: pressed && !off ? 3 : 0 }, { translateY: pressed && !off ? 3 : 0 }] },
            ]}
          >
            {loading ? (
              <ActivityIndicator color={c.fg} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {icon ? <Icon name={icon} size={small ? 15 : 18} color={c.fg} strokeWidth={2.25} /> : null}
                <Text style={[s.btnText, small && { fontSize: 17 }, { color: c.fg }]}>{title}</Text>
                {iconRight ? <Icon name={iconRight} size={small ? 15 : 18} color={c.fg} strokeWidth={2.25} /> : null}
              </View>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Form alanı
// ---------------------------------------------------------------------

export function Field({
  label,
  error,
  hint,
  style,
  ...rest
}: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  // Şifre kutularında sağda göz düğmesi: basınca şifre görünür, tekrar basınca gizlenir
  const secret = !!rest.secureTextEntry;
  const [show, setShow] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <View>
        <TextInput
          placeholderTextColor="#9C9488"
          autoCorrect={false}
          {...rest}
          secureTextEntry={secret && !show}
          style={[s.input, error ? { borderColor: colors.red } : null, secret ? { paddingRight: 48 } : null, style]}
        />
        {secret ? (
          <Pressable
            onPress={() => setShow((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
            accessibilityState={{ checked: show }}
            hitSlop={6}
            style={{ position: 'absolute', right: 6, top: 0, bottom: 0, width: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={show ? 'eye-off' : 'eye'} size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Small style={{ color: colors.red, marginTop: 4 }}>{error}</Small> : null}
      {!error && hint ? <Small style={{ marginTop: 4 }}>{hint}</Small> : null}
    </View>
  );
}

// ---------------------------------------------------------------------
// Küçük parçalar
// ---------------------------------------------------------------------

export function Chip({
  label,
  active,
  onPress,
  icon,
  tone,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** 'neg': olumsuz etiket; seçilince kırmızı */
  tone?: 'neg';
}) {
  const activeBg = tone === 'neg' ? colors.red : colors.ink;
  const activeFg = tone === 'neg' ? '#FFFFFF' : colors.bg;
  return (
    <Pressable
      onPress={onPress}
      style={[s.chip, active && { backgroundColor: activeBg }]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      aria-pressed={!!active}
    >
      {icon ? <Icon name={icon} size={15} color={active ? activeFg : colors.ink} /> : null}
      <Text style={[s.chipText, active && { color: activeFg }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({
  text,
  bg = colors.orange,
  fg = colors.ink,
  icon,
}: {
  text: string;
  bg?: string;
  fg?: string;
  icon?: IconName;
}) {
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={12} color={fg} strokeWidth={2.5} /> : null}
      <Text style={[s.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function Banner({
  kind = 'info',
  title,
  text,
  children,
}: {
  kind?: 'info' | 'warn' | 'error' | 'ok' | 'demo';
  title?: string;
  text?: string;
  children?: React.ReactNode;
}) {
  const bg = {
    info: colors.blueSoft,
    warn: colors.amberSoft,
    error: colors.redSoft,
    ok: colors.greenSoft,
    demo: colors.yellowSoft,
  }[kind];
  return (
    <View style={[s.banner, { backgroundColor: bg }]}>
      {title ? <Text style={s.bannerTitle}>{title}</Text> : null}
      {text ? <P style={{ fontSize: 14 }}>{text}</P> : null}
      {children}
    </View>
  );
}

/** 5 kareli kriter çubuğu */
export function ScoreBar({ label, value, compact }: { label: string; value: number | null; compact?: boolean }) {
  const filled = value == null ? 0 : Math.round(value);
  const col = scoreColor(value);
  return (
    <View style={[s.scoreRow, compact && { marginBottom: 3 }]}>
      <Text style={[s.scoreLabel, compact && { width: 70, fontSize: 14 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 3, flex: 1 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <View
            key={i}
            style={[
              s.scoreCell,
              compact && { height: 8 },
              { backgroundColor: i <= filled ? col : colors.paper },
            ]}
          />
        ))}
      </View>
      <Text style={[s.scoreVal, compact && { fontSize: 12, width: 30 }]}>{value == null ? '–' : value.toFixed(1)}</Text>
    </View>
  );
}

/** Büyük puan karesi */
export function ScoreTile({ value, size = 54 }: { value: number | null; size?: number }) {
  return (
    <View
      style={[
        s.scoreTile,
        { width: size, height: size, backgroundColor: scoreColor(value) },
      ]}
    >
      <Text style={[s.scoreTileText, { fontSize: size * 0.38 }]}>{value == null ? '–' : value.toFixed(1)}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: 2, backgroundColor: colors.ink, opacity: 0.12, marginVertical: 12 }} />;
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: 'center' }}>
      <ActivityIndicator color={colors.link} size="large" />
    </View>
  );
}

// Ortak stiller tema değişince yeniden kurulur (rebuildStyles); bu yüzden StyleSheet.create yerine düz nesne.
const makeStyles = () => ({
  screen: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 40 },
  inner: { width: '100%', alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16 },

  h1: { fontFamily: fonts.pixel, fontSize: 36, color: colors.ink, letterSpacing: 0.5 },
  h2: { fontFamily: fonts.pixel, fontSize: 26, color: colors.ink },
  h3: { fontFamily: fonts.pixel, fontSize: 20, color: colors.ink },
  p: { fontSize: 15, lineHeight: 21, color: colors.ink },
  small: { fontSize: 12.5, lineHeight: 17, color: colors.muted },

  shadow: { position: 'absolute', backgroundColor: colors.ink },
  box: { borderWidth: border, borderColor: colors.line },

  btn: {
    borderWidth: border,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 12, minHeight: 36 },
  btnText: { fontFamily: fonts.pixel, fontSize: 20, letterSpacing: 0.5 },

  label: { fontFamily: fonts.pixel, fontSize: 17, marginBottom: 6, color: colors.ink },
  input: {
    borderWidth: border,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: colors.ink,
  },

  chip: {
    borderWidth: 2,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.card,
    marginRight: 8,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontFamily: fonts.pixel, fontSize: 16, color: colors.ink },

  badge: {
    borderWidth: 2,
    borderColor: colors.line,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badgeText: { fontFamily: fonts.pixel, fontSize: 13, letterSpacing: 0.5 },

  banner: { borderWidth: border, borderColor: colors.line, padding: 12, marginBottom: 14 },
  bannerTitle: { fontFamily: fonts.pixel, fontSize: 18, marginBottom: 4, color: colors.ink },

  scoreRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  scoreLabel: { width: 76, fontFamily: fonts.pixel, fontSize: 16, color: colors.ink },
  scoreCell: { flex: 1, height: 12, borderWidth: 2, borderColor: colors.line },
  scoreVal: { width: 32, textAlign: 'right', fontWeight: '800', fontSize: 13, color: colors.ink },

  scoreTile: { borderWidth: border, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  scoreTileText: { fontWeight: '900', color: colors.ink },
} as const);
let s = makeStyles();
/** Tema değişince çağrılır. */
export function rebuildStyles() {
  s = makeStyles();
}
