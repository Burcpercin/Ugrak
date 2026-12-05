import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Jersey10_400Regular } from '@expo-google-fonts/jersey-10';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useScreenTracking } from '@/lib/usage';
import { LocationProvider } from '@/lib/location';
import { PrefsProvider, applyPrefs, loadPrefs, usePrefs, type Prefs } from '@/lib/themePref';
import { Loading } from '@/components/ui';
import { colors } from '@/theme';
import { ModerationNotices } from '@/components/Moderation';

// Telefonda açılış ekranı (mavi zemin + pixel karakter) fontlar yüklenene kadar kalsın.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, fontError] = useFonts({ Jersey10_400Regular });
  // Font yüklemesi takılırsa (ör. emülatör geliştirme sunucusuna ulaşamıyorsa)
  // açılış ekranında sonsuza kadar kalmayalım: 5 saniye sonra sistem fontuyla devam.
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, []);
  // Kişisel tercihler (tema, büyük yazı) ilk çizimden önce uygulanır
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  useEffect(() => {
    loadPrefs().then((p) => {
      applyPrefs(p);
      setPrefs(p);
    });
  }, []);
  // Tema değişince gezinme ağacı yeniden kurulur; telefonda aynı sayfaya geri dönülür
  const [ver, setVer] = useState(0);
  const pathname = usePathname();
  const router = useRouter();
  const returnTo = useRef<string | null>(null);
  const onThemeChange = useCallback(() => {
    returnTo.current = pathname;
    setVer((v) => v + 1);
  }, [pathname]);
  useEffect(() => {
    if (ver === 0 || Platform.OS === 'web' || !returnTo.current) return;
    const path = returnTo.current;
    returnTo.current = null;
    const t = setTimeout(() => router.replace(path as any), 0);
    return () => clearTimeout(t);
  }, [ver, router]);
  const ready = (loaded || !!fontError || timedOut) && !!prefs;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready || !prefs) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <Loading />
      </View>
    );
  }

  return (
    <PrefsProvider initial={prefs} onChange={onThemeChange}>
    <AuthProvider>
      <LocationProvider>
      <ScreenTracker />
      <ModerationNotices />
      <ThemedStatusBar />
      <Stack
        key={ver}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: Platform.OS === 'web' ? 'none' : 'default',
        }}
      />
      </LocationProvider>
    </AuthProvider>
    </PrefsProvider>
  );
}

/** Kullanım istatistiği: sadece oturum açıkken, ekran adı + gün (kimlik tutulmaz). */
function ScreenTracker() {
  const { session } = useAuth();
  useScreenTracking(!!session);
  return null;
}

function ThemedStatusBar() {
  const { dark } = usePrefs();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}
