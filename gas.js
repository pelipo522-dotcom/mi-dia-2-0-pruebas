/* Mi Todo — Gasolineras: la gasolina más barata cerca de ti.
   Fuente oficial: API abierta del MITERD (Ministerio para la Transición
   Ecológica y el Reto Demográfico), sin clave:
   https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/
   Publica los precios a diario (campo "Fecha" y lista "ListaEESSPrecio").
   La API no envía cabeceras CORS, así que el navegador la pide directa
   y, si el navegador la bloquea, a través de los mismos proxies que ya
   usa la app para las noticias. Los precios nunca se inventan: si la
   fuente falla, se muestra el error y no se muestra ningún precio; la
   fecha de los datos siempre se enseña para que un precio viejo no se
   presente como actual. Todo local (LOPD): solo se guardan tus
   gasolineras favoritas, cifradas con el resto de tus datos. Sin
   confirm() ni prompt() nativos y sin cuentas nuevas.
   Mapa (punto 19): las gasolineras se dibujan en un lienzo SVG propio
   a partir de su latitud/longitud, sin librerías de mapas ni teselas
   externas: la ubicación nunca se envía a ningún servidor de mapas.
   Con el módulo abierto y visible, los precios se vuelven a consultar
   cada 30 minutos; al salir del módulo el temporizador se detiene.
   Ojo: los precios del MITERD NO son en tiempo real, se publican
   periódicamente, y así se declara en la pantalla.
   Mapa completo (punto 7): el mapa dibuja TODAS las gasolineras con
   precio para el carburante dentro del radio elegido, no solo las de
   la lista paginada ni las favoritas; la más barata del radio va
   destacada con su enlace de ruta. Si son cientos, los puntos se
   agrupan por cercanía en pantalla (cada grupo enseña su precio más
   bajo y cuántas reúne, y se declara en pantalla) para que el iPhone
   no se cuelgue; al ampliar, los grupos se separan. */
