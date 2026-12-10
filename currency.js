/* Mi Día 2.0 — Conversor de moneda en Viajes.
   Convierte cantidades entre monedas para preparar los gastos de un viaje,
   con los tipos de cambio del día. Fuente principal: exchangerate-api.com
   (v4, sin clave, base EUR). Respaldo: frankfurter.app y open.er-api.com.
   Los últimos tipos buenos se guardan en este dispositivo (a través de
   deps.onRates cuando la app los pasa, o en localStorage como respaldo)
   para que sin conexión se muestren con su fecha o un mensaje claro.
   NUNCA se inventan tipos de cambio: sin tipos guardados y sin conexión,
   el conversor lo dice y no muestra ningún resultado.
   Privacidad (LOPD): los tipos de cambio son datos públicos, no datos
   personales; no se envía ningún dato del usuario a ningún servidor. */
(function () {
"use strict";

var VERSION = 1;

/* Monedas habituales para viajar. La lista es fija y pública. */
var CURRENCIES = [
  { code: "EUR", name: "Euro" },
  { code: "USD", name: "Dólar estadounidense" },
  { code: "GBP", name: "Libra esterlina" },
  { code: "CHF", name: "Franco suizo" },
  { code: "JPY", name: "Yen japonés" },
  { code: "CAD", name: "Dólar canadiense" },
  { code: "AUD", name: "Dólar australiano" },
  { code: "MXN", name: "Peso mexicano" },
  { code: "BRL", name: "Real brasileño" },
  { code: "SEK", name: "Corona sueca" },
  { code: "NOK", name: "Corona noruega" },
  { code: "DKK", name: "Corona danesa" },
  { code: "PLN", name: "Zloty polaco" },
  { code: "CZK", name: "Corona checa" },
  { code: "CNY", name: "Yuan chino" },
  { code: "KRW", name: "Won surcoreano" },
  { code: "INR", name: "Rupia india" },
  { code: "TRY", name: "Lira turca" }
];
var CURRENCY_CODES = CURRENCIES.map(function (c) { return c.code; });

var PRIMARY_URL = "https://api.exchangerate-api.com/v4/latest/EUR";
var FALLBACK_URLS = [
  "https://api.frankfurter.app/latest?from=EUR",
  "https://open.er-api.com/v6/latest/EUR"
];
var FETCH_TIMEOUT_MS = 8000;
var STORAGE_KEY = "mi-dia-currency-rates-v1";

/* ---------- Funciones puras ---------- */

/* ¿Es una moneda de la lista? */
function isCurrency(code) {
  return typeof code === "string" && CURRENCY_CODES.indexOf(code.toUpperCase()) >= 0;
}

/* Conversión pura entre dos monedas con tipos relativos a EUR.
   Misma moneda = mismo importe. Devuelve null si falta algún dato
   (importe no válido, moneda desconocida o tipo ausente o no válido).
   Nunca inventa un tipo: sin tipo, no hay resultado. */
function convert(amount, from, to, rates) {
  var value = Number(amount);
  if (!Number.isFinite(value)) return null;
  if (typeof from !== "string" || typeof to !== "string") return null;
  var f = from.toUpperCase(), t = to.toUpperCase();
  if (!isCurrency(f) || !isCurrency(t)) return null;
  if (f === t) return value;
  var r = rates && typeof rates === "object" ? rates : {};
  var rateFrom = Number(r[f]);
  var rateTo = Number(r[t]);
  if (!Number.isFinite(rateFrom) || rateFrom <= 0) return null;
  if (!Number.isFinite(rateTo) || rateTo <= 0) return null;
  return value * (rateTo / rateFrom);
}

/* Formatea una cantidad en una moneda con formato es-ES. */
function formatMoney(value, code) {
  var n = Number(value);
  if (!Number.isFinite(n)) return "";
  try {
    return n.toLocaleString("es-ES", { style: "currency", currency: code, maximumFractionDigits: 2 });
  } catch (e) {
    return n.toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " " + code;
  }
}

/* Texto del resultado: "100,00 € = 108,42 US$" o "" si no se puede convertir. */
function formatConverted(amount, from, result, to) {
  if (result == null || !Number.isFinite(Number(result))) return "";
  return formatMoney(amount, from) + " = " + formatMoney(result, to);
}

/* Normaliza la respuesta de cualquiera de las tres fuentes a
   { base: "EUR", date: "AAAA-MM-DD", rates: { EUR: 1, USD: ... } }.
   Acepta exchangerate-api v4 ({base, date, rates}), frankfurter
   ({base, date, rates}) y open.er-api v6 ({base_code, time_last_update_utc,
   rates}). Devuelve null si la respuesta no trae tipos válidos en EUR. */
function parseRates(payload) {
  if (!payload || typeof payload !== "object") return null;
  var rates = payload.rates;
  if (!rates || typeof rates !== "object") return null;
  var base = payload.base || payload.base_code || "";
  if (String(base).toUpperCase() !== "EUR") return null;
  var clean = {};
  var count = 0;
  Object.keys(rates).forEach(function (code) {
    var v = Number(rates[code]);
    if (typeof code === "string" && Number.isFinite(v) && v > 0) {
      clean[code.toUpperCase()] = v;
      count++;
    }
  });
  if (!clean.EUR) clean.EUR = 1;
  if (count < 2) return null; /* solo EUR no sirve para convertir */
  var date = "";
  if (typeof payload.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    date = payload.date;
  } else if (typeof payload.time_last_update_utc === "string") {
    var d = new Date(payload.time_last_update_utc);
    if (!isNaN(d.getTime())) date = d.toISOString().slice(0, 10);
  }
  return { base: "EUR", date: date, rates: clean };
}

/* Fecha de los tipos en formato legible es-ES ("10 de diciembre de 2026"). */
function ratesDateText(dateIso) {
  if (!dateIso) return "";
  var parts = String(dateIso).split("-");
  if (parts.length !== 3) return String(dateIso);
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return String(dateIso);
  try {
    return d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
  } catch (e) {
    return String(dateIso);
  }
}

/* ¿Los tipos son de hoy? Sirve para avisar de que están desactualizados. */
function isRatesFromToday(dateIso, todayIso) {
  return !!dateIso && String(dateIso).slice(0, 10) === String(todayIso || "").slice(0, 10);
}

/* ---------- Estado y persistencia ---------- */
var api = {};
var rootEl = null;
var state = {
  amount: "100",
  from: "EUR",
  to: "USD",
  rates: null,        /* { base, date, rates } o null */
  status: "loading",  /* loading | live | cached | none */
  error: ""
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea */ } }
}
function todayIso() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function fetchFn() {
  if (api.fetchFn) return api.fetchFn;
  if (typeof fetch === "function") return fetch;
  return null;
}
function storage() {
  if (api.storage) return api.storage;
  try {
    if (typeof localStorage !== "undefined" && localStorage) return localStorage;
  } catch (e) { /* almacenamiento no disponible */ }
  return null;
}

