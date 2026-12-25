import { MAP_CSS, MAP_JS, RTL_JS, SUPERCLUSTER_JS } from "./map-library";
import { MAP_HOST } from "./map-model";

/*
 * The page inside the Inventory map's web view: MapLibre drawing OpenFreeMap (OpenStreetMap's data,
 * no key, business use allowed), because its place names come in English and Arabic; the free
 * OpenStreetMap pictures have only the local language. The page's code ships in the app; its
 * policy lets it load the map and nothing else, and it never gets a sign-in.
 */

export interface MapLook {
  dark: boolean;
  tint: string; onTint: string; surface: string; label: string; ground: string;
  /** Points kept clear: at the top (the pills), at the bottom (the tab bar), and there with a card open. */
  top: number; bottom: number; bottomWithCard: number;
  /** The phone's text size. Pins follow it; the credits do not, so they stay on one line and never cover a pin. */
  textScale: number;
}

const PAGE_JS = `
(function () {
  var L = window.LOOK, STILL = window.STILL;
  var send = function (message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); };
  var NAMES = {
    en: ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]],
    ar: ["coalesce", ["get", "name:ar"], ["get", "name"]]
  };
  var language = "en", labels = [], pins = {}, index = null, selected = null, drawn = [], timer, again, styled = false, missing = false, told = null, map;
  var area = { type: "FeatureCollection", features: [] };
  // The approximate area is part of every style, so it survives the switch from the empty one.
  function withArea(style) {
    style.sources.area = { type: "geojson", data: area };
    style.layers.push(
      { id: "area-fill", type: "fill", source: "area", paint: { "fill-color": L.tint, "fill-opacity": 0.12 } },
      { id: "area-line", type: "line", source: "area", paint: { "line-color": L.tint, "line-width": 2 } });
    return style;
  }
  // OpenFreeMap's dark style is nearly black on black: brighter names, roads and water, for a phone outdoors.
  function readable(layer) {
    var paint = layer.paint = layer.paint || {}, from = layer["source-layer"];
    if (layer.type === "background") paint["background-color"] = "#12181A";
    else if (layer.type === "symbol") { paint["text-color"] = from === "place" ? "#F2F5F5" : "#B9C4C6"; paint["text-halo-color"] = "#12181A"; paint["text-halo-width"] = 1.4; }
    else if (layer.type === "fill" && from === "water") paint["fill-color"] = "#17394A";
    else if (layer.type === "line" && from === "waterway") paint["line-color"] = "#17394A";
    else if (layer.type === "fill" && (from === "park" || from === "landcover" || from === "landuse")) paint["fill-color"] = from === "landuse" ? "#192123" : "#17291F";
    else if (layer.type === "fill" && from === "building") paint["fill-color"] = "#20292B";
    else if (layer.type === "line" && from === "transportation") paint["line-color"] = /motorway|major|primary|trunk/.test(layer.id) && !/casing/.test(layer.id) ? "#56666A" : "#344044";
    else if (layer.type === "line" && from === "boundary") paint["line-color"] = "#6B7A7E";
  }
  // Say so when a part of the map does not load (no internet, or the map's server), and keep trying.
  function tell(failed) { if (failed !== told) { told = failed; send({ type: "tiles", failed: failed }); } }
  function retry(what) { missing = true; tell(true); clearTimeout(again); again = setTimeout(function () { missing = false; what(); }, 8000); }

  try {
    maplibregl.setRTLTextPlugin(URL.createObjectURL(new Blob([window.RTL], { type: "text/javascript" })), true);
    map = new maplibregl.Map({
      container: "map", center: [54.4, 24.4], zoom: 6, minZoom: 4, maxZoom: 18, attributionControl: false,
      dragRotate: false, touchPitch: false, pitchWithRotate: false, fadeDuration: STILL ? 0 : 200,
      style: withArea({ version: 8, sources: {}, layers: [{ id: "ground", type: "background", paint: { "background-color": L.ground } }] })
    });
  } catch (error) { send({ type: "broken" }); return; }
  map.touchZoomRotate.disableRotation();
  // For a screen reader the picture is one named stop, not a nameless region over the pins.
  map.getCanvas().setAttribute("role", "img"); map.getCanvas().setAttribute("aria-label", "Map picture"); map.getCanvas().tabIndex = -1;
  map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-left");
  map.on("error", function (event) {
    var source = event.sourceId;
    if (!source || source === "area") return;
    retry(event.tile ? function () { if (map.getSource(source)) map.refreshTiles(source); } : loadStyle);
  });
  map.on("idle", function () { if (styled && !missing) tell(false); });

  function loadStyle() {
    fetch(window.STYLE_URL).then(function (answer) { if (!answer.ok) throw new Error("style"); return answer.json(); }).then(function (style) {
      labels = [];
      style.layers.forEach(function (layer) {
        if (L.dark) readable(layer);
        var text = layer.layout && layer.layout["text-field"];
        if (text && JSON.stringify(text).indexOf('"name') > -1) { labels.push(layer.id); layer.layout["text-field"] = NAMES[language]; }
      });
      styled = true;
      map.setStyle(withArea(style), { diff: false });
    }).catch(function () { retry(loadStyle); });
  }
  loadStyle();

  function circle(pin) {
    var ring = [], radius = pin.radius || 800, i, turn;
    for (i = 0; i <= 64; i++) {
      turn = i / 64 * 2 * Math.PI;
      ring.push([pin.lng + radius * Math.cos(turn) / (111320 * Math.cos(pin.lat * Math.PI / 180)), pin.lat + radius * Math.sin(turn) / 110574]);
    }
    return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
  }
  function mark(lng, lat, text, name, kind, onTap) {
    var holder = document.createElement("div"), face = document.createElement("div");
    holder.className = "holder"; holder.setAttribute("role", "button"); holder.setAttribute("aria-label", name); holder.tabIndex = 0;
    face.className = "pin " + kind; face.textContent = text; holder.appendChild(face);
    if (kind.indexOf(" on") > -1) holder.style.zIndex = 2;
    var tap = function (event) { event.stopPropagation(); onTap(); };
    holder.addEventListener("click", tap);
    holder.addEventListener("keydown", function (event) { if (event.key === "Enter" || event.key === " ") tap(event); });
    drawn.push(new maplibregl.Marker({ element: holder }).setLngLat([lng, lat]).addTo(map));
  }
  function draw() {
    drawn.forEach(function (marker) { marker.remove(); }); drawn = [];
    var chosen = selected && pins[selected];
    document.body.className = chosen ? "chosen" : "";
    area = { type: "FeatureCollection", features: chosen && chosen.approximate ? [circle(chosen)] : [] };
    if (map.getSource("area")) map.getSource("area").setData(area);
    if (!index) return;
    var b = map.getBounds(), padLng = (b.getEast() - b.getWest()) * 0.2, padLat = (b.getNorth() - b.getSouth()) * 0.2;
    index.getClusters([b.getWest() - padLng, b.getSouth() - padLat, b.getEast() + padLng, b.getNorth() + padLat], Math.round(map.getZoom())).forEach(function (feature) {
      var at = feature.geometry.coordinates, p = feature.properties;
      if (p.cluster) {
        mark(at[0], at[1], String(p.count), p.count + " in this area, zoom in", "group", function () {
          map.easeTo({ center: at, zoom: Math.min(index.getClusterExpansionZoom(p.cluster_id), 17), offset: middle(), animate: !STILL });
        });
        return;
      }
      var pin = pins[p.key];
      mark(pin.lng, pin.lat, pin.label, pin.name, (pin.count > 1 ? "many" : "one") + (pin.key === selected ? " on" : ""), function () { choose(pin.key); });
    });
  }
  // From the middle of the page to the middle of what the pills and the cards leave free.
  function middle() { return [0, (L.top - L.bottomWithCard) / 2]; }
  function choose(key) { selected = key; draw(); centre(key); send({ type: "select", key: key }); }
  function centre(key) {
    // An area needs room around it to read as one.
    map.easeTo({ center: [pins[key].lng, pins[key].lat], zoom: pins[key].approximate ? Math.min(map.getZoom(), 13) : map.getZoom(), offset: middle(), animate: !STILL });
  }
  map.on("click", function () { if (selected) { selected = null; draw(); send({ type: "clear" }); } });
  map.on("moveend", function (event) {
    draw();
    if (event.fitting) return;
    clearTimeout(timer);
    timer = setTimeout(function () { var b = map.getBounds(); send({ type: "move", bounds: { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() } }); }, 400);
  });

  function button(text, name, change) {
    var element = document.createElement("button");
    element.textContent = text; element.setAttribute("aria-label", name);
    element.addEventListener("click", function () {
      // With a card open, zoom around its pin, so the pin does not slide out of view.
      var pin = selected && pins[selected], seen = pin && map.getBounds().contains([pin.lng, pin.lat]);
      map.easeTo(seen ? { zoom: map.getZoom() + change, around: [pin.lng, pin.lat], animate: !STILL } : { zoom: map.getZoom() + change, animate: !STILL });
    });
    document.getElementById("zoom").appendChild(element);
  }
  button("+", "Zoom in", 1); button("\\u2212", "Zoom out", -1);

  window.showAll = function (animate) {
    var list = Object.keys(pins).map(function (key) { return pins[key]; });
    if (!list.length) return;
    var bounds = new maplibregl.LngLatBounds();
    list.forEach(function (pin) { bounds.extend([pin.lng, pin.lat]); });
    map.fitBounds(bounds, { padding: { top: L.top + 24, bottom: L.bottom + 40, left: 40, right: 92 }, maxZoom: 13, animate: animate && !STILL }, { fitting: true });
  };
  window.showPins = function (list, fit) {
    pins = {}; list.forEach(function (pin) { pins[pin.key] = pin; });
    if (selected && !pins[selected]) { selected = null; send({ type: "clear" }); }
    index = new Supercluster({ radius: 56, maxZoom: 16, map: function (p) { return { count: p.count }; }, reduce: function (sum, p) { sum.count += p.count; } });
    index.load(list.map(function (pin) { return { type: "Feature", properties: { key: pin.key, count: pin.count }, geometry: { type: "Point", coordinates: [pin.lng, pin.lat] } }; }));
    if (fit) window.showAll(false);
    draw();
  };
  // The real size of what floats over the map: it grows with the phone's text size.
  window.setSpace = function (top, bottomWithCard) {
    var moved = Math.abs(bottomWithCard - L.bottomWithCard) > 12;
    L.top = top; L.bottomWithCard = bottomWithCard;
    document.documentElement.style.setProperty("--top", top + "px");
    document.documentElement.style.setProperty("--card", bottomWithCard + "px");
    if (moved && selected) centre(selected);
  };
  window.setLanguage = function (next) {
    language = NAMES[next] ? next : "en";
    labels.forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, "text-field", NAMES[language]); });
  };
  send({ type: "ready" });
})();
`;

