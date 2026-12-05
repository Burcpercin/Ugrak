import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import { buildMapHtml, parseMapMessage, type MapInbound, type MapOutbound } from './mapHtml';

// OpenStreetMap kuralı: uygulama kendini tanıtmalı (User-Agent'a eklenir).
const APP_UA = 'Ugrak/1.0 (+https://github.com/Burcpercin/Ugrak)';
const BASE_URL = 'https://ugrak.app/harita';

/** Telefon: harita sayfası WebView içinde. */
export function MapFrame({
  interactive,
  data,
  onMessage,
  testID,
}: {
  interactive: boolean;
  data: MapInbound;
  onMessage: (m: MapOutbound) => void;
  testID?: string;
}) {
  // Kütüphanenin tip tanımı ref'i doğrudan kabul etmiyor; sadece injectJavaScript kullanılıyor.
  const ref = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => buildMapHtml(interactive, 'native'), [interactive]);

  useEffect(() => {
    if (!ready) return;
    // JSON veri olarak gider; sayfa içinde ayrıca doğrulanır.
    ref.current?.injectJavaScript(`window.UGRAK_MAP && window.UGRAK_MAP.receive(${JSON.stringify(JSON.stringify(data))}); true;`);
  }, [ready, data]);

  return (
    <WebView
      ref={ref as any}
      testID={testID}
      source={{ html, baseUrl: BASE_URL }}
      originWhitelist={['https://*', 'about:*']}
      applicationNameForUserAgent={APP_UA}
      javaScriptEnabled
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      scrollEnabled={false}
      style={{ backgroundColor: '#E4E6EF' }}
      onMessage={(e: WebViewMessageEvent): void => {
        const m = parseMapMessage(e.nativeEvent.data);
        if (!m) return;
        if (m.type === 'ready') setReady(true);
        onMessage(m);
      }}
      // Harita içinde başka sayfaya gidilmez; atıf linkleri tarayıcıda açılır.
      onShouldStartLoadWithRequest={(req: WebViewNavigation): boolean => {
        if (req.url.startsWith(BASE_URL) || req.url.startsWith('about:')) return true;
        if (req.url.startsWith('https://')) Linking.openURL(req.url);
        return false;
      }}
    />
  );
}