(function () {
"use strict";
var VERSION = 1;
var API_URL = "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/";
var GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search?name=";
var PROXIES = [
  { name: "proxy.cors.dev", prefix: "https://proxy.cors.dev/" },
  { name: "AllOrigins", prefix: "https://api.allorigins.win/raw?url=" }
];
var FETCH_TIMEOUT_MS = 20000;
var CACHE_MINUTES = 30;
/* Refresco automático con el módulo abierto y visible (punto 19). */
var REFRESH_MINUTES = 30;
var REFRESH_MS = REFRESH_MINUTES * 60 * 1000;
/* Lienzo virtual del mapa propio (se escala al ancho de la pantalla). */
var MAP_W = 360;
var MAP_H = 300;
var MAP_PAD = 30;
var ZOOM_MIN = 0.5;
var ZOOM_MAX = 8;
var ZOOM_STEP = 1.5;
/* Hasta este número de gasolineras el mapa dibuja una pastilla por
   gasolinera; por encima agrupa por cercanía en pantalla (punto 7),
   para no pintar cientos de nodos SVG ni tapar el mapa de pastillas
   solapadas. La más barata se dibuja siempre aparte, sin agrupar. */
var MAP_POINT_LIMIT = 120;
var MAP_CLUSTER_CELL_W = 58;
var MAP_CLUSTER_CELL_H = 32;
var FUELS = [
  { id: "gas95", label: "Gasolina 95", field: "Precio Gasolina 95 E5" },
  { id: "gas98", label: "Gasolina 98", field: "Precio Gasolina 98 E5" },
  { id: "diesel", label: "Diésel", field: "Precio Gasoleo A" },
  { id: "dieselPremium", label: "Diésel Premium", field: "Precio Gasoleo Premium" },
  { id: "gas95Premium", label: "Gasolina 95 Premium", field: "Precio Gasolina 95 E5 Premium" },
  { id: "gasoleoB", label: "Gasóleo B", field: "Precio Gasoleo B" }
];
var RADII = [5, 10, 25, 50];
var DEFAULT_FUEL = "gas95";
var DEFAULT_RADIUS = 10;
var PAGE_SIZE = 20;

/* ---------- Funciones puras ---------- */
function fuelById(id) {
  for (var i = 0; i < FUELS.length; i++) if (FUELS[i].id === id) return FUELS[i];
  return FUELS[0];
}
/* "1,459" -> 1.459 ; "" o no numérico -> null. */
function parsePrice(raw) {
  if (raw == null) return null;
  var text = String(raw).trim().replace(/\s/g, "").replace(",", ".");
  if (!text) return null;
  var v = Number(text);
  return Number.isFinite(v) && v > 0 ? v : null;
}
/* "10/12/2026 21:31:14" -> Date (o null si no se entiende). */
function parseApiDate(str) {
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(str || "").trim());
  if (!m) return null;
  var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
  return isNaN(d.getTime()) ? null : d;
}
function parseCoord(raw) {
  if (raw == null) return null;
  var v = Number(String(raw).trim().replace(",", "."));
  return Number.isFinite(v) ? v : null;
}
function normalizeStation(raw) {
  if (!raw || typeof raw !== "object") return null;
  var lat = parseCoord(raw["Latitud"]);
  var lon = parseCoord(raw["Longitud (WGS84)"]);
  var prices = {};
  FUELS.forEach(function (f) { prices[f.id] = parsePrice(raw[f.field]); });
  return {
    id: String(raw["IDEESS"] || ""),
    brand: String(raw["Rótulo"] || "").trim(),
    address: String(raw["Dirección"] || "").trim(),
    locality: String(raw["Localidad"] || "").trim(),
    municipality: String(raw["Municipio"] || "").trim(),
    province: String(raw["Provincia"] || "").trim(),
    schedule: String(raw["Horario"] || "").trim(),
    lat: lat, lon: lon, prices: prices
  };
}
function haversineKm(lat1, lon1, lat2, lon2) {
  var R = 6371, toRad = Math.PI / 180;
  var dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
/* Estaciones con precio para el carburante, dentro del radio, ordenadas
   por precio (y a igual precio, por distancia). Devuelve también cuántas
   DENTRO del radio se quedaron fuera por no tener precio para ese
   carburante (las de fuera del radio no cuentan en ese aviso). */
function nearestStations(stations, lat, lon, fuelId, radiusKm, limit) {
  var out = [], excludedNoPrice = 0;
  (stations || []).forEach(function (st) {
    if (!st || st.lat == null || st.lon == null || !st.id) return;
    var dist = haversineKm(lat, lon, st.lat, st.lon);
    if (dist > radiusKm) return;
    var price = st.prices ? st.prices[fuelId] : null;
    if (price == null) { excludedNoPrice++; return; }
    out.push({ station: st, price: price, distanceKm: dist });
  });
  out.sort(function (a, b) {
    if (a.price !== b.price) return a.price - b.price;
    return a.distanceKm - b.distanceKm;
  });
  return { list: out.slice(0, limit || PAGE_SIZE), total: out.length, excludedNoPrice: excludedNoPrice };
}
/* TODAS las del radio, sin paginar: es lo que dibuja el mapa (punto 7),
   aunque la lista de tarjetas se enseñe de PAGE_SIZE en PAGE_SIZE. */
function radiusStations(stations, lat, lon, fuelId, radiusKm) {
  return nearestStations(stations, lat, lon, fuelId, radiusKm, Infinity);
}
/* La más barata de una lista ya ordenada por precio (o de cualquier
   lista: se busca el mínimo, y a igual precio la más cercana). */
function cheapestStation(list) {
  var best = null;
  (list || []).forEach(function (it) {
    if (!best || it.price < best.price ||
        (it.price === best.price && it.distanceKm < best.distanceKm)) best = it;
  });
  return best;
}
function formatPrice(v) {
  if (v == null) return "—";
  return v.toLocaleString("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + " €";
}
function formatDistance(km) {
  if (km == null || !Number.isFinite(km)) return "";
  if (km < 1) return Math.round(km * 1000) + " m";
  return km.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " km";
}
function formatApiDate(date) {
  if (!date) return "fecha desconocida";
  return date.toLocaleString("es-ES", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function isStale(date, now) {
  if (!date) return true;
  return (now || Date.now()) - date.getTime() > 24 * 3600 * 1000;
}
function mapsUrl(lat, lon) {
  return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(lat + "," + lon);
}

/* ---------- Mapa propio: proyección, zoom y color (puras) ---------- */
/* Píxeles virtuales por km para que el círculo del radio quepa en el
   lienzo con zoom 1. */
function basePxPerKm(radiusKm) {
  var r = Number(radiusKm) > 0 ? Number(radiusKm) : DEFAULT_RADIUS;
  return (Math.min(MAP_W, MAP_H) / 2 - MAP_PAD) / r;
}
function clampZoom(zoom) {
  var z = Number(zoom);
  if (!Number.isFinite(z) || z <= 0) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}
/* dir > 0 acerca, dir < 0 aleja; siempre dentro de [ZOOM_MIN, ZOOM_MAX]. */
function zoomStep(zoom, dir) {
  return clampZoom(clampZoom(zoom) * (dir > 0 ? ZOOM_STEP : 1 / ZOOM_STEP));
}
/* Proyección equirectangular local: lat/lon -> x/y del lienzo, con el
   centro (tu posición o la localidad) en el centro del lienzo, el
   norte arriba y el este a la derecha. La longitud se corrige con el
   coseno de la latitud para que las distancias no se deformen. El
   desplazamiento por arrastre (pan) se suma fuera, al dibujar. */
function projectPoint(lat, lon, centerLat, centerLon, pxPerKm) {
  var kmNorth = (lat - centerLat) * 110.574;
  var kmEast = (lon - centerLon) * 111.32 * Math.cos(centerLat * Math.PI / 180);
  return { x: MAP_W / 2 + kmEast * pxPerKm, y: MAP_H / 2 - kmNorth * pxPerKm };
}
/* Posición relativa del precio entre el más barato (0) y el más caro
   (1) de la zona. Si todos cuestan lo mismo, 0 (todos son «el más
   barato»). Fuera de rango se recorta a [0, 1]. */
function priceRatio(price, minPrice, maxPrice) {
  if (price == null || minPrice == null || maxPrice == null) return 0;
  if (!(maxPrice > minPrice)) return 0;
  var t = (price - minPrice) / (maxPrice - minPrice);
  return Math.min(1, Math.max(0, t));
}
/* Verde (barato) -> ámbar -> rojo (caro), en HSL para interpolar el tono. */
function priceColor(price, minPrice, maxPrice) {
  var hue = Math.round(130 * (1 - priceRatio(price, minPrice, maxPrice)));
  return "hsl(" + hue + ", 65%, 40%)";
}
/* Plan de dibujo del mapa (punto 7, pura y comprobable): recibe TODAS
   las gasolineras del radio ya ordenadas por precio y decide qué se
   pinta. Con MAP_POINT_LIMIT o menos, una pastilla por gasolinera.
   Con más, agrupa por celdas de pantalla (al ampliar, las celdas
   cubren menos territorio y los grupos se separan solos): cada grupo
   lleva su precio más bajo, cuántas reúne y su gasolinera más barata,
   y se sitúa donde está esa más barata. La más barata del radio nunca
   se agrupa: va siempre como punto propio destacado. Solo se pintan
   los puntos/grupos dentro de la vista (con un margen); el resto se
   cuenta en «offscreen» para declararlo, no se pierde: alejando o
   centrando vuelven a verse. «represented» suma las gasolineras que
   los puntos y grupos pintados representan. */
function planMapPoints(list, centerLat, centerLon, radiusKm, zoom, panX, panY) {
  var all = list || [];
  var pxKm = basePxPerKm(radiusKm) * clampZoom(zoom);
  var pan = { x: Number(panX) || 0, y: Number(panY) || 0 };
  var cheapest = cheapestStation(all);
  var clustered = all.length > MAP_POINT_LIMIT;
  var nodes = [];
  if (!clustered) {
    all.forEach(function (it) {
      var p = projectPoint(it.station.lat, it.station.lon, centerLat, centerLon, pxKm);
      nodes.push({ kind: "point", item: it, count: 1, price: it.price, x: p.x, y: p.y,
        cheapest: !!cheapest && it.station.id === cheapest.station.id });
    });
  } else {
    var cells = {};
    all.forEach(function (it) {
      if (cheapest && it.station.id === cheapest.station.id) return;
      var p = projectPoint(it.station.lat, it.station.lon, centerLat, centerLon, pxKm);
      var key = Math.floor(p.x / MAP_CLUSTER_CELL_W) + ":" + Math.floor(p.y / MAP_CLUSTER_CELL_H);
      var cell = cells[key];
      if (!cell) {
        cell = cells[key] = { kind: "cluster", item: it, count: 0, price: it.price, x: p.x, y: p.y, cheapest: false };
      }
      cell.count++;
      /* La lista viene ordenada por precio: la primera de la celda es
         su más barata; aun así se comprueba, por si llega desordenada. */
      if (it.price < cell.price) { cell.item = it; cell.price = it.price; cell.x = p.x; cell.y = p.y; }
    });
    for (var k in cells) nodes.push(cells[k]);
    if (cheapest) {
      var cp = projectPoint(cheapest.station.lat, cheapest.station.lon, centerLat, centerLon, pxKm);
      nodes.push({ kind: "point", item: cheapest, count: 1, price: cheapest.price,
        x: cp.x, y: cp.y, cheapest: true });
    }
  }
  /* Caros primero y la más barata al final: se pinta encima de todo. */
  nodes.sort(function (a, b) { return b.price - a.price; });
  var margin = 80, visible = [], represented = 0, offscreen = 0;
  nodes.forEach(function (node) {
    var vx = node.x + pan.x, vy = node.y + pan.y;
    if (vx >= -margin && vx <= MAP_W + margin && vy >= -margin && vy <= MAP_H + margin) {
      visible.push(node);
      represented += node.count;
    } else {
      offscreen += node.count;
    }
  });
  return {
    total: all.length, clustered: clustered, nodes: visible,
    nodeCount: nodes.length, represented: represented, offscreen: offscreen,
    cheapest: cheapest,
    minPrice: cheapest ? cheapest.price : null,
    maxPrice: all.length ? all.reduce(function (m, it) { return Math.max(m, it.price); }, all[0].price) : null
  };
}

/* ---------- Refresco cada 30 minutos (puras) ---------- */
/* Toca refrescar cuando han pasado REFRESH_MS desde la última consulta
   (con éxito o no: así un fallo no se reintenta en bucle). */
function shouldRefresh(lastAttemptAt, now) {
  if (!lastAttemptAt) return false;
  return (now || Date.now()) - lastAttemptAt >= REFRESH_MS;
}
function nextRefreshInMs(lastAttemptAt, now) {
  if (!lastAttemptAt) return REFRESH_MS;
  return Math.max(0, REFRESH_MS - ((now || Date.now()) - lastAttemptAt));
}
/* Solo se refresca con el módulo visible: en segundo plano no se hace
   ningún trabajo; al volver, si ya tocaba, se refresca entonces. */
function refreshDue(lastAttemptAt, now, visible) {
  return visible !== false && shouldRefresh(lastAttemptAt, now);
}
function formatCountdown(ms) {
  var total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  var m = Math.floor(total / 60), s = total % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
}
function formatClock(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

/* ---------- Descarga de datos ---------- */
function fetchWithTimeout(fetchFn, url, ms) {
  return Promise.race([
    fetchFn(url, { headers: { Accept: "application/json" } }),
    new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error("La consulta ha tardado demasiado.")); }, ms || FETCH_TIMEOUT_MS);
    })
  ]);
}
async function fetchFuelData(fetchFn) {
  var fetchImpl = typeof fetchFn === "function" ? fetchFn : (typeof fetch !== "undefined" ? fetch : null);
  if (!fetchImpl) throw new Error("Este navegador no permite consultar la fuente de precios.");
  var urls = [API_URL].concat(PROXIES.map(function (p) { return p.prefix + encodeURIComponent(API_URL); }));
  var lastError = null;
  for (var i = 0; i < urls.length; i++) {
    try {
      var res = await fetchWithTimeout(fetchImpl, urls[i]);
      if (!res || !res.ok) throw new Error("La fuente devolvió el estado " + (res ? res.status : "desconocido") + ".");
      var data = await res.json();
      var stations = Array.isArray(data && data.ListaEESSPrecio) ? data.ListaEESSPrecio.map(normalizeStation).filter(Boolean) : [];
      if (!stations.length) throw new Error("La fuente no devolvió ninguna gasolinera.");
      return { date: parseApiDate(data.Fecha), dateText: String(data.Fecha || ""), stations: stations, via: i === 0 ? "directa" : PROXIES[i - 1].name };
    } catch (e) { lastError = e; }
  }
  throw lastError || new Error("No se pudieron consultar los precios.");
}
async function geocodePlace(fetchFn, place) {
  var fetchImpl = typeof fetchFn === "function" ? fetchFn : (typeof fetch !== "undefined" ? fetch : null);
  if (!fetchImpl) throw new Error("Este navegador no permite buscar localidades.");
  var res = await fetchWithTimeout(fetchImpl, GEOCODE_URL + encodeURIComponent(place) + "&count=1&language=es&format=json");
  if (!res || !res.ok) throw new Error("No se pudo buscar la localidad.");
  var data = await res.json();
  var found = data && data.results && data.results[0];
  if (!found) throw new Error("No se encontró esa localidad.");
  return { lat: found.latitude, lon: found.longitude, name: found.name + (found.admin1 ? ", " + found.admin1 : "") };
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
function freshState() {
  return {
    fuel: DEFAULT_FUEL, radius: DEFAULT_RADIUS, showFavorites: false,
    coords: null, placeName: "", data: null, dataAt: 0, lastAttemptAt: 0,
    loading: false, error: "", refreshError: "", showManual: false, shown: PAGE_SIZE,
    mapZoom: 1, mapPanX: 0, mapPanY: 0, selectedId: ""
  };
}
var state = freshState();
var favorites = [];
var refreshTimer = null;
var drag = null; /* arrastre/pellizco en curso sobre el mapa */
var suppressMapClick = false; /* el toque que termina un arrastre no abre ficha */

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}
function $(id) { return rootEl && rootEl.querySelector ? rootEl.querySelector("#" + id) : null; }
function isFav(id) { return favorites.indexOf(id) !== -1; }
function locationText() {
  if (state.coords) return state.placeName || "Tu ubicación actual";
  return "Sin ubicación";
}
function statusHtml() {
  if (state.loading && !state.data) return '<p class="muted">Consultando los precios oficiales del Ministerio…</p>';
  if (state.error && !state.data) {
    return '<section class="card expiry-alert"><h3>No se pudieron consultar los precios</h3><p>' + esc(state.error) +
      '</p><p class="muted">No se muestra ningún precio para no enseñarte uno inventado o desactualizado.</p>' +
      '<div class="toolbar"><button class="btn primary" data-gas-action="refresh">Reintentar</button></div></section>';
  }
  if (!state.data) return "";
  var stale = isStale(state.data.date);
  var fuel = fuelById(state.fuel);
  var html = "";
  if (state.refreshError) {
    html += '<section class="card expiry-alert"><h3>No se pudieron actualizar los precios</h3><p>' + esc(state.refreshError) +
      '</p><p class="muted">Se conservan los últimos precios consultados, con su fecha, para que sepas de cuándo son.</p>' +
      '<div class="toolbar"><button class="btn primary" data-gas-action="refresh">Reintentar</button></div></section>';
  }
  html += '<p class="muted">Precios oficiales MITERD; no son en tiempo real. Último dato: ' + esc(formatApiDate(state.data.date)) +
    (stale ? ' · <strong>Precios de hace más de un día: pueden haber cambiado.</strong>' : "") + "</p>" +
    '<p class="muted">Carburante: ' + esc(fuel.label) + " · Radio: " + state.radius + " km · " + esc(locationText()) + "</p>" +
    '<p class="muted gas-refresh-line">' +
    (state.loading ? "Actualizando precios…" :
      "Última actualización: " + esc(formatClock(state.dataAt)) +
      " · Próxima actualización automática en <span id=\"gasCountdown\">" +
      esc(formatCountdown(nextRefreshInMs(state.lastAttemptAt, Date.now()))) + "</span>") +
    ' <button class="btn secondary gas-refresh-now" data-gas-action="refresh" style="min-height:44px">Actualizar ahora</button></p>';
  return html;
}
function stationCard(item, cheapest) {
  var st = item.station;
  var fav = isFav(st.id);
  return '<article class="card" style="' + (cheapest ? "border:2px solid var(--accent)" : "") + '">' +
    '<div class="section-head"><div><h3>' + (cheapest ? "🏆 " : "") + esc(st.brand || "Gasolinera") +
    ' <small class="muted">· ' + esc(formatDistance(item.distanceKm)) + "</small></h3>" +
    "<p>" + esc(st.address || "") + (st.locality ? " · " + esc(st.locality) : "") + "</p></div>" +
    '<div style="text-align:right"><strong style="font-size:22px">' + esc(formatPrice(item.price)) + "</strong>" +
    '<br><small class="muted">' + esc(fuelById(state.fuel).label) + "</small></div></div>" +
    (st.schedule ? '<p class="muted">Horario: ' + esc(st.schedule) + "</p>" : "") +
    '<div class="toolbar"><button class="btn ' + (fav ? "primary" : "secondary") + '" data-gas-action="fav" data-station="' + esc(st.id) + '">' +
    (fav ? "★ Favorita" : "☆ Guardar como favorita") + "</button>" +
    '<a class="btn ' + (cheapest ? "primary" : "secondary") + '" href="' + esc(mapsUrl(st.lat, st.lon)) +
    '" target="_blank" rel="noopener">' + (cheapest ? "🧭 Ruta a la más barata · Cómo llegar" : "Cómo llegar") +
    "</a></div></article>";
}
/* Mapa propio en SVG: puntos con su precio sobre un lienzo local.
   Sin teselas ni red: se dibujan TODAS las gasolineras con precio
   para el carburante dentro del radio (punto 7), no solo la página
   visible de la lista ni las favoritas. Si son más de MAP_POINT_LIMIT
   se agrupan por cercanía y se declara; la más barata del radio va
   siempre destacada, con su enlace de ruta bajo el mapa. Los puntos
   solo enseñan el precio; la ficha con el nombre sale al tocar uno. */
function mapHtml(list) {
  if (!list.length || !state.coords) return "";
  var plan = planMapPoints(list, state.coords.lat, state.coords.lon, state.radius,
    state.mapZoom, state.mapPanX, state.mapPanY);
  var min = plan.minPrice, max = plan.maxPrice, cheapest = plan.cheapest;
  var pxKm = basePxPerKm(state.radius) * state.mapZoom;
  var cx = MAP_W / 2, cy = MAP_H / 2;
  var ring = function (km, label) {
    var r = km * pxKm;
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r.toFixed(1) + '" fill="none" stroke="var(--line)" stroke-dasharray="4 4"/>' +
      '<text x="' + (cx + 4) + '" y="' + (cy - r + 12).toFixed(1) + '" font-size="10" fill="var(--muted)">' + esc(label) + "</text>";
  };
  var points = plan.nodes.map(function (node) {
    var it = node.item, st = it.station;
    var color = priceColor(node.price, min, max);
    var selected = st.id === state.selectedId;
    var label = formatPrice(node.price).replace(" €", "");
    if (node.kind === "cluster") {
      return '<g class="gas-map-cluster" data-gas-action="map-cluster" data-station="' + esc(st.id) +
        '" data-count="' + node.count + '" data-x="' + node.x.toFixed(1) + '" data-y="' + node.y.toFixed(1) +
        '" role="button" tabindex="0" aria-label="Grupo de ' + node.count +
        " gasolineras; la más barata del grupo cuesta " + esc(formatPrice(node.price)) +
        '. Tocar para ampliar el mapa en esa zona">' +
        '<circle cx="' + node.x.toFixed(1) + '" cy="' + node.y.toFixed(1) + '" r="24" fill="transparent"/>' +
        '<rect x="' + (node.x - 34).toFixed(1) + '" y="' + (node.y - 13).toFixed(1) + '" width="68" height="26" rx="13" fill="' + color + '"' +
        (selected ? ' stroke="var(--text)" stroke-width="3"' : ' stroke="#fff" stroke-width="1.5"') + "/>" +
        '<text x="' + node.x.toFixed(1) + '" y="' + (node.y + 4.5).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">' +
        esc(label + " ·" + node.count) + "</text></g>";
    }
    return '<g class="gas-map-point' + (node.cheapest ? " gas-map-cheapest" : "") +
      '" data-gas-action="map-point" data-station="' + esc(st.id) + '" data-count="1"' +
      (node.cheapest ? ' data-cheapest="1"' : "") +
      ' role="button" tabindex="0" aria-label="' + (node.cheapest ? "La más barata del radio, a " : "Gasolinera a ") +
      esc(formatDistance(it.distanceKm)) + ", " + esc(formatPrice(it.price)) + '. Tocar para ver la ficha">' +
      '<circle cx="' + node.x.toFixed(1) + '" cy="' + node.y.toFixed(1) + '" r="22" fill="transparent"/>' +
      (node.cheapest
        ? '<circle cx="' + node.x.toFixed(1) + '" cy="' + node.y.toFixed(1) + '" r="30" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="5 4"/>' +
          '<text x="' + node.x.toFixed(1) + '" y="' + (node.y - 34).toFixed(1) + '" text-anchor="middle" font-size="15">⭐</text>'
        : "") +
      '<rect x="' + (node.x - 27).toFixed(1) + '" y="' + (node.y - 13).toFixed(1) + '" width="54" height="26" rx="13" fill="' + color + '"' +
      (selected ? ' stroke="var(--text)" stroke-width="3"' : node.cheapest ? ' stroke="var(--accent)" stroke-width="3"' : ' stroke="#fff" stroke-width="1.5"') + "/>" +
      '<text x="' + node.x.toFixed(1) + '" y="' + (node.y + 4.5).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">' +
      esc(label) + "</text></g>";
  }).join("");
  var zoomBtn = function (action, text, aria) {
    return '<button class="btn secondary gas-map-zoom-btn" data-gas-action="' + action + '" aria-label="' + aria +
      '" style="min-width:44px;min-height:44px;font-size:18px">' + text + "</button>";
  };
  var note = "En el mapa están las " + plan.total + " gasolineras con precio de " +
    esc(fuelById(state.fuel).label) + " en " + state.radius + " km (la lista de abajo se pagina; el mapa, no), " +
    "coloreadas según su precio en este radio. El círculo marca " + state.radius + " km desde " +
    esc(locationText().toLowerCase()) + ".";
  if (plan.clustered) {
    note += " Como son muchas, se agrupan por cercanía en " + plan.nodeCount +
      " pastillas para que no se solapen ni se cuelgue el iPhone: cada grupo enseña su precio más bajo y cuántas reúne (precio ·nº), " +
      "y al tocarlo el mapa se amplía en esa zona y el grupo se separa. La más barata se dibuja siempre aparte, con ⭐.";
  }
  if (plan.offscreen > 0) {
    note += " Con este zoom y desplazamiento se ven " + plan.represented + " de " + plan.total +
      "; el resto queda fuera de la vista: aleja el mapa o céntralo con ⌂ para verlas todas.";
  }
  var cheapestHtml = cheapest
    ? '<div class="gas-map-cheapest-route" style="border:2px solid var(--accent);border-radius:14px;padding:10px 12px;margin-top:10px">' +
      "<p>🏆 <strong>La más barata en " + state.radius + " km:</strong> " + esc(cheapest.station.brand || "Gasolinera") +
      (cheapest.station.locality ? " · " + esc(cheapest.station.locality) : "") +
      " — <strong>" + esc(formatPrice(cheapest.price)) + "</strong> (" + esc(fuelById(state.fuel).label) +
      "), a " + esc(formatDistance(cheapest.distanceKm)) + ".</p>" +
      '<div class="toolbar"><a class="btn primary" href="' + esc(mapsUrl(cheapest.station.lat, cheapest.station.lon)) +
      '" target="_blank" rel="noopener" style="min-height:44px">🧭 Ruta a la más barata · Cómo llegar</a></div></div>'
    : "";
  return '<section class="card gas-map-card"><div class="section-head"><div><h3>🗺️ Mapa de precios</h3>' +
    "<p>Mapa esquemático dibujado en tu iPhone, sin enviar tu ubicación a ningún servidor de mapas. Arrastra para moverlo y toca un precio para ver su ficha.</p></div></div>" +
    '<div class="gas-map-wrap" style="position:relative">' +
    '<svg class="gas-map-svg" viewBox="0 0 ' + MAP_W + " " + MAP_H + '" data-gas-zoom="' + state.mapZoom +
    '" data-map-total="' + plan.total + '" data-map-represented="' + plan.represented + '"' +
    ' role="img" aria-label="Mapa esquemático con ' + plan.total + ' gasolineras en el radio y sus precios" ' +
    'style="display:block;width:100%;height:auto;border-radius:14px;background:var(--surface2);touch-action:none">' +
    '<g id="gasMapWorld" transform="translate(' + state.mapPanX + " " + state.mapPanY + ')">' +
    ring(state.radius, state.radius + " km") + ring(state.radius / 2, formatDistance(state.radius / 2)) +
    points +
    '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#2563eb" stroke="#fff" stroke-width="2.5"/>' +
    '<text x="' + cx + '" y="' + (cy + 22) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">📍 ' +
    esc(state.placeName || "Tú") + "</text></g></svg>" +
    '<div class="gas-map-zoom" style="position:absolute;top:8px;right:8px;display:grid;gap:8px">' +
    zoomBtn("zoom-in", "+", "Ampliar el mapa") + zoomBtn("zoom-out", "−", "Alejar el mapa") +
    zoomBtn("map-reset", "⌂", "Centrar el mapa en tu posición") + "</div></div>" +
    '<div class="gas-map-legend"><span>' + esc(formatPrice(min)) + ' · más barata</span>' +
    '<span class="gas-map-legend-bar" style="flex:1;height:10px;border-radius:5px;background:linear-gradient(90deg,' +
    priceColor(min, min, max) + "," + priceColor((min + max) / 2, min, max) + "," + priceColor(max, min, max) + ')"></span>' +
    "<span>" + esc(formatPrice(max)) + " · más cara</span></div>" +
    '<p class="muted">' + note + "</p>" +
    '<p class="muted">Precios oficiales MITERD del ' + esc(formatApiDate(state.data && state.data.date)) +
    "; no son en tiempo real.</p>" +
    cheapestHtml +
    selectedHtml(list, cheapest) + "</section>";
}
function selectedHtml(list, cheapest) {
  var item = null;
  list.forEach(function (it) { if (it.station.id === state.selectedId) item = it; });
  if (!item) return "";
  var st = item.station;
  var fav = isFav(st.id);
  var isCheapest = !!cheapest && st.id === cheapest.station.id;
  return '<article class="gas-map-ficha"><h3>' + (isCheapest ? "🏆 " : "") + esc(st.brand || "Gasolinera") +
    ' <small class="muted">· ' + esc(formatDistance(item.distanceKm)) + "</small></h3>" +
    (isCheapest ? '<p><strong>La más barata del radio.</strong></p>' : "") +
    "<p>" + esc(st.address || "") + (st.locality ? " · " + esc(st.locality) : "") + "</p>" +
    '<p><strong style="font-size:22px">' + esc(formatPrice(item.price)) + '</strong> <small class="muted">' +
    esc(fuelById(state.fuel).label) + "</small></p>" +
    (st.schedule ? '<p class="muted">Horario: ' + esc(st.schedule) + "</p>" : "") +
    '<div class="toolbar"><a class="btn primary" href="' + esc(mapsUrl(st.lat, st.lon)) + '" target="_blank" rel="noopener">' +
    (isCheapest ? "🧭 Ruta a la más barata · Cómo llegar" : "Cómo llegar") + "</a>" +
    '<button class="btn ' + (fav ? "primary" : "secondary") + '" data-gas-action="fav" data-station="' + esc(st.id) + '">' +
    (fav ? "★ Favorita" : "☆ Guardar como favorita") + "</button>" +
    '<button class="btn secondary" data-gas-action="map-close">Cerrar ficha</button></div></article>';
}
function render() {
  if (!rootEl) return;
  var fuelOptions = FUELS.map(function (f) {
    return '<option value="' + esc(f.id) + '"' + (f.id === state.fuel ? " selected" : "") + ">" + esc(f.label) + "</option>";
  }).join("");
  var radiusOptions = RADII.map(function (r) {
    return '<option value="' + r + '"' + (r === state.radius ? " selected" : "") + ">" + r + " km</option>";
  }).join("");
  var html = '<section class="card"><div class="section-head"><div><h3>⛽ Gasolineras</h3>' +
    "<p>La gasolina más barata cerca de ti, con los precios oficiales del Ministerio, actualizados a diario.</p></div></div>" +
    '<p class="muted">📍 ' + esc(locationText()) + '</p><div class="toolbar">' +
    '<button class="btn secondary" data-gas-action="locate">📍 Mi ubicación</button>' +
    '<button class="btn secondary" data-gas-action="manual">✏️ Cambiar localidad</button>' +
    '<button class="btn secondary" data-gas-action="refresh">🔄 Actualizar precios</button></div>' +
    (state.showManual ? '<div class="field" style="margin-top:10px"><label for="gasPlace">Localidad</label>' +
      '<input id="gasPlace" type="text" placeholder="Ejemplo: Málaga" autocomplete="off" style="font-size:16px"></div>' +
      '<div class="toolbar"><button class="btn primary" data-gas-action="search-place">Buscar gasolineras aquí</button></div>' : "") +
    "</section>";
  html += '<section class="card"><div class="form-grid">' +
    '<div class="field"><label for="gasFuel">Carburante</label><select id="gasFuel">' + fuelOptions + "</select></div>" +
    '<div class="field"><label for="gasRadius">Radio de búsqueda</label><select id="gasRadius">' + radiusOptions + "</select></div></div>" +
    '<div class="toolbar"><button class="btn ' + (state.showFavorites ? "primary" : "secondary") + '" data-gas-action="toggle-favorites">★ Solo favoritas</button></div>' +
    statusHtml() + "</section>";
  if (state.data && state.coords) {
    /* Todas las del radio (para el mapa y la más barata) y, aparte,
       la página visible de tarjetas. El filtro de favoritas solo
       afecta a las tarjetas, nunca al mapa (punto 7). */
    var res = radiusStations(state.data.stations, state.coords.lat, state.coords.lon, state.fuel, state.radius);
    var all = res.list;
    var cheapest = cheapestStation(all);
    var cards = state.showFavorites ? all.filter(function (it) { return isFav(it.station.id); }) : all;
    var list = cards.slice(0, state.shown);
    if (all.length) html += mapHtml(all);
    if (!list.length) {
      html += '<section class="card"><p>' + (state.showFavorites && all.length ? "No tienes favoritas con precio para este carburante en este radio. El mapa de arriba sigue enseñando todas las del radio." : "No hay gasolineras con precio para este carburante en este radio. Prueba con un radio mayor o con otro carburante.") + "</p></section>";
    } else {
      html += list.map(function (it) {
        return stationCard(it, !!cheapest && it.station.id === cheapest.station.id);
      }).join("");
      if (cards.length > state.shown) {
        html += '<div class="toolbar"><button class="btn secondary" data-gas-action="more">Ver más (' + (cards.length - state.shown) + " restantes)</button></div>";
      }
    }
    if (res.excludedNoPrice) {
      html += '<p class="muted">' + res.excludedNoPrice + " gasolineras en este radio no publican precio para este carburante y no se muestran ni en la lista ni en el mapa.</p>";
    }
  }
  html += '<p class="muted">Fuente: Ministerio para la Transición Ecológica y el Reto Demográfico (MITERD), datos abiertos sin clave. Los precios no son en tiempo real: el Ministerio los publica periódicamente y arriba se indica la fecha del último dato. Con este módulo abierto se vuelven a consultar cada ' + REFRESH_MINUTES + " minutos; al salir, la actualización automática se detiene. Todo se guarda solo en este dispositivo.</p>";
  rootEl.innerHTML = html;
}
/* Traduce un fallo de descarga a español claro (mismo patrón que
   describeTvFailure en tv.js): los errores crudos del navegador o de
   la red («Failed to fetch», «NetworkError», «HTTP 503»…) se traducen
   a una frase comprensible, sin jerga técnica en inglés. Los mensajes
   propios del módulo ya están en español y se conservan. */
/* Solo se enseñan tal cual los mensajes propios, ya en español; un
   error crudo del navegador o de la red nunca llega a la pantalla. */
function isOwnSpanishMessage(m) {
  return /^(La |El |No se|Este navegador|Has |Escribe)/.test(m);
}
function describeGasFailure(error) {
  var m = String((error && error.message) || "");
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) return "No se pudo conectar con la fuente de precios. Comprueba la conexión a Internet e inténtalo más tarde.";
  if (/abort|timeout|timed out|tardó demasiado/i.test(m)) return "La descarga tardó demasiado y se canceló. Inténtalo más tarde.";
  var http = /^HTTP (\d+)/.exec(m) || /devolvió el estado (\d+)/.exec(m);
  if (http) return "La fuente de precios respondió con un error (HTTP " + http[1] + "). Inténtalo más tarde.";
  if (isOwnSpanishMessage(m)) return m;
  return "No se pudo conectar con la fuente de precios. Comprueba la conexión a Internet e inténtalo más tarde.";
}
/* Igual para buscar una localidad: antes se enseñaba el error crudo
   («Failed to fetch»); ahora siempre en español claro. */
