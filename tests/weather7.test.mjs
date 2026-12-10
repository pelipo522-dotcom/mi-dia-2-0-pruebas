/* Pruebas del módulo de previsión a 7 días (weather7.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   weather7.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../weather7.js");
const Weather7 = globalThis.window.MiDiaWeather7;

/* Respuesta ficticia de Open-Meteo: 7 días (vie 11 – jue 17 dic 2026),
   con los mismos campos que pide fetchForecast en app.js. */
const API_FIXTURE = {
  latitude: 36.72, longitude: -4.42, timezone: "Europe/Madrid",
  current: { temperature_2m: 19, weather_code: 1 },
  daily: {
    time: ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"],
    weather_code: [0, 1, 2, 3, 61, 71, 95],
    temperature_2m_max: [23.4, 22, 21.6, 19, 17.2, 12, 15.8],
    temperature_2m_min: [14.1, 13, 12.5, 11, 10.4, 4, 9]
  }
};

const EXPECTED = [
  { date: "2026-12-11", max: 23, min: 14, code: 0, label: "Despejado" },
  { date: "2026-12-12", max: 22, min: 13, code: 1, label: "Mayormente despejado" },
  { date: "2026-12-13", max: 22, min: 13, code: 2, label: "Parcialmente nuboso" },
  { date: "2026-12-14", max: 19, min: 11, code: 3, label: "Nublado" },
  { date: "2026-12-15", max: 17, min: 10, code: 61, label: "Lluvia débil" },
  { date: "2026-12-16", max: 12, min: 4, code: 71, label: "Nieve débil" },
  { date: "2026-12-17", max: 16, min: 9, code: 95, label: "Tormenta" }
];

test("expone el contrato de integración", () => {
  assert.equal(Weather7.VERSION, 1);
  assert.equal(Weather7.FORECAST_DAYS, 7);
  assert.equal(typeof Weather7.parseDailyForecast, "function");
  assert.equal(typeof Weather7.forecastStripHtml, "function");
});

test("parseDailyForecast devuelve los 7 días con máxima, mínima, código y etiqueta", () => {
  assert.deepEqual(Weather7.parseDailyForecast(API_FIXTURE), EXPECTED);
});

test("parseDailyForecast acepta el objeto daily directamente", () => {
  assert.deepEqual(Weather7.parseDailyForecast(API_FIXTURE.daily), EXPECTED);
});

test("parseDailyForecast redondea las temperaturas a enteros", () => {
  const days = Weather7.parseDailyForecast({
    daily: {
      time: ["2026-12-11"],
      weather_code: [0],
      temperature_2m_max: [23.6],
      temperature_2m_min: [14.4]
    }
  });
  assert.equal(days[0].max, 24);
  assert.equal(days[0].min, 14);
});

test("parseDailyForecast nunca devuelve más de 7 días", () => {
  const daily = {
    time: ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"],
    weather_code: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    temperature_2m_max: [20, 20, 20, 20, 20, 20, 20, 20, 20],
    temperature_2m_min: [10, 10, 10, 10, 10, 10, 10, 10, 10]
  };
  assert.equal(Weather7.parseDailyForecast({ daily }).length, 7);
  assert.equal(Weather7.parseDailyForecast({ daily })[6].date, "2026-12-17");
});

test("parseDailyForecast tolera series más cortas y valores ausentes sin lanzar", () => {
  const days = Weather7.parseDailyForecast({
    daily: {
      time: ["2026-12-11", "2026-12-12", "2026-12-13"],
      weather_code: [0],
      temperature_2m_max: [23, null],
      temperature_2m_min: []
    }
  });
  assert.equal(days.length, 3);
  assert.deepEqual(days[0], { date: "2026-12-11", max: 23, min: null, code: 0, label: "Despejado" });
  assert.deepEqual(days[1], { date: "2026-12-12", max: null, min: null, code: null, label: "Tiempo variable" });
  assert.deepEqual(days[2], { date: "2026-12-13", max: null, min: null, code: null, label: "Tiempo variable" });
});

test("parseDailyForecast salta los días sin fecha válida y no lanza con entradas no válidas", () => {
  assert.deepEqual(Weather7.parseDailyForecast(null), []);
  assert.deepEqual(Weather7.parseDailyForecast(undefined), []);
  assert.deepEqual(Weather7.parseDailyForecast("no es una respuesta"), []);
  assert.deepEqual(Weather7.parseDailyForecast({}), []);
  assert.deepEqual(Weather7.parseDailyForecast({ daily: {} }), []);
  const days = Weather7.parseDailyForecast({
    daily: { time: ["2026-12-11", "fecha rota", "2026-12-13"], weather_code: [0, 1, 2], temperature_2m_max: [20, 21, 22], temperature_2m_min: [10, 11, 12] }
  });
  assert.deepEqual(days.map((d) => d.date), ["2026-12-11", "2026-12-13"]);
});

