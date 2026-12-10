/* Pruebas del conversor de moneda en Viajes (currency.js).
   Solo datos ficticios. Nunca se llama a la API real desde los tests:
   las respuestas de red se simulan con un fetch ficticio inyectado
   en deps.fetchFn. currency.js es un script clásico, así que se carga
   con import dinámico después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../currency.js");
const Currency = globalThis.window.MiDiaCurrency;

/* Tipos ficticios de ejemplo (base EUR). No son tipos reales. */
const RATES = {
  EUR: 1, USD: 1.08, GBP: 0.83, CHF: 0.93, JPY: 175, CAD: 1.55,
  AUD: 1.65, MXN: 21.5, BRL: 6.2, SEK: 11.27, NOK: 10.65, DKK: 7.47,
  PLN: 4.46, CZK: 24.47, CNY: 7.24, KRW: 1435, INR: 100.7, TRY: 40.1
};

const FIXTURE_V4 = {
  provider: "https://www.exchangerate-api.com",
  base: "EUR", date: "2026-12-10",
  rates: { EUR: 1, USD: 1.08, GBP: 0.83, JPY: 175 }
};
const FIXTURE_FRANKFURTER = {
  amount: 1.0, base: "EUR", date: "2026-12-10",
  rates: { USD: 1.08, GBP: 0.83, JPY: 175 }
};
const FIXTURE_V6 = {
  result: "success", base_code: "EUR",
  time_last_update_utc: "Thu, 10 Dec 2026 00:02:32 +0000",
  rates: { EUR: 1, USD: 1.08, GBP: 0.83, JPY: 175 }
};