function describePlaceFailure(error) {
  var m = String((error && error.message) || "");
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) return "No se pudo buscar la localidad. Comprueba la conexión a Internet e inténtalo más tarde.";
  if (/abort|timeout|timed out|tardó demasiado/i.test(m)) return "La búsqueda de la localidad tardó demasiado y se canceló. Inténtalo más tarde.";
  if (isOwnSpanishMessage(m)) return m;
  return "No se pudo buscar la localidad. Comprueba la conexión a Internet e inténtalo más tarde.";
}
function setError(message) {
  state.loading = false;
  state.error = message;
  render();
}
async function loadData(force) {
  if (!state.coords) { render(); return; }
  if (!force && state.data && (Date.now() - state.dataAt) < CACHE_MINUTES * 60 * 1000) { render(); return; }
  if (state.loading) return;
  state.loading = true; state.error = ""; state.lastAttemptAt = Date.now(); render();
  try {
    var fetchFn = api.fetch || (typeof fetch !== "undefined" ? fetch : null);
    var data = await fetchFuelData(fetchFn);
    state.data = data; state.dataAt = Date.now(); state.loading = false;
    state.error = ""; state.refreshError = "";
    render();
  } catch (e) {
    state.loading = false;
    /* Si ya había precios, se conservan con su fecha y solo se avisa
       del fallo de actualización; sin precios previos, error completo. */
    if (state.data) { state.refreshError = describeGasFailure(e); render(); }
    else setError(describeGasFailure(e));
  }
}

