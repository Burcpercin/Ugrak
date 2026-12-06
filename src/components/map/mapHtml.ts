// Keşfet haritası: web'de iframe, telefonda WebView içinde çalışan TEK sayfa.
// Leaflet (açık kaynak harita kütüphanesi) + OpenStreetMap haritası.
// API anahtarı yok, ücret yok.
//
// Kurallar:
// - Leaflet CDN'den sabit sürümle ve bütünlük kontrolüyle (SRI) yüklenir;
//   dosya değiştirilmişse tarayıcı çalıştırmaz.
// - OpenStreetMap atfı haritada her zaman görünür (kullanım şartı).
// - Mekan/kampüs adları sayfaya HTML olarak değil, metin olarak yazılır (XSS yok);
//   pinlerdeki ikonlar sabit SVG listesinden seçilir, dışarıdan gelen veri HTML'e girmez.
// - Konum sunucuya gitmez; harita sadece cihazda çizilir.
//
// Sayfa ile uygulama mesajla konuşur:
//   uygulama → harita: { type: 'data', points, origin, selectedId, fit }
//   harita → uygulama: { type: 'ready' } | { type: 'select', id } | { type: 'error' }

import { tr } from '@/i18n';

export const LEAFLET_VERSION = '1.9.4';
const LEAFLET_JS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js`;
const LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
const LEAFLET_CSS = `https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css`;
const LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

// Pin ikonları (Lucide, ISC lisansı): uygulamadaki ikonlarla aynı çizimler.
const PIN_SVG: Record<string, string> = {
  "kafe": "<path d=\"M10 2v2\"/><path d=\"M14 2v2\"/><path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\"/><path d=\"M6 2v2\"/>",
  "restoran": "<path d=\"M11.248 3c.273.1.808.53.747 1.36-.05.83-.938 1.2-.989 2.02-.06.78.333 1.24.727 1.62\"/><path d=\"M16.252 3c.268.1.794.53.745 1.36-.06.83-.923 1.2-.993 2.02-.05.78.338 1.24.725 1.62\"/><path d=\"M19.5 12 22 6\"/><path d=\"M4 12a1 1 0 00-.99 1.133A9 9 0 0012 21a9 9 0 008.99-7.867A1 1 0 0020 12z\"/><path d=\"M6.252 3c.268.1.794.53.745 1.36-.06.83-.923 1.2-.993 2.02-.05.78.338 1.24.735 1.62\"/><path d=\"M7 21h10\"/>",
  "fastfood": "<path d=\"m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777\"/><path d=\"M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25\"/><path d=\"M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9\"/><path d=\"m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2\"/><rect width=\"20\" height=\"4\" x=\"2\" y=\"11\" rx=\"1\"/>",
  "tatli": "<path d=\"M16 13H3\"/><path d=\"M16 17H3\"/><path d=\"m7.2 7.9-3.388 2.5A2 2 0 0 0 3 12.01V20a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-8.654c0-2-2.44-6.026-6.44-8.026a1 1 0 0 0-1.082.057L10.4 5.6\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/>",
  "bar": "<path d=\"M17 11h1a3 3 0 0 1 0 6h-1\"/><path d=\"M9 12v6\"/><path d=\"M13 12v6\"/><path d=\"M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z\"/><path d=\"M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\"/>",
  "kutuphane-kafe": "<path d=\"M12 5v16\"/><path d=\"M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z\"/>",
  "default": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>",
  "campus": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/><path d=\"M22 10v6\"/><path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>"
};

export type MapPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Genel puan (yoksa null) */
  score: number | null;
  campaign: boolean;
  /** Kategori anahtarı (ikon seçmek için; sabit listede yoksa genel ikon) */
  category: string;
  /** Şu an açık mı (null: saat bilgisi yok) */
  open: boolean | null;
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
/**
 * Harita karolarını Uğrak temasına uydurmak için CSS filtresi. Karolar OpenStreetMap'ten
 * aynen gelir (ek servis/izleme yok); sadece tarayıcıda renkleri dönüştürülür.
 *  - Açık tema: soluk, hafif lacivert tonlu harita → pinler ve limon kampanyalar öne çıkar
 *  - Koyu tema: renkleri ters çevrilmiş gece laciverti harita
 * Pinler (marker pane) filtrelenmez, kendi renklerinde kalır.
 */
const TILE_FILTER = {
  light: 'grayscale(1) sepia(0.22) hue-rotate(185deg) saturate(1.5) brightness(1.04) contrast(0.9)',
  dark: 'invert(0.92) grayscale(1) sepia(0.8) hue-rotate(190deg) saturate(3) brightness(0.6) contrast(1.1)',
};

export function buildMapHtml(interactive: boolean, bridge: 'web' | 'native', dark = false) {
  // Sayfadaki sabit yazılar seçili dile çevrilip JS dizgesi olarak gömülür
  const L_ = (s: string) => JSON.stringify(tr(s));
  const bg = dark ? '#151B2E' : '#E6EAF5';
  const themeCss = dark
    ? `.leaflet-control-attribution { background: rgba(21,27,46,.85) !important; color: #A3A9C2; }
  .leaflet-control-attribution a { color: #9DB4FF; }
  .leaflet-bar a, .leaflet-bar a:hover { background: #151B2E; color: #EEF1FA; border-bottom-color: #343E5C; }
  .leaflet-bar { border: 2px solid #EEF1FA !important; box-shadow: 2px 2px 0 #EEF1FA !important; border-radius: 0 !important; }
  .lg-btn, .lg { background: #151B2E; color: #EEF1FA; border-color: #EEF1FA; box-shadow: 2px 2px 0 #EEF1FA; }
  /* Koyu temada pin çerçeveleri koyu haritada kaybolmasın: paletin açık mavisi (koyu temadaki bağlantı rengi) */
  .vp-head { border-color: #9DB4FF; box-shadow: 3px 3px 0 #9DB4FF; }
  .vp-tip { border-top-color: #9DB4FF; }
  .vp-score { border-color: #9DB4FF; }
  .vp.sel .vp-head { border-color: #C6F432; box-shadow: 3px 3px 0 #C6F432; }
  .vp.sel .vp-tip { border-top-color: #C6F432; }
  .cp-box { border-color: #9DB4FF; box-shadow: 3px 3px 0 #9DB4FF; }
  .cp-label { border-color: #9DB4FF; }
  .me-dot { box-shadow: 0 0 0 2px #9DB4FF; }
  .lg-sw { border-color: #9DB4FF; }`
    : `.leaflet-bar { border: 2px solid #14182B !important; box-shadow: 2px 2px 0 #14182B !important; border-radius: 0 !important; }
  .leaflet-bar a { color: #14182B; }
  /* Açık temada pin çerçeveleri paletin koyu mavisi (koyu temadaki açık maviyle eş); seçili pin siyah + limon gölge */
  .vp-head { border-color: #1E3A8A; box-shadow: 3px 3px 0 #1E3A8A; }
  .vp-tip { border-top-color: #1E3A8A; }
  .vp-score { border-color: #1E3A8A; }
  .vp.sel .vp-head { border-color: #14182B; box-shadow: 3px 3px 0 #C6F432; }
  .vp.sel .vp-tip { border-top-color: #14182B; }`;
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="${LEAFLET_CSS}" integrity="${LEAFLET_CSS_SRI}" crossorigin="">
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${bg}; }
  .leaflet-container { background: ${bg}; }
  .leaflet-tile-pane { filter: ${dark ? TILE_FILTER.dark : TILE_FILTER.light}; }
  .leaflet-bar a { border-radius: 0 !important; }
  .leaflet-container { font-family: Arial, Helvetica, sans-serif; }
  .leaflet-control-attribution { font-size: 10px; }
  /* Mekan pini: kategori ikonu + köşede puan, alttaki uç tam yeri gösterir */
  .vp { position: relative; width: 44px; height: 50px; }
  .vp-head { position: absolute; left: 0; top: 7px; width: 34px; height: 34px; box-sizing: border-box;
             border: 3px solid #14182B; background: #FAFBFF; box-shadow: 3px 3px 0 #14182B;
             display: flex; align-items: center; justify-content: center; }
  .vp-head svg, .cp-box svg, .lg svg { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .vp-head svg { width: 18px; height: 18px; stroke: #14182B; stroke-width: 2.25; }
  .vp-tip { position: absolute; left: 11px; top: 40px; width: 0; height: 0;
            border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 9px solid #14182B; }
  .vp-score { position: absolute; left: 20px; top: 0; min-width: 24px; height: 17px; padding: 0 3px; box-sizing: border-box;
              border: 2px solid #14182B; font: bold 11px/13px 'Courier New', Courier, monospace; text-align: center; color: #14182B; }
  .sc-g { background: #2E9E4F; color: #fff; } .sc-y { background: #F0B429; } .sc-r { background: #D9443A; color: #fff; } .sc-n { background: #E4E6EF; }
  .vp.camp .vp-head { background: #C6F432; }
  .vp.closed { opacity: .55; filter: grayscale(.8); }
  .vp.sel .vp-head { border-color: #1E3A8A; box-shadow: 3px 3px 0 #1E3A8A; transform: scale(1.18); }
  .vp.sel .vp-tip { border-top-color: #1E3A8A; }
  /* Kampüs: lacivert, kep ikonlu, adı yanında */
  .cp { position: relative; width: 36px; height: 36px; }
  .cp-box { width: 36px; height: 36px; box-sizing: border-box; background: #14182B; border: 3px solid #14182B;
            box-shadow: 3px 3px 0 #C6F432; display: flex; align-items: center; justify-content: center; }
  .cp-box svg { width: 22px; height: 22px; stroke: #C6F432; stroke-width: 2; }
  .cp-label { position: absolute; left: 40px; top: 8px; background: #14182B; color: #fff; border: 2px solid #14182B;
              font: bold 11px/14px Arial, sans-serif; padding: 1px 6px; white-space: nowrap; max-width: 170px;
              overflow: hidden; text-overflow: ellipsis; }
  /* Sen: beyaz kenarlı mavi nokta, nefes alan halka, "Sen" etiketi */
  .me { position: relative; width: 18px; height: 18px; }
  .me-pulse { position: absolute; left: -9px; top: -9px; width: 36px; height: 36px; border-radius: 50%;
              background: rgba(47,111,222,.35); animation: pulse 2s ease-out infinite; }
  .me-dot { position: absolute; left: 0; top: 0; width: 18px; height: 18px; box-sizing: border-box; border-radius: 50%;
            background: #2F80ED; border: 3px solid #fff; box-shadow: 0 0 0 2px #14182B; }
  .me-label { position: absolute; left: 50%; top: -24px; transform: translateX(-50%); background: #2F80ED; color: #fff;
              border: 2px solid #14182B; font: bold 11px/14px Arial, sans-serif; padding: 1px 6px; white-space: nowrap; }
  @keyframes pulse { from { transform: scale(.45); opacity: .9; } to { transform: scale(1.5); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .me-pulse { animation: none; opacity: .4; } }
  /* Açıklama kutusu */
  .lg-btn { background: #FAFBFF; border: 2px solid #14182B; box-shadow: 2px 2px 0 #14182B; font: bold 12px Arial, sans-serif;
            padding: 4px 8px; cursor: pointer; color: #14182B; }
  .lg { background: #FAFBFF; border: 2px solid #14182B; box-shadow: 2px 2px 0 #14182B; padding: 8px 10px; margin-top: 6px;
        font: 12px/1.3 Arial, sans-serif; color: #14182B; }
  .lg-row { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
  .lg-sw { width: 16px; height: 16px; box-sizing: border-box; border: 2px solid #14182B; flex: none; }
  #err { display: none; position: absolute; inset: 0; align-items: center; justify-content: center;
         font: 14px Arial, sans-serif; color: #5B6178; text-align: center; padding: 12px; }
  ${themeCss}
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

    var SVG = ${JSON.stringify(PIN_SVG)};
    function svg(key) {
      // Sadece sabit listeden: dışarıdan gelen anahtar HTML'e yazılmaz
      var inner = Object.prototype.hasOwnProperty.call(SVG, key) ? SVG[key] : SVG['default'];
      return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
    }
    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = String(text); // metin olarak, HTML değil
      return e;
    }
    function scoreClass(v) {
      if (typeof v !== 'number') return 'sc-n';
      return v >= 4 ? 'sc-g' : v >= 3 ? 'sc-y' : 'sc-r';
    }
    function venueIcon(p, selected) {
      var root = el('div', 'vp' + (p.campaign ? ' camp' : '') + (p.open === false ? ' closed' : '') + (selected ? ' sel' : ''));
      var head = el('div', 'vp-head');
      head.innerHTML = svg(String(p.category || ''));
      root.appendChild(head);
      root.appendChild(el('div', 'vp-tip'));
      root.appendChild(el('div', 'vp-score ' + scoreClass(p.score), typeof p.score === 'number' ? p.score.toFixed(1) : '–'));
      return L.divIcon({ className: '', html: root, iconSize: [44, 50], iconAnchor: [17, 49] });
    }
    function campusIcon(label) {
      var root = el('div', 'cp');
      var box = el('div', 'cp-box');
      box.innerHTML = svg('campus');
      root.appendChild(box);
      if (label) root.appendChild(el('div', 'cp-label', label));
      return L.divIcon({ className: '', html: root, iconSize: [36, 36], iconAnchor: [18, 18] });
    }
    function meIcon() {
      var root = el('div', 'me');
      root.appendChild(el('div', 'me-pulse'));
      root.appendChild(el('div', 'me-dot'));
      root.appendChild(el('div', 'me-label', ${L_("Sen")}));
      return L.divIcon({ className: '', html: root, iconSize: [18, 18], iconAnchor: [9, 9] });
    }

    // Açıklama kutusu (sadece büyük haritada)
    if (INTERACTIVE) {
      var Legend = L.Control.extend({
        options: { position: 'bottomleft' },
        onAdd: function () {
          var wrap = el('div', '');
          var btn = el('button', 'lg-btn', ${L_("Pinler ne demek?")});
          btn.type = 'button';
          btn.setAttribute('aria-expanded', 'false');
          var box = el('div', 'lg');
          box.style.display = 'none';
          function row(swCls, swStyle, text, inner) {
            var r = el('div', 'lg-row');
            var sw = el('div', 'lg-sw ' + swCls);
            if (swStyle) sw.setAttribute('style', swStyle);
            if (inner) sw.innerHTML = inner;
            r.appendChild(sw); r.appendChild(el('span', '', text));
            box.appendChild(r);
          }
          row('sc-g', '', ${L_("Puan 4+ (köşedeki sayı)")});
          row('sc-y', '', ${L_("Puan 3–4")});
          row('sc-r', '', ${L_("Puan 3 altı")});
          row('', 'background:#C6F432', ${L_("Kampanya var")});
          row('', 'background:#FAFBFF;opacity:.5', ${L_("Şu an kapalı (soluk)")});
          row('', 'background:#14182B', ${L_("Kampüs")});
          row('', 'background:#2F80ED;border-radius:50%;border-color:#fff;box-shadow:0 0 0 2px #14182B', ${L_("Sen")});
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = box.style.display === 'none';
            box.style.display = open ? 'block' : 'none';
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          });
          wrap.appendChild(btn); wrap.appendChild(box);
          L.DomEvent.disableClickPropagation(wrap);
          return wrap;
        }
      });
      new Legend().addTo(map);
    }

    function render(d) {
      layer.clearLayers();
      var bounds = [];
      (d.points || []).forEach(function (p) {
        if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return;
        var selected = p.id === d.selectedId;
        var m = L.marker([p.lat, p.lng], {
          icon: venueIcon(p, selected),
          title: String(p.name || ''),          // DOM özelliği olarak yazılır, HTML olarak değil
          alt: String(p.name || ''),
          keyboard: INTERACTIVE,
          interactive: INTERACTIVE,
          zIndexOffset: selected ? 1000 : p.campaign ? 500 : p.open === false ? -50 : 0
        }).addTo(layer);
        m.on('click', function (e) { L.DomEvent.stopPropagation(e); send({ type: 'select', id: p.id }); });
        if (!d.focusIds || d.focusIds.indexOf(p.id) >= 0) bounds.push([p.lat, p.lng]);
      });
      if (d.origin && typeof d.origin.lat === 'number') {
        var me = d.origin.source === 'gps';
        // GPS hata payı: konumun bu daire içinde bir yerde
        if (me && typeof d.origin.accuracy === 'number' && d.origin.accuracy > 25) {
          L.circle([d.origin.lat, d.origin.lng], { radius: Math.min(d.origin.accuracy, 5000), color: '#2F80ED', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(layer);
        }
        L.marker([d.origin.lat, d.origin.lng], {
          icon: me ? meIcon() : campusIcon(d.origin.label),
          title: me ? ${L_("Sen")} : String(d.origin.label || ''), interactive: false, zIndexOffset: me ? 2000 : 800
        }).addTo(layer);
        bounds.push([d.origin.lat, d.origin.lng]);
      }
      if (d.fit) {
        if (bounds.length > 1) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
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