test("parseDailyForecast acepta 'weathercode' como alias de 'weather_code'", () => {
  const days = Weather7.parseDailyForecast({
    daily: { time: ["2026-12-11"], weathercode: [63], temperature_2m_max: [18], temperature_2m_min: [9] }
  });
  assert.equal(days[0].code, 63);
  assert.equal(days[0].label, "Lluvia");
});

test("parseDailyForecast usa las etiquetas que se le pasan (las de la app)", () => {
  const custom = { 0: "Solazo", 61: "Agua" };
  const days = Weather7.parseDailyForecast(API_FIXTURE, custom);
  assert.equal(days[0].label, "Solazo");
  assert.equal(days[4].label, "Agua");
  assert.equal(days[1].label, "Tiempo variable"); /* código sin etiqueta en el mapa pasado */
});

test("labelForCode y symbolForCode cubren todos los códigos de la app", () => {
  const labels = Weather7._test.WEATHER_LABELS;
  for (const code of Object.keys(labels)) {
    assert.notEqual(Weather7._test.labelForCode(Number(code)), "Tiempo variable");
    assert.notEqual(Weather7._test.symbolForCode(Number(code)), "");
  }
  assert.equal(Weather7._test.labelForCode(999), "Tiempo variable");
  assert.equal(Weather7._test.labelForCode(null), "Tiempo variable");
  assert.equal(Weather7._test.symbolForCode(0), "☀️");
  assert.equal(Weather7._test.symbolForCode(95), "⛈️");
  assert.equal(Weather7._test.symbolForCode(999), "☁️");
});

test("dayName devuelve el día en es-ES con mayúscula inicial", () => {
  assert.equal(Weather7._test.dayName("2026-12-11"), "Vie");
  assert.equal(Weather7._test.dayName("2026-12-12"), "Sáb");
  assert.equal(Weather7._test.dayName("2026-12-13"), "Dom");
  assert.equal(Weather7._test.dayName("2026-12-14"), "Lun");
  assert.equal(Weather7._test.dayName("fecha rota"), "");
});

test("forecastStripHtml pinta los 7 días con nombre, símbolo, etiqueta y máxima/mínima", () => {
  const days = Weather7.parseDailyForecast(API_FIXTURE);
  const html = Weather7.forecastStripHtml(days);
  assert.equal((html.match(/class="weather-day"/g) || []).length, 7);
  assert.match(html, /Vie/);
  assert.match(html, /Sáb/);
  assert.match(html, /Dom/);
  assert.match(html, /Lun/);
  assert.match(html, /☀️/);
  assert.match(html, /⛈️/);
  assert.match(html, /Despejado/);
  assert.match(html, /Tormenta/);
  assert.match(html, /23° \/ 14°/);
  assert.match(html, /16° \/ 9°/);
  assert.doesNotMatch(html, /weather-forecast/); /* el envoltorio lo pone renderWeather en app.js */
});

test("forecastStripHtml usa los helpers de la app (esc y labels) cuando se pasan", () => {
  const days = [{ date: "2026-12-11", max: 23, min: 14, code: 0, label: "" }];
  const html = Weather7.forecastStripHtml(days, { esc: (s) => "[" + s + "]", labels: { 0: "Solazo" } });
  assert.match(html, /\[Vie\]/);
  assert.match(html, /\[Solazo\]/);
  assert.match(html, /\[☀️\]/);
});

test("forecastStripHtml muestra '—' cuando falta una temperatura y escapa el texto", () => {
  const days = [
    { date: "2026-12-11", max: null, min: null, code: null, label: "Tiempo variable" },
    { date: "2026-12-12", max: 20, min: 10, code: 3, label: "<script>alert(1)</script>" }
  ];
  const html = Weather7.forecastStripHtml(days);
  assert.match(html, /— \/ —/);
  assert.match(html, /20° \/ 10°/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test("forecastStripHtml con días vacíos o no válidos devuelve cadena vacía", () => {
  assert.equal(Weather7.forecastStripHtml([]), "");
  assert.equal(Weather7.forecastStripHtml(null), "");
  assert.equal(Weather7.forecastStripHtml(undefined), "");
  assert.equal(Weather7.forecastStripHtml([{ date: "fecha rota", max: 20, min: 10, code: 0, label: "Despejado" }]), "");
});

test("el módulo es local: no usa fetch ni confirm()/prompt()/alert() nativos", async () => {
  const src = await readFile(new URL("../weather7.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /window\.prompt\s*\(/);
  assert.doesNotMatch(src, /window\.alert\s*\(/);
  assert.match(src, /LOPD/);
});