/* Temporizador de refresco: cada segundo actualiza la cuenta atrás
   (sin repintar, para no interrumpir el arrastre del mapa ni el
   teclado) y a los 30 minutos vuelve a consultar. Solo trabaja con
   el módulo montado y visible: si la raíz ya no está en la página
   (has salido del módulo) se detiene solo, sin trabajo en segundo
   plano; con la app oculta espera y refresca al volver si tocaba. */
function documentVisible() {
  return typeof document === "undefined" || !document.hidden;
}
function refreshTick(nowMs) {
  if (rootEl && rootEl.isConnected === false) { stopRefreshTimer(); return; }
  var now = nowMs || Date.now();
  var el = $("gasCountdown");
  if (el) el.textContent = formatCountdown(nextRefreshInMs(state.lastAttemptAt, now));
  if (state.coords && !state.loading && refreshDue(state.lastAttemptAt, now, documentVisible())) loadData(true);
}
function startRefreshTimer() {
  stopRefreshTimer();
  if (typeof setInterval === "undefined") return;
  refreshTimer = setInterval(function () { refreshTick(); }, 1000);
  if (refreshTimer && typeof refreshTimer.unref === "function") refreshTimer.unref();
}
function stopRefreshTimer() {
  if (refreshTimer != null && typeof clearInterval !== "undefined") clearInterval(refreshTimer);
  refreshTimer = null;
}
function unmount() {
  stopRefreshTimer();
  drag = null;
}
function locate() {
  state.showManual = false;
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    state.showManual = true;
    toast("Este navegador no permite usar tu ubicación: escribe la localidad a mano.");
    render();
    return;
  }
  state.loading = true; state.error = ""; render();
  navigator.geolocation.getCurrentPosition(function (pos) {
    state.coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    state.placeName = "Tu ubicación actual";
    state.loading = false;
    resetMap();
    loadData(true);
  }, function (err) {
    state.loading = false;
    state.showManual = true;
    /* Sin ubicación nueva se conservan los precios anteriores, si los
       había, y se avisa en español con la opción de escribirla. */
    toast(err && err.code === 1 ? "Has denegado el permiso de ubicación: escribe la localidad a mano." : "No se pudo obtener tu ubicación: escribe la localidad a mano.");
    render();
  }, { timeout: 10000, maximumAge: 60000 });
}
async function searchPlace() {
  var input = $("gasPlace");
  var place = input ? String(input.value || "").trim() : "";
  if (!place) { toast("Escribe una localidad para buscar sus gasolineras."); return; }
  state.loading = true; state.error = ""; render();
  try {
    var fetchFn = api.fetch || (typeof fetch !== "undefined" ? fetch : null);
    var found = await geocodePlace(fetchFn, place);
    state.coords = { lat: found.lat, lon: found.lon };
    state.placeName = found.name;
    state.showManual = false;
    state.loading = false;
    resetMap();
    await loadData(true);
  } catch (e) {
    /* Error siempre en español claro; si ya había precios se conservan
       con su fecha y el aviso va como fallo de actualización. */
    state.loading = false;
    if (state.data) { state.refreshError = describePlaceFailure(e); render(); }
    else setError(describePlaceFailure(e));
  }
}
async function toggleFav(id) {
  var i = favorites.indexOf(id);
  if (i === -1) favorites.push(id); else favorites.splice(i, 1);
  if (typeof api.onFavorites === "function") {
    try { await api.onFavorites(favorites.slice()); } catch (e) { toast("La favorita se ha marcado solo en esta pantalla: no se pudo guardar."); }
  }
  render();
}
function resetMap() {
  state.mapZoom = 1; state.mapPanX = 0; state.mapPanY = 0; state.selectedId = "";
}
function onChange(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "gasFuel") { state.fuel = fuelById(t.value).id; state.shown = PAGE_SIZE; render(); return; }
  if (t.id === "gasRadius") { state.radius = Number(t.value) || DEFAULT_RADIUS; state.shown = PAGE_SIZE; resetMap(); render(); }
}
function onClick(e) {
  var btn = e.target && e.target.closest ? e.target.closest("[data-gas-action]") : null;
  if (!btn || !rootEl || !rootEl.contains || !rootEl.contains(btn)) return;
  var action = btn.getAttribute("data-gas-action");
  if (action === "locate") { locate(); return; }
  if (action === "manual") { state.showManual = !state.showManual; render(); return; }
  if (action === "search-place") { searchPlace(); return; }
  if (action === "refresh") { loadData(true); return; }
  if (action === "toggle-favorites") { state.showFavorites = !state.showFavorites; render(); return; }
  if (action === "more") { state.shown += PAGE_SIZE; render(); return; }
  if (action === "fav") { toggleFav(btn.getAttribute("data-station")); return; }
  if (action === "zoom-in") { state.mapZoom = zoomStep(state.mapZoom, 1); render(); return; }
  if (action === "zoom-out") { state.mapZoom = zoomStep(state.mapZoom, -1); render(); return; }
  if (action === "map-reset") { resetMap(); render(); return; }
  if (action === "map-close") { state.selectedId = ""; render(); return; }
  if (action === "map-point") {
    if (suppressMapClick) { suppressMapClick = false; return; }
    var id = btn.getAttribute("data-station");
    state.selectedId = state.selectedId === id ? "" : id;
    render();
    return;
  }
  if (action === "map-cluster") {
    if (suppressMapClick) { suppressMapClick = false; return; }
    /* Ampliar un paso centrando el grupo: al recalcular, sus
       gasolineras caen en celdas distintas y se separan. La ficha que
       se abre es la de la más barata del grupo. */
    var gx = Number(btn.getAttribute("data-x")), gy = Number(btn.getAttribute("data-y"));
    var newZoom = zoomStep(state.mapZoom, 1);
    var factor = state.mapZoom > 0 ? newZoom / state.mapZoom : 1;
    if (Number.isFinite(gx) && Number.isFinite(gy)) {
      state.mapPanX = MAP_W / 2 - (MAP_W / 2 + (gx - MAP_W / 2) * factor);
      state.mapPanY = MAP_H / 2 - (MAP_H / 2 + (gy - MAP_H / 2) * factor);
    }
    state.mapZoom = newZoom;
    state.selectedId = btn.getAttribute("data-station") || "";
    render();
    return;
  }
}
/* Arrastre con el dedo (y pellizco para ampliar) sobre el mapa, con
   pointer events. Durante el gesto solo se mueve el grupo SVG con un
   transform, sin repintar; al soltar se guarda el desplazamiento. Un
   arrastre de verdad no abre la ficha del punto donde se suelta. */
