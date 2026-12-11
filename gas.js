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
   confirm() ni prompt() nativos y sin cuentas nuevas. */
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
   se quedaron fuera por no tener precio para ese carburante. */
function nearestStations(stations, lat, lon, fuelId, radiusKm, limit) {
  var out = [], excludedNoPrice = 0;
  (stations || []).forEach(function (st) {
    if (!st || st.lat == null || st.lon == null || !st.id) return;
    var price = st.prices ? st.prices[fuelId] : null;
    if (price == null) { excludedNoPrice++; return; }
    var dist = haversineKm(lat, lon, st.lat, st.lon);
    if (dist > radiusKm) return;
    out.push({ station: st, price: price, distanceKm: dist });
  });
  out.sort(function (a, b) {
    if (a.price !== b.price) return a.price - b.price;
    return a.distanceKm - b.distanceKm;
  });
  return { list: out.slice(0, limit || PAGE_SIZE), total: out.length, excludedNoPrice: excludedNoPrice };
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
var state = {
  fuel: DEFAULT_FUEL, radius: DEFAULT_RADIUS, showFavorites: false,
  coords: null, placeName: "", data: null, dataAt: 0,
  loading: false, error: "", showManual: false, shown: PAGE_SIZE
};
var favorites = [];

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
  if (state.loading) return '<p class="muted">Consultando los precios oficiales del Ministerio…</p>';
  if (state.error) {
    return '<section class="card expiry-alert"><h3>No se pudieron consultar los precios</h3><p>' + esc(state.error) +
      '</p><p class="muted">No se muestra ningún precio para no enseñarte uno inventado o desactualizado.</p>' +
      '<div class="toolbar"><button class="btn primary" data-gas-action="refresh">Reintentar</button></div></section>';
  }
  if (!state.data) return "";
  var stale = isStale(state.data.date);
  var fuel = fuelById(state.fuel);
  return '<p class="muted">Precios del Ministerio (MITERD) del ' + esc(formatApiDate(state.data.date)) +
    (stale ? ' · <strong>Precios de hace más de un día: pueden haber cambiado.</strong>' : "") +
    '</p><p class="muted">Carburante: ' + esc(fuel.label) + " · Radio: " + state.radius + " km · " +
    esc(locationText()) + "</p>";
}
function stationCard(item, rank) {
  var st = item.station;
  var fav = isFav(st.id);
  var cheapest = rank === 0;
  return '<article class="card" style="' + (cheapest ? "border:2px solid var(--accent)" : "") + '">' +
    '<div class="section-head"><div><h3>' + (cheapest ? "🏆 " : "") + esc(st.brand || "Gasolinera") +
    ' <small class="muted">· ' + esc(formatDistance(item.distanceKm)) + "</small></h3>" +
    "<p>" + esc(st.address || "") + (st.locality ? " · " + esc(st.locality) : "") + "</p></div>" +
    '<div style="text-align:right"><strong style="font-size:22px">' + esc(formatPrice(item.price)) + "</strong>" +
    '<br><small class="muted">' + esc(fuelById(state.fuel).label) + "</small></div></div>" +
    (st.schedule ? '<p class="muted">Horario: ' + esc(st.schedule) + "</p>" : "") +
    '<div class="toolbar"><button class="btn ' + (fav ? "primary" : "secondary") + '" data-gas-action="fav" data-station="' + esc(st.id) + '">' +
    (fav ? "★ Favorita" : "☆ Guardar como favorita") + "</button>" +
    '<a class="btn secondary" href="' + esc(mapsUrl(st.lat, st.lon)) + '" target="_blank" rel="noopener">Cómo llegar</a></div></article>';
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
      '<input id="gasPlace" type="text" placeholder="Ejemplo: Málaga" autocomplete="off"></div>' +
      '<div class="toolbar"><button class="btn primary" data-gas-action="search-place">Buscar gasolineras aquí</button></div>' : "") +
    "</section>";
  html += '<section class="card"><div class="form-grid">' +
    '<div class="field"><label for="gasFuel">Carburante</label><select id="gasFuel">' + fuelOptions + "</select></div>" +
    '<div class="field"><label for="gasRadius">Radio de búsqueda</label><select id="gasRadius">' + radiusOptions + "</select></div></div>" +
    '<div class="toolbar"><button class="btn ' + (state.showFavorites ? "primary" : "secondary") + '" data-gas-action="toggle-favorites">★ Solo favoritas</button></div>' +
    statusHtml() + "</section>";
  if (state.data && state.coords) {
    var res = nearestStations(state.data.stations, state.coords.lat, state.coords.lon, state.fuel, state.radius, state.shown);
    var list = state.showFavorites ? res.list.filter(function (it) { return isFav(it.station.id); }) : res.list;
    if (!list.length) {
      html += '<section class="card"><p>' + (state.showFavorites ? "No tienes favoritas con precio para este carburante en este radio." : "No hay gasolineras con precio para este carburante en este radio. Prueba con un radio mayor o con otro carburante.") + "</p></section>";
    } else {
      html += list.map(function (it, i) { return stationCard(it, i); }).join("");
      if (!state.showFavorites && res.total > state.shown) {
        html += '<div class="toolbar"><button class="btn secondary" data-gas-action="more">Ver más (' + (res.total - state.shown) + " restantes)</button></div>";
      }
      if (res.excludedNoPrice) {
        html += '<p class="muted">' + res.excludedNoPrice + " gasolineras en la zona no publican precio para este carburante y no se muestran.</p>";
      }
    }
  }
  html += '<p class="muted">Fuente: Ministerio para la Transición Ecológica y el Reto Demográfico (MITERD), datos abiertos sin clave. Los precios se descargan al abrir el módulo y se guardan solo en este dispositivo durante ' + CACHE_MINUTES + " minutos.</p>";
  rootEl.innerHTML = html;
}
/* Traduce un fallo de descarga a español claro (mismo patrón que
   describeTvFailure en tv.js): los errores crudos del navegador o de
   la red («Failed to fetch», «NetworkError», «HTTP 503»…) se traducen
   a una frase comprensible, sin jerga técnica en inglés. Los mensajes
   propios del módulo ya están en español y se conservan. */
