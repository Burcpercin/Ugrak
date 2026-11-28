// Keşfet haritası: web'de iframe, telefonda WebView içinde çalışan TEK sayfa.
// Leaflet (açık kaynak harita kütüphanesi) + OpenStreetMap haritası.
// API anahtarı yok, ücret yok.
//
// Kurallar:
// - Leaflet CDN'den sabit sürümle ve bütünlük kontrolüyle (SRI) yüklenir;
//   dosya değiştirilmişse tarayıcı çalıştırmaz.
// - OpenStreetMap atfı haritada her zaman görünür (kullanım şartı).
// - Mekan adları sayfaya HTML olarak değil, metin olarak yazılır (XSS yok).
// - Konum sunucuya gitmez; harita sadece cihazda çizilir.
//
// Sayfa ile uygulama mesajla konuşur:
//   uygulama → harita: { type: 'data', points, origin, selectedId, fit }
//   harita → uygulama: { type: 'ready' } | { type: 'select', id } | { type: 'error' }

export const LEAFLET_VERSION = '1.9.4';
const LEAFLET_JS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
const LEAFLET_CSS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export type MapPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Genel puan (yoksa null) */
  score: number | null;
  campaign: boolean;
};

export type MapOrigin = { lat: number; lng: number; label: string; source: 'gps' | 'campus' | 'default'; accuracy?: number | null };

export type MapInbound = {
  type: 'data';
  points: MapPoint[];
  origin: MapOrigin | null;
  selectedId: string | null;
  fit: boolean;
  /** Ortalarken sadece bu mekanlar (ve konum) sığdırılır; null = hepsi */
  focusIds?: string[] | null;
};
export type MapOutbound = { type: 'ready' } | { type: 'select'; id: string | null } | { type: 'error' };

