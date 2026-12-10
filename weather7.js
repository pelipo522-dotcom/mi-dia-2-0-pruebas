/* Mi Día 2.0 — Previsión del tiempo a 7 días.
   Pinta la tira de los 7 días siguientes en el widget del tiempo de Inicio,
   usando la misma fuente que ya usa la app (Open-Meteo) y el mismo mapeo
   código → etiqueta de app.js (weatherLabels). La app ya pide el bloque
   "daily" de Open-Meteo en fetchForecast; este módulo solo interpreta esa
   respuesta y pinta la tira. No hace peticiones de red propias.
   Privacidad (LOPD): todo se guarda cifrado en este dispositivo (IndexedDB,
   como el resto de módulos) y la ubicación solo se usa en este dispositivo
   para pedir el tiempo a Open-Meteo y no se guarda. No se envía ningún dato
   a ningún servidor más allá de la consulta a Open-Meteo que ya hace la app. */
(function () {
"use strict";

var VERSION = 1;
var FORECAST_DAYS = 7;

/* Etiquetas de los códigos WMO de Open-Meteo. Copia de weatherLabels de
   app.js: la integración pasa las etiquetas de la app (helpers.labels) y
   esta tabla solo es el respaldo si no se pasan. Mantener en sincronía
   con app.js si cambian allí. */
var WEATHER_LABELS = { 0: "Despejado", 1: "Mayormente despejado", 2: "Parcialmente nuboso", 3: "Nublado", 45: "Niebla", 48: "Niebla con escarcha", 51: "Llovizna ligera", 53: "Llovizna", 55: "Llovizna intensa", 61: "Lluvia débil", 63: "Lluvia", 65: "Lluvia fuerte", 71: "Nieve débil", 73: "Nieve", 75: "Nieve intensa", 80: "Chubascos débiles", 81: "Chubascos", 82: "Chubascos fuertes", 95: "Tormenta", 96: "Tormenta con granizo", 99: "Tormenta intensa" };

/* Símbolo por código WMO. La app no tiene un mapeo código → símbolo (solo
   usa ☀/☾ para el tiempo actual), así que este es el único símbolo por
   código del widget; agrupa los códigos por fenómeno, como las etiquetas. */
var WEATHER_SYMBOLS = { 0: "☀️", 1: "🌤️", 2: "⛅", 3: "☁️", 45: "🌫️", 48: "🌫️", 51: "🌦️", 53: "🌦️", 55: "🌦️", 61: "🌧️", 63: "🌧️", 65: "🌧️", 71: "❄️", 73: "❄️", 75: "❄️", 80: "🌧️", 81: "🌧️", 82: "🌧️", 95: "⛈️", 96: "⛈️", 99: "⛈️" };
var FALLBACK_LABEL = "Tiempo variable";
var FALLBACK_SYMBOL = "☁️";

function labelsFor(helpers) {
  var labels = (helpers && helpers.labels) || WEATHER_LABELS;
  return labels;
}

function labelForCode(code, helpers) {
  var labels = labelsFor(helpers);
  var label = (code != null && labels[code]) || labels[String(code)];
  return label || FALLBACK_LABEL;
}

function symbolForCode(code) {
  if (code == null) return FALLBACK_SYMBOL;
  return WEATHER_SYMBOLS[code] || WEATHER_SYMBOLS[String(code)] || FALLBACK_SYMBOL;
}

function numOrNull(value) {
  if (value == null || value === "") return null;
  var n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

/* ---------- Funciones puras ---------- */

/* Interpreta la respuesta "daily" de Open-Meteo y devuelve hasta 7 días:
   [{ date: "2026-12-11", max: 23, min: 14, code: 0, label: "Despejado" }].
   Acepta la respuesta completa de la API (con .daily) o el objeto daily
   directamente. Tolera datos parciales o ausentes sin lanzar: las series
   más cortas que "time" se rellenan con null, los días sin fecha válida se
   saltan y las temperaturas no numéricas quedan en null. El código se lee
   de weather_code (nombre actual de la API) o de weathercode por tolerancia.
   "labels" es opcional: si se pasa, se usa ese mapeo código → etiqueta
   (la app pasa su weatherLabels); si no, el respaldo de este módulo. */
function parseDailyForecast(apiJson, labels) {
  if (!apiJson || typeof apiJson !== "object") return [];
  var daily = apiJson.daily && typeof apiJson.daily === "object" ? apiJson.daily : apiJson;
  var times = Array.isArray(daily.time) ? daily.time : [];
  var maxArr = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  var minArr = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  var codeArr = Array.isArray(daily.weather_code) ? daily.weather_code
    : (Array.isArray(daily.weathercode) ? daily.weathercode : []);
  var helpers = labels ? { labels: labels } : null;
  var out = [];
  var count = Math.min(times.length, FORECAST_DAYS);
  for (var i = 0; i < count; i++) {
    var date = String(times[i] == null ? "" : times[i]).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    var max = numOrNull(maxArr[i]);
    var min = numOrNull(minArr[i]);
    var code = numOrNull(codeArr[i]);
    if (code != null) code = Math.round(code);
    out.push({
      date: date,
      max: max == null ? null : Math.round(max),
      min: min == null ? null : Math.round(min),
      code: code,
      label: labelForCode(code, helpers)
    });
  }
  return out;
}

/* Nombre del día en es-ES ("Vie", "Sáb"…) a partir de una fecha ISO.
   La primera letra va en mayúscula, como el resto de la app. */
function dayName(isoDate) {
  var d = new Date(String(isoDate || "") + "T12:00:00");
  if (isNaN(d.getTime())) return "";
  var name = d.toLocaleDateString("es-ES", { weekday: "short" });
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "";
}

function tempText(value) {
  return value == null ? "—" : String(Math.round(value)) + "°";
}

/* Pinta la tira de 7 días: una tarjeta por día con el nombre del día en
   es-ES, el símbolo del código, la etiqueta y la máxima/mínima.
   Devuelve solo las tarjetas (HTML interior); renderWeather en app.js las
   envuelve en <div class="weather-forecast">, como hace hoy. Devuelve ""
   si no hay ningún día válido. "helpers" es opcional: { esc, labels }.
   "esc" es la función de escape de la app; si no se pasa, se usa la
   interna. "labels" es el mapeo código → etiqueta de la app. */
function forecastStripHtml(days, helpers) {
  var list = Array.isArray(days) ? days : [];
  if (!list.length) return "";
  var esc = (helpers && typeof helpers.esc === "function") ? helpers.esc : escHtml;
  return list.map(function (day) {
    if (!day || typeof day !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(String(day.date || ""))) return "";
    var label = day.label || labelForCode(day.code, helpers);
    return '<div class="weather-day"><b>' + esc(dayName(day.date)) + '</b>' +
      '<span style="font-size:20px;line-height:1" aria-hidden="true">' + esc(symbolForCode(day.code)) + '</span>' +
      '<span>' + esc(label) + '</span>' +
      '<strong>' + tempText(day.max) + ' / ' + tempText(day.min) + '</strong></div>';
  }).join("");
}

window.MiDiaWeather7 = Object.freeze({
  VERSION: VERSION,
  FORECAST_DAYS: FORECAST_DAYS,
  parseDailyForecast: parseDailyForecast,
  forecastStripHtml: forecastStripHtml,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { WEATHER_LABELS: WEATHER_LABELS, WEATHER_SYMBOLS: WEATHER_SYMBOLS, labelForCode: labelForCode, symbolForCode: symbolForCode, dayName: dayName, tempText: tempText }
});

})();
