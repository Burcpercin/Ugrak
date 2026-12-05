import React, { useEffect, useMemo, useRef, useState } from 'react';
import { activeTheme } from '@/theme';
import { buildMapHtml, parseMapMessage, type MapInbound, type MapOutbound } from './mapHtml';

/** Web: harita sayfası iframe içinde. Tarayıcı OpenStreetMap'e site adresini (Referer) kendisi gönderir. */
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
  const ref = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  // Tema değişince ekran yeniden kurulur (Stack key), harita da yeni renklerle açılır
  const dark = activeTheme === 'koyu';
  const html = useMemo(() => buildMapHtml(interactive, 'web', dark), [interactive, dark]);
  const onMsg = useRef(onMessage);
  onMsg.current = onMessage;

  useEffect(() => {
    function handler(e: MessageEvent) {
      // Sadece kendi iframe'imizden gelen ve beklenen biçimdeki mesajlar
      if (!ref.current || e.source !== ref.current.contentWindow) return;
      const m = parseMapMessage(e.data);
      if (!m) return;
      if (m.type === 'ready') setReady(true);
      onMsg.current(m);
    }
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    if (ready) ref.current?.contentWindow?.postMessage(JSON.stringify(data), '*');
  }, [ready, data]);

  return (
    <iframe
      ref={ref}
      title="Mekan haritası"
      data-testid={testID}
      srcDoc={html}
      style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
}