function saveRates(bundle) {
  state.rates = bundle;
  if (api.onRates) {
    try {
      var p = api.onRates(bundle);
      if (p && typeof p.catch === "function") p.catch(function () { /* guardar es secundario */ });
    } catch (e) { /* guardar es secundario */ }
  }
  var st = storage();
  if (st) {
    try { st.setItem(STORAGE_KEY, JSON.stringify(bundle)); } catch (e) { /* sin espacio o bloqueado */ }
  }
}

function loadSavedRates() {
  if (api.savedRates && api.savedRates.rates) return api.savedRates;
  var st = storage();
  if (!st) return null;
  try {
    var raw = st.getItem(STORAGE_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    return parsed && parsed.rates ? parsed : null;
  } catch (e) {
    return null;
  }
}

/* Pide los tipos a la fuente principal y, si falla, a los respaldos.
   Con timeout de 8 s por intento. Devuelve el bundle normalizado o null. */
async function fetchRates() {
  var doFetch = fetchFn();
  if (!doFetch) return null;
  var urls = [PRIMARY_URL].concat(FALLBACK_URLS);
  for (var i = 0; i < urls.length; i++) {
    try {
      var controller = null;
      var options = {};
      if (typeof AbortController !== "undefined") {
        controller = new AbortController();
        options.signal = controller.signal;
        setTimeout(function () { try { controller.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS);
      }
      var res = await doFetch(urls[i], options);
      if (!res || !res.ok) continue;
      var payload = await res.json();
      var bundle = parseRates(payload);
      if (bundle) return bundle;
    } catch (e) {
      /* intento fallido: se prueba la siguiente fuente */
    }
  }
  return null;
}

async function refreshRates() {
  var fresh = await fetchRates();
  if (fresh) {
    saveRates(fresh);
    state.status = "live";
    state.error = "";
  } else if (state.rates) {
    state.status = "cached";
    state.error = "";
  } else {
    state.status = "none";
    state.error = "Sin conexión y sin tipos guardados.";
  }
  render();
}

/* ---------- Interfaz ---------- */
function currencyOptions(selected) {
  return CURRENCIES.map(function (c) {
    return "<option value=\"" + esc(c.code) + "\"" + (c.code === selected ? " selected" : "") + ">" +
      esc(c.code + " — " + c.name) + "</option>";
  }).join("");
}

function statusHtml() {
  if (state.status === "loading") {
    return "<p class=\"muted\" id=\"currencyStatus\" aria-live=\"polite\">Consultando los tipos de cambio del día…</p>";
  }
  if (state.status === "live" && state.rates) {
    var fresh = isRatesFromToday(state.rates.date, todayIso());
    var label = state.rates.date ? "Tipos del " + esc(ratesDateText(state.rates.date)) : "Tipos actualizados ahora";
    return "<p class=\"muted\" id=\"currencyStatus\" aria-live=\"polite\">" + label +
      (fresh ? "" : " (no son de hoy)") + " · Fuente: exchangerate-api.com</p>";
  }
  if (state.status === "cached" && state.rates) {
    return "<p class=\"muted\" id=\"currencyStatus\" aria-live=\"polite\">Sin conexión: usando los últimos tipos guardados, del " +
      esc(state.rates.date ? ratesDateText(state.rates.date) : "día guardado") +
      ". Pueden estar desactualizados.</p>";
  }
  return "<p class=\"muted\" id=\"currencyStatus\" aria-live=\"polite\">Sin conexión y sin tipos guardados: no se puede convertir. " +
    "Conéctate a internet una vez para descargar los tipos de cambio.</p>";
}

function resultHtml() {
  if (!state.rates) return "";
  var result = convert(state.amount, state.from, state.to, state.rates.rates);
  if (result == null) {
    return "<p class=\"muted\" id=\"currencyResult\" aria-live=\"polite\">No se puede convertir con esos datos: revisa la cantidad y las monedas.</p>";
  }
  return "<p class=\"currency-result\" id=\"currencyResult\" aria-live=\"polite\"><strong>" +
    esc(formatConverted(state.amount, state.from, result, state.to)) + "</strong></p>";
}

function render() {
  if (!rootEl) return;
  var html = "";
  html += "<section class=\"card currency-card\"><h3>💱 Conversor de moneda</h3>" +
    "<p class=\"muted\">Convierte cantidades entre monedas para tus viajes, con los tipos de cambio del día.</p>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"currencyAmount\">Cantidad</label>" +
    "<input id=\"currencyAmount\" type=\"number\" min=\"0\" step=\"0.01\" inputmode=\"decimal\" value=\"" + esc(state.amount) + "\" placeholder=\"Ejemplo: 100\"></div>" +
    "<div class=\"field\"><label for=\"currencyFrom\">De</label>" +
    "<select id=\"currencyFrom\">" + currencyOptions(state.from) + "</select></div>" +
    "<div class=\"field\"><label for=\"currencyTo\">A</label>" +
    "<select id=\"currencyTo\">" + currencyOptions(state.to) + "</select></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn secondary\" data-currency-action=\"swap\" aria-label=\"Intercambiar las monedas\">⇄ Intercambiar</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-currency-action=\"refresh\">Actualizar tipos</button></div>" +
    resultHtml() +
    statusHtml() +
    "<p class=\"muted\">Los tipos se descargan al abrir el conversor y se guardan en este dispositivo para usarlos sin conexión. " +
    "Si no hay tipos guardados y no hay conexión, el conversor no inventa ningún tipo: avisa y no muestra resultado.</p>" +
    "</section>";
  rootEl.innerHTML = html;
}

/* ---------- Eventos ---------- */
function onInput(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "currencyAmount") { state.amount = t.value; render(); }
}
function onChange(e) {
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "currencyFrom") { state.from = t.value; render(); return; }
  if (t.id === "currencyTo") { state.to = t.value; render(); }
}
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-currency-action]") : null;
  if (!t) return;
  var action = t.getAttribute("data-currency-action");
  if (action === "swap") {
    var tmp = state.from;
    state.from = state.to;
    state.to = tmp;
    render();
    return;
  }
  if (action === "refresh") {
    state.status = "loading";
    render();
    refreshRates();
  }
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("currency-root");
  state.amount = "100";
  state.from = "EUR";
  state.to = "USD";
  state.rates = loadSavedRates();
  state.status = "loading";
  state.error = "";
  if (!rootEl._currencyBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._currencyBound = true;
  }
  render();
  refreshRates();
}

window.MiDiaCurrency = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  convert: convert,
  formatConverted: formatConverted,
  parseRates: parseRates,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: {
    CURRENCIES: CURRENCIES,
    CURRENCY_CODES: CURRENCY_CODES,
    PRIMARY_URL: PRIMARY_URL,
    FALLBACK_URLS: FALLBACK_URLS,
    FETCH_TIMEOUT_MS: FETCH_TIMEOUT_MS,
    STORAGE_KEY: STORAGE_KEY,
    isCurrency: isCurrency,
    formatMoney: formatMoney,
    ratesDateText: ratesDateText,
    isRatesFromToday: isRatesFromToday
  }
});

})();