function describeGasFailure(error) {
  var m = String((error && error.message) || "");
  if (!m) return "No se pudo conectar con la fuente de precios. Comprueba la conexión a Internet e inténtalo más tarde.";
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) return "No se pudo conectar con la fuente de precios. Comprueba la conexión a Internet e inténtalo más tarde.";
  if (/abort|timeout|timed out/i.test(m)) return "La descarga tardó demasiado y se canceló. Inténtalo más tarde.";
  var http = /^HTTP (\d+)/.exec(m);
  if (http) return "La fuente de precios respondió con un error (HTTP " + http[1] + "). Inténtalo más tarde.";
  return m;
}
function setError(message) {
  state.loading = false;
  state.error = message;
  render();
}
async function loadData(force) {
  if (!state.coords) { render(); return; }
  if (!force && state.data && (Date.now() - state.dataAt) < CACHE_MINUTES * 60 * 1000) { render(); return; }
  state.loading = true; state.error = ""; render();
  try {
    var fetchFn = api.fetch || (typeof fetch !== "undefined" ? fetch : null);
    var data = await fetchFuelData(fetchFn);
    state.data = data; state.dataAt = Date.now(); state.loading = false; state.error = "";
    render();
  } catch (e) {
    setError(describeGasFailure(e));
  }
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
    loadData(true);
  }, function (err) {
    state.loading = false;
    state.showManual = true;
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
    await loadData(true);
  } catch (e) {
    setError((e && e.message) || "No se pudo buscar esa localidad.");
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
function onChange(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "gasFuel") { state.fuel = fuelById(t.value).id; state.shown = PAGE_SIZE; render(); return; }
  if (t.id === "gasRadius") { state.radius = Number(t.value) || DEFAULT_RADIUS; state.shown = PAGE_SIZE; render(); }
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
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  favorites = Array.isArray(api.favorites) ? api.favorites.slice() : [];
  /* Estado nuevo en cada montaje: sin datos en caché de otra visita. */
  state = {
    fuel: (api.fuel && fuelById(api.fuel).id) || DEFAULT_FUEL, radius: api.radius || DEFAULT_RADIUS,
    showFavorites: false, coords: null, placeName: "", data: null, dataAt: 0,
    loading: false, error: "", showManual: false, shown: PAGE_SIZE
  };
  if (api.coords && Number.isFinite(api.coords.lat) && Number.isFinite(api.coords.lon)) {
    state.coords = { lat: api.coords.lat, lon: api.coords.lon };
    state.placeName = api.placeName || "Tu ubicación actual";
  }
  render();
  if (!rootEl._gasBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl._gasBound = true;
  }
  if (state.coords) loadData(false);
  else if (!api.coords) locate();
}

window.MiDiaGas = Object.freeze({
  VERSION: VERSION,
  API_URL: API_URL,
  FUELS: FUELS,
  RADII: RADII,
  mount: mount,
  parsePrice: parsePrice,
  parseApiDate: parseApiDate,
  normalizeStation: normalizeStation,
  haversineKm: haversineKm,
  nearestStations: nearestStations,
  formatPrice: formatPrice,
  formatDistance: formatDistance,
  formatApiDate: formatApiDate,
  isStale: isStale,
  mapsUrl: mapsUrl,
  fetchFuelData: fetchFuelData,
  geocodePlace: geocodePlace,
  describeGasFailure: describeGasFailure,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { CACHE_MINUTES: CACHE_MINUTES, PAGE_SIZE: PAGE_SIZE, fuelById: fuelById }
});

})();