/** Haritadan gelen mesajı doğrular; beklenmeyen her şeyi atar. */
export function parseMapMessage(raw: unknown): MapOutbound | null {
  let m: any = raw;
  if (typeof raw === 'string') {
    try {
      m = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!m || typeof m !== 'object') return null;
  if (m.type === 'ready' || m.type === 'error') return { type: m.type };
  if (m.type === 'select' && (m.id === null || (typeof m.id === 'string' && m.id.length <= 64))) return { type: 'select', id: m.id };
  return null;
}

/**
 * @param interactive false: küçük harita (kaydırma/yakınlaştırma kapalı, dokununca büyür)
 * @param bridge 'web' (iframe, window.parent) | 'native' (ReactNativeWebView)
 */
export function buildMapHtml(interactive: boolean, bridge: 'web' | 'native') {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="${LEAFLET_CSS}" integrity="${LEAFLET_CSS_SRI}" crossorigin="">
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E7E1D6; }
  .leaflet-container { font-family: Arial, Helvetica, sans-serif; }
  .leaflet-control-attribution { font-size: 10px; }
  .pin { display: flex; align-items: center; justify-content: center; box-sizing: border-box;
         width: 34px; height: 26px; border: 3px solid #1B1B1B; background: #FFFBF2;
         font: bold 13px/1 'Courier New', Courier, monospace; color: #1B1B1B;
         box-shadow: 3px 3px 0 #1B1B1B; }
  .pin.good { background: #D9F2DF; }
  .pin.camp { background: #F28C28; }
  .pin.sel  { background: #2F6FDE; color: #FFFBF2; transform: scale(1.25); }
  .pin.me   { width: 22px; height: 22px; border-radius: 50%; background: #2F6FDE; box-shadow: 0 0 0 5px rgba(47,111,222,.25); }
  .pin.campus { width: 26px; height: 26px; background: #1B1B1B; color: #FFFBF2; font-size: 14px; }
  #err { display: none; position: absolute; inset: 0; align-items: center; justify-content: center;
         font: 14px Arial, sans-serif; color: #6A6257; text-align: center; padding: 12px; }
</style>
</head>
<body>
<div id="map"></div>
<div id="err">Harita yüklenemedi. Liste aşağıda.</div>
<script>
(function () {
  var BRIDGE = ${JSON.stringify(bridge)};
  var INTERACTIVE = ${interactive ? 'true' : 'false'};
  function send(msg) {
    var s = JSON.stringify(msg);
    if (BRIDGE === 'native') { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(s); }
    else { window.parent.postMessage(s, '*'); }
  }
  function fail() { document.getElementById('err').style.display = 'flex'; send({ type: 'error' }); }

  var s = document.createElement('script');
  s.src = ${JSON.stringify(LEAFLET_JS)};
  s.integrity = ${JSON.stringify(LEAFLET_JS_SRI)};
  s.crossOrigin = '';
  s.onerror = fail;
  s.onload = start;
  document.head.appendChild(s);

  function start() {
    var L = window.L;
    if (!L) return fail();
    var map = L.map('map', {
      zoomControl: INTERACTIVE, dragging: INTERACTIVE, touchZoom: INTERACTIVE, doubleClickZoom: INTERACTIVE,
      scrollWheelZoom: INTERACTIVE, boxZoom: false, keyboard: INTERACTIVE, tap: INTERACTIVE,
      attributionControl: true
    }).setView([41.015, 28.979], 10);
    map.attributionControl.setPrefix(false);
    L.tileLayer(${JSON.stringify(TILE_URL)}, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }).addTo(map);

    var layer = L.layerGroup().addTo(map);
    map.on('click', function () { if (INTERACTIVE) send({ type: 'select', id: null }); });

    function pinIcon(cls, text, w, h) {
      // Sadece sayı / sabit işaret yazılır; mekan adı HTML'e girmez.
      return L.divIcon({ className: '', html: '<div class="pin ' + cls + '">' + text + '</div>', iconSize: [w, h], iconAnchor: [w / 2, h / 2] });
    }

    function render(d) {
      layer.clearLayers();
      var bounds = [];
      (d.points || []).forEach(function (p) {
        if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
        var score = typeof p.score === 'number' ? p.score.toFixed(1) : '–';
        var cls = p.id === d.selectedId ? 'sel' : p.campaign ? 'camp' : (p.score || 0) >= 4 ? 'good' : '';
        var m = L.marker([p.lat, p.lng], {
          icon: pinIcon(cls, score, 34, 26),
          title: String(p.name || ''),          // DOM özelliği olarak yazılır, HTML olarak değil
          alt: String(p.name || ''),
          keyboard: INTERACTIVE,
          interactive: INTERACTIVE,
          zIndexOffset: p.id === d.selectedId ? 1000 : p.campaign ? 500 : 0
        }).addTo(layer);
        m.on('click', function (e) { L.DomEvent.stopPropagation(e); send({ type: 'select', id: p.id }); });
        if (!d.focusIds || d.focusIds.indexOf(p.id) >= 0) bounds.push([p.lat, p.lng]);
      });
      if (d.origin && typeof d.origin.lat === 'number') {
        var me = d.origin.source === 'gps';
        // GPS hata payı: konumun bu daire içinde bir yerde
        if (me && typeof d.origin.accuracy === 'number' && d.origin.accuracy > 25) {
          L.circle([d.origin.lat, d.origin.lng], { radius: Math.min(d.origin.accuracy, 5000), color: '#2F6FDE', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(layer);
        }
        L.marker([d.origin.lat, d.origin.lng], {
          icon: me ? pinIcon('me', '', 22, 22) : pinIcon('campus', '&#9873;', 26, 26),
          title: String(d.origin.label || ''), interactive: false, zIndexOffset: -100
        }).addTo(layer);
        bounds.push([d.origin.lat, d.origin.lng]);
      }
      if (d.fit) {
        if (bounds.length > 1) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
        else if (bounds.length === 1) map.setView(bounds[0], 15);
      }
      if (d.selectedId) {
        var sel = (d.points || []).filter(function (p) { return p.id === d.selectedId; })[0];
        if (sel && !map.getBounds().pad(-0.15).contains([sel.lat, sel.lng])) map.panTo([sel.lat, sel.lng]);
      }
    }

    function receive(raw) {
      var d = raw;
      if (typeof raw === 'string') { try { d = JSON.parse(raw); } catch (e) { return; } }
      if (!d || d.type !== 'data') return;
      render(d);
    }
    window.UGRAK_MAP = { receive: receive };
    // Web: sadece bizi açan sayfadan gelen mesajlar. Telefonda mesaj dinlenmez;
    // veriyi uygulama doğrudan UGRAK_MAP.receive ile verir.
    if (BRIDGE === 'web') {
      window.addEventListener('message', function (e) {
        if (e.source !== window.parent) return;
        receive(e.data);
      });
    }
    // Küçük kutudan büyüyünce boyut değişir
    window.addEventListener('resize', function () { map.invalidateSize(); });
    send({ type: 'ready' });
  }
})();
</script>
</body>
</html>`;
}