function mapSvgOf(e) {
  var t = e && e.target;
  if (!t || !t.closest) return null;
  var svg = t.closest(".gas-map-svg");
  return svg && rootEl && rootEl.contains && rootEl.contains(svg) ? svg : null;
}
function svgScale(svg) {
  var w = svg && svg.getBoundingClientRect ? svg.getBoundingClientRect().width : 0;
  return w > 0 ? MAP_W / w : 1;
}
function applyMapTransform(extra) {
  var world = $("gasMapWorld");
  if (world && world.setAttribute) {
    world.setAttribute("transform", "translate(" + state.mapPanX + " " + state.mapPanY + ")" + (extra || ""));
  }
}
function onPointerDown(e) {
  var svg = mapSvgOf(e);
  if (!svg) return;
  if (svg.setPointerCapture && e.pointerId != null) {
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* sin captura el gesto sigue en la raíz */ }
  }
  if (!drag) drag = { pointers: {}, startPanX: state.mapPanX, startPanY: state.mapPanY, moved: 0, pinchStart: 0, pinchZoom: state.mapZoom };
  drag.pointers[e.pointerId == null ? "mouse" : e.pointerId] = { x: e.clientX || 0, y: e.clientY || 0 };
  var ids = Object.keys(drag.pointers);
  if (ids.length === 2) {
    var a = drag.pointers[ids[0]], b = drag.pointers[ids[1]];
    drag.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
    drag.pinchZoom = state.mapZoom;
  }
  drag.scale = svgScale(svg);
  drag.lastX = e.clientX || 0; drag.lastY = e.clientY || 0;
}
function onPointerMove(e) {
  if (!drag) return;
  var id = e.pointerId == null ? "mouse" : e.pointerId;
  if (!drag.pointers[id]) return;
  drag.pointers[id] = { x: e.clientX || 0, y: e.clientY || 0 };
  var ids = Object.keys(drag.pointers);
  if (ids.length === 2 && drag.pinchStart > 0) {
    var a = drag.pointers[ids[0]], b = drag.pointers[ids[1]];
    var ratio = Math.hypot(a.x - b.x, a.y - b.y) / drag.pinchStart;
    drag.moved = Math.max(drag.moved, 10);
    drag.pinchRatio = ratio;
    var cx = MAP_W / 2, cy = MAP_H / 2;
    applyMapTransform(" translate(" + cx + " " + cy + ") scale(" + ratio + ") translate(" + (-cx) + " " + (-cy) + ")");
    return;
  }
  var dx = ((e.clientX || 0) - drag.lastX) * (drag.scale || 1);
  var dy = ((e.clientY || 0) - drag.lastY) * (drag.scale || 1);
  drag.lastX = e.clientX || 0; drag.lastY = e.clientY || 0;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  state.mapPanX += dx; state.mapPanY += dy;
  applyMapTransform("");
}
function onPointerUp(e) {
  if (!drag) return;
  var id = e.pointerId == null ? "mouse" : e.pointerId;
  delete drag.pointers[id];
  if (Object.keys(drag.pointers).length) return;
  if (drag.pinchRatio && drag.pinchRatio !== 1) {
    state.mapZoom = clampZoom(drag.pinchZoom * drag.pinchRatio);
    render();
  }
  if (drag.moved > 6) suppressMapClick = true;
  drag = null;
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  favorites = Array.isArray(api.favorites) ? api.favorites.slice() : [];
  /* Estado nuevo en cada montaje: sin datos en caché de otra visita. */
  state = freshState();
  state.fuel = (api.fuel && fuelById(api.fuel).id) || DEFAULT_FUEL;
  state.radius = api.radius || DEFAULT_RADIUS;
  state.lastAttemptAt = Date.now();
  drag = null; suppressMapClick = false;
  if (api.coords && Number.isFinite(api.coords.lat) && Number.isFinite(api.coords.lon)) {
    state.coords = { lat: api.coords.lat, lon: api.coords.lon };
    state.placeName = api.placeName || "Tu ubicación actual";
  }
  render();
  if (!rootEl._gasBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl.addEventListener("pointerdown", onPointerDown);
    rootEl.addEventListener("pointermove", onPointerMove);
    rootEl.addEventListener("pointerup", onPointerUp);
    rootEl.addEventListener("pointercancel", onPointerUp);
    rootEl.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute &&
          (e.target.getAttribute("data-gas-action") === "map-point" ||
           e.target.getAttribute("data-gas-action") === "map-cluster")) {
        e.preventDefault();
        onClick({ target: e.target });
      }
    });
    rootEl._gasBound = true;
  }
  if (typeof document !== "undefined" && document.addEventListener && !document._gasVisibilityBound) {
    document._gasVisibilityBound = true;
    document.addEventListener("visibilitychange", function () {
      if (refreshTimer != null && documentVisible()) refreshTick();
    });
  }
  startRefreshTimer();
  if (state.coords) loadData(false);
  else if (!api.coords) locate();
}