/* Raíz falsa mínima para probar mount sin navegador. */
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    _handlers: handlers
  };
}
function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(k) { return k in store ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    _store: store
  };
}
function fakeFetchOk(payload) {
  return async () => ({ ok: true, json: async () => payload });
}
function fakeFetchFail() {
  return async () => { throw new Error("sin red (ficticio)"); };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("expone el contrato de integración", () => {
  assert.equal(Currency.VERSION, 1);
  assert.equal(typeof Currency.mount, "function");
  assert.equal(typeof Currency.convert, "function");
  assert.equal(typeof Currency.formatConverted, "function");
  assert.equal(typeof Currency.parseRates, "function");
});

test("convert: misma moneda devuelve el mismo importe", () => {
  assert.equal(Currency.convert(100, "EUR", "EUR", RATES), 100);
  assert.equal(Currency.convert(42.5, "USD", "USD", RATES), 42.5);
  assert.equal(Currency.convert(0, "JPY", "JPY", RATES), 0);
});

test("convert: EUR a USD con tipos ficticios", () => {
  /* 100 EUR * (1,08 / 1) = 108 USD */
  assert.equal(Currency.convert(100, "EUR", "USD", RATES), 108);
});

test("convert: entre dos monedas no EUR usa el cruce por EUR", () => {
  /* 100 USD = 100 / 1,08 EUR; en GBP: * 0,83 = 76,8518… */
  const out = Currency.convert(100, "USD", "GBP", RATES);
  assert.ok(Math.abs(out - 76.85185185185185) < 1e-9);
});

test("convert: JPY a EUR con tipos ficticios", () => {
  /* 17500 JPY / 175 = 100 EUR */
  assert.equal(Currency.convert(17500, "JPY", "EUR", RATES), 100);
});

test("convert: devuelve null sin inventar tipos cuando falta un dato", () => {
  assert.equal(Currency.convert(100, "EUR", "USD", {}), null);
  assert.equal(Currency.convert(100, "EUR", "USD", { EUR: 1 }), null);
  assert.equal(Currency.convert(100, "EUR", "XXX", RATES), null);
  assert.equal(Currency.convert(100, "EUR", "USD", null), null);
  assert.equal(Currency.convert("mucho", "EUR", "USD", RATES), null);
  assert.equal(Currency.convert(NaN, "EUR", "USD", RATES), null);
  assert.equal(Currency.convert(100, "EUR", "USD", { EUR: 1, USD: 0 }), null);
  assert.equal(Currency.convert(100, "EUR", "USD", { EUR: 1, USD: -2 }), null);
});

test("convert: acepta cantidades como texto numérico", () => {
  assert.equal(Currency.convert("100", "EUR", "USD", RATES), 108);
});

test("formatConverted muestra el resultado en formato es-ES", () => {
  const out = Currency.formatConverted(100, "EUR", 108, "USD");
  assert.match(out, /100,00/);
  assert.match(out, /108,00/);
  assert.match(out, /€/);
  assert.match(out, /=/);
});

test("formatConverted devuelve cadena vacía sin resultado", () => {
  assert.equal(Currency.formatConverted(100, "EUR", null, "USD"), "");
  assert.equal(Currency.formatConverted(100, "EUR", NaN, "USD"), "");
});

test("formatMoney formatea cada moneda en es-ES", () => {
  assert.match(Currency._test.formatMoney(100, "EUR"), /100,00/);
  assert.match(Currency._test.formatMoney(100, "EUR"), /€/);
  assert.match(Currency._test.formatMoney(17500, "JPY"), /17\.500/);
  assert.equal(Currency._test.formatMoney(NaN, "EUR"), "");
});

test("parseRates normaliza la respuesta v4 de exchangerate-api", () => {
  const out = Currency.parseRates(FIXTURE_V4);
  assert.equal(out.base, "EUR");
  assert.equal(out.date, "2026-12-10");
  assert.equal(out.rates.USD, 1.08);
  assert.equal(out.rates.EUR, 1);
});

test("parseRates normaliza la respuesta de frankfurter", () => {
  const out = Currency.parseRates(FIXTURE_FRANKFURTER);
  assert.equal(out.base, "EUR");
  assert.equal(out.date, "2026-12-10");
  assert.equal(out.rates.EUR, 1); /* frankfurter no trae EUR: se añade */
  assert.equal(out.rates.GBP, 0.83);
});

test("parseRates normaliza la respuesta v6 de open.er-api", () => {
  const out = Currency.parseRates(FIXTURE_V6);
  assert.equal(out.base, "EUR");
  assert.equal(out.date, "2026-12-10");
  assert.equal(out.rates.JPY, 175);
});

test("parseRates rechaza respuestas sin tipos útiles", () => {
  assert.equal(Currency.parseRates(null), null);
  assert.equal(Currency.parseRates({}), null);
  assert.equal(Currency.parseRates({ base: "EUR", date: "2026-12-10", rates: {} }), null);
  assert.equal(Currency.parseRates({ base: "EUR", date: "2026-12-10", rates: { EUR: 1 } }), null);
  assert.equal(Currency.parseRates({ base: "USD", date: "2026-12-10", rates: { USD: 1, EUR: 0.92 } }), null);
  assert.equal(Currency.parseRates({ base: "EUR", date: "2026-12-10", rates: { EUR: 1, USD: "no-numero" } }), null);
});

test("isCurrency reconoce las monedas de la lista", () => {
  assert.equal(Currency._test.isCurrency("EUR"), true);
  assert.equal(Currency._test.isCurrency("usd"), true);
  assert.equal(Currency._test.isCurrency("JPY"), true);
  assert.equal(Currency._test.isCurrency("XXX"), false);
  assert.equal(Currency._test.isCurrency(""), false);
  assert.equal(Currency._test.isCurrency(null), false);
  assert.ok(Currency._test.CURRENCY_CODES.length >= 10);
  for (const code of ["EUR", "USD", "GBP", "CHF", "JPY"]) {
    assert.ok(Currency._test.CURRENCY_CODES.includes(code), "falta " + code);
  }
});

test("ratesDateText e isRatesFromToday", () => {
  assert.equal(Currency._test.ratesDateText("2026-12-10"), "10 de diciembre de 2026");
  assert.equal(Currency._test.ratesDateText(""), "");
  assert.equal(Currency._test.isRatesFromToday("2026-12-10", "2026-12-10"), true);
  assert.equal(Currency._test.isRatesFromToday("2026-12-09", "2026-12-10"), false);
  assert.equal(Currency._test.isRatesFromToday("", "2026-12-10"), false);
});

test("mount renderiza la UI completa con fetch ficticio", async () => {
  const root = fakeRoot();
  Currency.mount(root, { fetchFn: fakeFetchOk(FIXTURE_V4), storage: fakeStorage() });
  assert.match(root.innerHTML, /currencyAmount/);
  assert.match(root.innerHTML, /currencyFrom/);
  assert.match(root.innerHTML, /currencyTo/);
  assert.match(root.innerHTML, /Intercambiar/);
  assert.match(root.innerHTML, /Actualizar tipos/);
  assert.match(root.innerHTML, /EUR/);
  assert.match(root.innerHTML, /USD/);
  assert.match(root.innerHTML, /GBP/);
  assert.match(root.innerHTML, /CHF/);
  assert.match(root.innerHTML, /JPY/);
  assert.match(root.innerHTML, /Consultando los tipos/);
  await tick(); await tick(); await tick();
  /* Tras el fetch ficticio: tipos en vivo con su fecha y resultado. */
  assert.match(root.innerHTML, /Tipos del 10 de diciembre de 2026/);
  assert.match(root.innerHTML, /100,00/);
  assert.match(root.innerHTML, /108,00/);
});

test("mount guarda los tipos buenos para usarlos sin conexión", async () => {
  const storage = fakeStorage();
  const root = fakeRoot();
  Currency.mount(root, { fetchFn: fakeFetchOk(FIXTURE_V4), storage });
  await tick(); await tick(); await tick();
  const saved = JSON.parse(storage.getItem(Currency._test.STORAGE_KEY));
  assert.equal(saved.base, "EUR");
  assert.equal(saved.date, "2026-12-10");
  assert.equal(saved.rates.USD, 1.08);
});

test("mount sin conexión usa los tipos guardados y muestra su fecha", async () => {
  const saved = { base: "EUR", date: "2026-12-09", rates: { EUR: 1, USD: 1.08, GBP: 0.83 } };
  const root = fakeRoot();
  Currency.mount(root, { fetchFn: fakeFetchFail(), savedRates: saved, storage: fakeStorage() });
  await tick(); await tick(); await tick();
  assert.match(root.innerHTML, /Sin conexión: usando los últimos tipos guardados/);
  assert.match(root.innerHTML, /9 de diciembre de 2026/);
  assert.match(root.innerHTML, /108,00/); /* el resultado sigue calculándose */
});

test("mount sin conexión y sin tipos guardados no inventa ningún tipo", async () => {
  const root = fakeRoot();
  Currency.mount(root, { fetchFn: fakeFetchFail(), storage: fakeStorage() });
  await tick(); await tick(); await tick();
  assert.match(root.innerHTML, /Sin conexión y sin tipos guardados/);
  assert.doesNotMatch(root.innerHTML, /currencyResult/);
});

test("mount prueba el respaldo si la fuente principal falla", async () => {
  let calls = 0;
  const fetchFn = async (url) => {
    calls++;
    if (calls === 1) throw new Error("principal caída (ficticio)");
    return { ok: true, json: async () => FIXTURE_FRANKFURTER };
  };
  const root = fakeRoot();
  Currency.mount(root, { fetchFn, storage: fakeStorage() });
  await tick(); await tick(); await tick();
  assert.equal(calls, 2);
  assert.match(root.innerHTML, /Tipos del 10 de diciembre de 2026/);
});

test("el módulo es local y no usa diálogos nativos", async () => {
  const src = await readFile(new URL("../currency.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bconfirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /exchangerate-api\.com\/v4\/latest\/EUR/);
  assert.match(src, /frankfurter\.app\/latest\?from=EUR/);
  assert.match(src, /open\.er-api\.com\/v6\/latest\/EUR/);
  assert.match(src, /NUNCA se inventan tipos|no inventa ningún tipo/);
});
