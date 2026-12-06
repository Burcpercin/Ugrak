import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Appearance, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyTheme, type ThemeName } from '@/theme';
import { rebuildStyles } from '@/components/ui';
import { deviceLang, setLang, type Lang } from '@/i18n';

// Kişiselleştirme: tema (açık / koyu / sistem), büyük yazı ve dil (Türkçe / İngilizce).
// Tercihler sadece bu cihazda saklanır (hesapla ilgisi yok, sunucuya gitmez).
export type ThemePref = 'acik' | 'koyu' | 'sistem';
export type Prefs = { theme: ThemePref; bigText: boolean; lang: Lang };

const KEY = 'ugrak.prefs.v1';
const DEFAULT: Prefs = { theme: 'acik', bigText: false, lang: 'tr' };

export async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    return {
      theme: p.theme === 'koyu' || p.theme === 'sistem' ? p.theme : 'acik',
      bigText: p.bigText === true,
      // İlk açılışta cihaz dili (Türkçe değilse İngilizce)
      lang: p.lang === 'en' || p.lang === 'tr' ? p.lang : deviceLang(),
    };
  } catch {
    return { ...DEFAULT, lang: deviceLang() };
  }
}

export function effectiveTheme(p: ThemePref): ThemeName {
  if (p === 'sistem') return Appearance.getColorScheme() === 'dark' ? 'koyu' : 'acik';
  return p;
}

/** Renkleri ve ortak stilleri tercihe göre ayarlar. Web'de büyük yazı = sayfa yakınlaştırma. */
export function applyPrefs(p: Prefs) {
  setLang(p.lang);
  applyTheme(effectiveTheme(p.theme));
  rebuildStyles();
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    (document.documentElement.style as any).zoom = p.bigText ? '1.15' : '';
    document.documentElement.style.colorScheme = effectiveTheme(p.theme) === 'koyu' ? 'dark' : 'light';
  }
}

type Ctx = { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => Promise<void>; dark: boolean };
const PrefsContext = createContext<Ctx>({ prefs: DEFAULT, setPrefs: async () => {}, dark: false });
export const usePrefs = () => useContext(PrefsContext);

/**
 * Tercihleri sağlar. Tema değişince `onChange` çağrılır: kök düzen ağacı yeniden
 * çizer (renkler her bileşende çizim anında okunduğu için yeni tema hemen görünür).
 */
export function PrefsProvider({
  initial,
  onChange,
  children,
}: {
  initial: Prefs;
  onChange: () => void;
  children: React.ReactNode;
}) {
  const [prefs, setState] = useState(initial);

  const setPrefs = useCallback(
    async (patch: Partial<Prefs>) => {
      const next = { ...prefs, ...patch };
      setState(next);
      applyPrefs(next);
      onChange();
      try {
        await AsyncStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // kaydedilemese de bu oturumda geçerli
      }
    },
    [prefs, onChange],
  );

  // "Sistem" seçiliyse telefonun/tarayıcının teması değişince uygula
  useEffect(() => {
    if (prefs.theme !== 'sistem') return;
    const sub = Appearance.addChangeListener(() => {
      applyPrefs(prefs);
      onChange();
    });
    return () => sub.remove();
  }, [prefs, onChange]);

  return (
    <PrefsContext.Provider value={{ prefs, setPrefs, dark: effectiveTheme(prefs.theme) === 'koyu' }}>
      {children}
    </PrefsContext.Provider>
  );
}