window.MiDiaGas = Object.freeze({
  VERSION: VERSION,
  API_URL: API_URL,
  FUELS: FUELS,
  RADII: RADII,
  mount: mount,
  unmount: unmount,
  REFRESH_MINUTES: REFRESH_MINUTES,
  parsePrice: parsePrice,
  parseApiDate: parseApiDate,
  normalizeStation: normalizeStation,
  haversineKm: haversineKm,
  nearestStations: nearestStations,
  radiusStations: radiusStations,
  cheapestStation: cheapestStation,
  planMapPoints: planMapPoints,
  formatPrice: formatPrice,
  formatDistance: formatDistance,
  formatApiDate: formatApiDate,
  isStale: isStale,
  mapsUrl: mapsUrl,
  fetchFuelData: fetchFuelData,
  geocodePlace: geocodePlace,
  describeGasFailure: describeGasFailure,
  describePlaceFailure: describePlaceFailure,
  projectPoint: projectPoint,
  basePxPerKm: basePxPerKm,
  clampZoom: clampZoom,
  zoomStep: zoomStep,
  priceRatio: priceRatio,
  priceColor: priceColor,
  shouldRefresh: shouldRefresh,
  nextRefreshInMs: nextRefreshInMs,
  refreshDue: refreshDue,
  formatCountdown: formatCountdown,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: {
    CACHE_MINUTES: CACHE_MINUTES, PAGE_SIZE: PAGE_SIZE, fuelById: fuelById,
    MAP_W: MAP_W, MAP_H: MAP_H, REFRESH_MS: REFRESH_MS,
    MAP_POINT_LIMIT: MAP_POINT_LIMIT,
    isRefreshTimerRunning: function () { return refreshTimer != null; },
    refreshTick: refreshTick,
    mapState: function () {
      return { zoom: state.mapZoom, panX: state.mapPanX, panY: state.mapPanY, selectedId: state.selectedId };
    }
  }
});

})();