/** Colours come from the app's own tokens; anything else is refused, so nothing can break out of the style. */
const safe = (color: string) => (/^(#[0-9a-f]{3,8}|rgba?\([\d., ]+\))$/i.test(color) ? color : "#808080");

export function mapDocument(look: MapLook, still: boolean) {
  const tint = safe(look.tint), surface = safe(look.surface), label = safe(look.label), ground = safe(look.ground);
  const [top, bottom, bottomWithCard] = [look.top, look.bottom, look.bottomWithCard].map(Math.round);
  const text = (size: number) => `${Math.round(size * Math.min(Math.max(look.textScale, 1), 2) * 10) / 10}px`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${MAP_HOST}; img-src ${MAP_HOST} blob: data:; worker-src blob:; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'">
<style>${MAP_CSS}
:root{--top:${top}px;--card:${bottomWithCard}px}
html,body,#map{height:100%;margin:0;background:${ground}}
body{font:600 13px/1 system-ui,sans-serif;overflow:hidden;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
.maplibregl-ctrl-bottom-left{bottom:${bottom}px;right:0}
.chosen .maplibregl-ctrl-bottom-left{bottom:var(--card)}
.maplibregl-ctrl-attrib.maplibregl-ctrl{font:500 11px/1.5 system-ui,sans-serif;margin:0 12px 6px;padding:2px 8px;border-radius:9px;background:${surface};color:${label}}
.maplibregl-ctrl-attrib a{color:${tint}}
#zoom{position:absolute;top:var(--top);right:16px;z-index:3;display:flex;flex-direction:column;border-radius:22px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.25)}
#zoom button{width:44px;height:44px;border:0;padding:0;background:${surface};color:${tint};font:600 22px/1 system-ui,sans-serif}
.holder{padding:7px;cursor:pointer;z-index:1}
.pin{font:600 ${text(13)}/1 system-ui,sans-serif;box-sizing:border-box;min-width:44px;height:32px;padding:0 10px;border-radius:16px;display:flex;align-items:center;justify-content:center;white-space:nowrap;background:${surface};color:${label};border:2px solid ${tint};box-shadow:0 2px 6px rgba(0,0,0,.3)}
.many,.group{background:${tint};color:${safe(look.onTint)};border-color:${surface}}
.group{height:44px;border-radius:22px;padding:0 6px;font-size:${text(15)}}
.on{background:${label};color:${surface};border-color:${tint};height:38px;border-radius:19px;font-size:${text(15)}}
</style></head><body><div id="map"></div><div id="zoom"></div>
<script>${MAP_JS}</script><script>${SUPERCLUSTER_JS}</script>
<script>window.RTL=${JSON.stringify(RTL_JS)};window.STYLE_URL="${MAP_HOST}/styles/${look.dark ? "dark" : "liberty"}";window.STILL=${still};window.LOOK=${JSON.stringify({ dark: look.dark, tint, ground, top, bottom, bottomWithCard })};${PAGE_JS}</script></body></html>`;
}

/** A call into the page. The line separators would end a script line in older web views. */
export const pageCall = (name: "showPins" | "showAll" | "setLanguage" | "setSpace", ...values: unknown[]) =>
  `window.${name}&&window.${name}(${values.map(value => JSON.stringify(value)).join(",").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")});true;`;
