/* Polish 107 · Gasolineras: la fuente oficial cambió de dominio en
   2026 (sedeaplicaciones.minetur.gob.es -> energia.serviciosmin.gob.es)
   y el módulo seguía pidiendo el antiguo; además la ubicación y la
   recarga podían parecer muertas en el iPhone (sin estado visible,
   botón de actualizar sin ubicación que no hacía nada, mapa sin
   posición si la fuente caía). Solo datos ficticios: estaciones
   inventadas con el formato real observado de la API del MITERD
   (campos con acentos, precios y coordenadas como texto con coma
   decimal, Fecha «DD/MM/AAAA HH:MM:SS») alrededor de un centro
   redondeado de Marbella (36.51, -4.88), sin ubicación de nadie. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../gas.js");
const G = globalThis.window.MiDiaGas;
const source = await readFile(new URL("../gas.js", import.meta.url), "utf8");

const CENTRO = { lat: 36.51, lon: -4.88 };
const FIXTURE = {
  Fecha: "19/12/2026 05:20:06",
  ListaEESSPrecio: [
    { IDEESS: "9001", "C.P.": "29600", "Dirección": "Calle Ficticia 1", Horario: "L-D: 24H",
      Latitud: "36,5120", Localidad: "Marbella", "Longitud (WGS84)": "-4,8820",
      Margen: "D", Municipio: "Marbella", "Precio Gasoleo A": "1,389",
      "Precio Gasoleo B": "", "Precio Gasoleo Premium": "1,459",
      "Precio Gasolina 95 E5": "1,459", "Precio Gasolina 95 E5 Premium": "1,519",
      "Precio Gasolina 98 E5": "1,559", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA CENTRO", "Tipo Venta": "P" },
    { IDEESS: "9002", "C.P.": "29600", "Dirección": "Calle Ficticia 2", Horario: "L-D: 06:00-23:00",
      Latitud: "36,5050", Localidad: "Marbella", "Longitud (WGS84)": "-4,8750",
      Margen: "I", Municipio: "Marbella", "Precio Gasoleo A": "1,359",
      "Precio Gasoleo B": "1,179", "Precio Gasoleo Premium": "1,429",
      "Precio Gasolina 95 E5": "1,419", "Precio Gasolina 95 E5 Premium": "",
      "Precio Gasolina 98 E5": "1,529", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA BARATA", "Tipo Venta": "P" },
    { IDEESS: "9003", "C.P.": "29600", "Dirección": "Calle Ficticia 3", Horario: "L-D: 07:00-22:00",
      Latitud: "36,5150", Localidad: "Marbella", "Longitud (WGS84)": "-4,8900",
      Margen: "D", Municipio: "Marbella", "Precio Gasoleo A": "",
      "Precio Gasoleo B": "", "Precio Gasoleo Premium": "",
      "Precio Gasolina 95 E5": "", "Precio Gasolina 95 E5 Premium": "",
      "Precio Gasolina 98 E5": "1,599", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA SIN 95", "Tipo Venta": "P" }
  ]
};
const okFetch = async () => ({ ok: true, status: 200, json: async () => FIXTURE });
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 10));

function fakeRoot() {
  const els = {};
  function elFor(id) {
    if (!els[id]) {
      els[id] = { id, value: "", innerHTML: "", textContent: "",
        getAttribute() { return null; }, setAttribute() {}, closest() { return null; } };
    }
    return els[id];
  }
  const handlers = {};
  return {
    innerHTML: "", _gasBound: false,
    querySelector(sel) { return typeof sel === "string" && sel[0] === "#" ? elFor(sel.slice(1)) : null; },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { handlers[type] = fn; },
    contains() { return true; },
    _handlers: handlers, _els: els
  };
}
function fakeBtn(action) {
  return {
    getAttribute(n) { return n === "data-gas-action" ? action : null; },
    closest() { return this; }
  };
}
function click(root, action) {
  root._handlers.click({ target: { closest: () => fakeBtn(action) } });
}
function setGeolocation(impl) {
  const prev = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: impl ? { geolocation: impl } : {},
    configurable: true, writable: true
  });
  return () => Object.defineProperty(globalThis, "navigator", {
    value: prev, configurable: true, writable: true
  });
}

/* ---------- Fuente: dominio nuevo y orden de vías ---------- */
test("la vía principal es el dominio oficial nuevo; el antiguo queda de último recurso", () => {
  assert.match(G.API_URL, /^https:\/\/energia\.serviciosmin\.gob\.es\/ServiciosRESTCarburantes\/PreciosCarburantes\/EstacionesTerrestres\/$/);
  assert.match(G.API_URL_OLD, /^https:\/\/sedeaplicaciones\.minetur\.gob\.es\//);
  const routes = G.fuelRoutes();
  /* Orden test.107: MITERD directo, fuente alternativa
     preciosgasolina.es (directa y por proxy), proxies al MITERD y
     dominio antiguo de último recurso. */
  assert.deepEqual(routes.map((r) => r.name),
    ["directa", "preciosgasolina.es", "proxy.cors.dev (preciosgasolina.es)",
     "proxy.cors.dev", "AllOrigins", "directa (dominio antiguo)"]);
  assert.equal(routes[0].url, G.API_URL);
  assert.match(routes[1].url, /^https:\/\/preciosgasolina\.es\//);
  /* proxy.cors.dev lleva la dirección sin codificar, como en el
     resto de la app; AllOrigins, codificada. */
  assert.equal(routes[3].url, "https://proxy.cors.dev/" + G.API_URL);
  assert.equal(routes[4].url, "https://api.allorigins.win/raw?url=" + encodeURIComponent(G.API_URL));
  assert.equal(routes[5].url, G.API_URL_OLD);
  assert.ok(routes[0].timeoutMs >= routes[1].timeoutMs, "la directa (12 MB) tiene más margen");
});

test("fetchFuelData cae a la siguiente vía si la directa está bloqueada (CSP/CORS)", async () => {
  const seen = [];
  const data = await G.fetchFuelData(async (url) => {
    seen.push(url);
    if (url === G.API_URL) throw new TypeError("Failed to fetch");
    return { ok: true, status: 200, json: async () => FIXTURE };
  });
  assert.equal(data.via, "proxy.cors.dev");
  assert.equal(data.stations.length, 3);
  assert.equal(seen.length, 4);
});

test("una vía que devuelve HTML o estaciones sin precios no se da por buena", async () => {
  let call = 0;
  const data = await G.fetchFuelData(async () => {
    call++;
    if (call === 1) return { ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token < in JSON"); } };
    if (call === 2) return { ok: true, status: 200, json: async () => ({
      Fecha: FIXTURE.Fecha,
      ListaEESSPrecio: FIXTURE.ListaEESSPrecio.map((s) => ({ ...s,
        "Precio Gasolina 95 E5": "", "Precio Gasolina 98 E5": "", "Precio Gasoleo A": "",
        "Precio Gasoleo Premium": "", "Precio Gasolina 95 E5 Premium": "", "Precio Gasoleo B": "" }))
    }) };
    return { ok: true, status: 200, json: async () => FIXTURE };
  });
  assert.equal(data.via, "proxy.cors.dev");
  assert.equal(data.stations.length, 3);
});

test("si todas las vías fallan, el error es en español y dice qué se probó", async () => {
  await assert.rejects(
    () => G.fetchFuelData(async (url) => {
      if (url.includes("proxy.cors.dev")) return { ok: false, status: 503, json: async () => ({}) };
      throw new TypeError("Failed to fetch");
    }),
    (err) => {
      assert.match(err.message, /No se pudo conectar con la fuente de precios/);
      assert.match(err.message, /directa: sin conexión/);
      assert.match(err.message, /proxy\.cors\.dev: HTTP 503/);
      assert.match(err.message, /AllOrigins: sin conexión/);
      assert.doesNotMatch(err.message, /Failed to fetch/);
      const shown = G.describeGasFailure(err);
      assert.match(shown, /directa: sin conexión/);
      assert.match(shown, /Comprueba la conexión a Internet/);
      assert.doesNotMatch(shown, /Failed to fetch/);
      return true;
    });
});

/* ---------- Parseo con el formato real ---------- */
test("parseo del formato real: fecha, coma decimal y más barata cerca del centro", () => {
  const parsed = G.parseFuelPayload(FIXTURE);
  assert.equal(parsed.dateText, "19/12/2026 05:20:06");
  assert.equal(parsed.date.getDate(), 19);
  assert.equal(parsed.date.getHours(), 5);
  const res = G.nearestStations(parsed.stations, CENTRO.lat, CENTRO.lon, "gas95", 10, 20);
  assert.deepEqual(res.list.map((x) => x.station.id), ["9002", "9001"]);
  assert.equal(res.list[0].price, 1.419);
  assert.equal(res.excludedNoPrice, 1, "la que no publica 95 se cuenta y se declara");
  assert.equal(G.cheapestStation(res.list).station.brand, "FICTICIA BARATA");
  assert.throws(() => G.parseFuelPayload({ Fecha: "", ListaEESSPrecio: [] }), /ninguna gasolinera/);
});

/* ---------- Ubicación: estados visibles ---------- */
test("permiso denegado: motivo persistente en pantalla, reintento y localidad manual", async () => {
  G._test.clearSessionCache();
  const restore = setGeolocation({
    getCurrentPosition(ok, err) { err({ code: 1, message: "denied" }); }
  });
  try {
    const root = fakeRoot();
    G.mount(root, { fetch: okFetch, favorites: [] });
    await tick();
    assert.match(root.innerHTML, /No se pudo obtener tu ubicación/);
    assert.match(root.innerHTML, /Has denegado el permiso de ubicación/);
    assert.match(root.innerHTML, /Privacidad y seguridad &gt; Localización|Privacidad y seguridad > Localización/);
    assert.match(root.innerHTML, /Reintentar mi ubicación/);
    assert.match(root.innerHTML, /id="gasPlace"/, "la localidad manual queda abierta");
    assert.match(root.innerHTML, /Sin ubicación todavía/);
    assert.doesNotMatch(root.innerHTML, /Consultando los precios oficiales/,
      "no se disfraza la falta de ubicación de consulta de precios");
    G.unmount();
  } finally { restore(); }
});

test("ubicación que nunca responde: el vigilante declara la tardanza con reintento", async () => {
  G._test.clearSessionCache();
  const restore = setGeolocation({ getCurrentPosition() { /* ni éxito ni error */ } });
  try {
    const root = fakeRoot();
    G.mount(root, { fetch: okFetch, favorites: [], locateWatchdogMs: 30 });
    assert.match(root.innerHTML, /Buscando tu ubicación/);
    assert.match(root.innerHTML, /Buscando ubicación…/, "el botón declara que está buscando");
    await tick(80);
    assert.match(root.innerHTML, /La ubicación está tardando demasiado/);
    assert.match(root.innerHTML, /Reintentar mi ubicación/);
    assert.equal(G._test.stateSnapshot().locating, false);
    G.unmount();
  } finally { restore(); }
});

test("con ubicación pero fuente caída: se ve tu posición y el error con reintento", async () => {
  G._test.clearSessionCache();
  const restore = setGeolocation({
    getCurrentPosition(ok) { ok({ coords: { latitude: CENTRO.lat, longitude: CENTRO.lon } }); }
  });
  try {
    const root = fakeRoot();
    G.mount(root, { fetch: async () => { throw new TypeError("Failed to fetch"); }, favorites: [] });
    await tick(30);
    assert.match(root.innerHTML, /Tu ubicación actual \(de las \d{1,2}:\d{2}\)/);
    assert.match(root.innerHTML, /gas-position-card/, "tu posición se dibuja aunque no haya precios");
    assert.match(root.innerHTML, /No se pudieron consultar los precios/);
    assert.match(root.innerHTML, /directa: sin conexión/);
    assert.match(root.innerHTML, /Reintentar/);
    assert.doesNotMatch(root.innerHTML, /Failed to fetch/);
    assert.doesNotMatch(root.innerHTML, /1,419 €/, "ningún precio inventado");
    G.unmount();
  } finally { restore(); }
});

/* ---------- Recarga: ningún botón muerto ---------- */
test("«Actualizar precios» sin ubicación pide la ubicación en vez de no hacer nada", async () => {
  G._test.clearSessionCache();
  let locateCalls = 0;
  const restore = setGeolocation({
    getCurrentPosition(ok, err) { locateCalls++; err({ code: 2, message: "unavailable" }); }
  });
  try {
    const root = fakeRoot();
    const toasts = [];
    G.mount(root, { fetch: okFetch, favorites: [], toast: (m) => toasts.push(m) });
    await tick();
    assert.equal(locateCalls, 1, "al abrir se pide la ubicación una vez");
    click(root, "refresh");
    await tick();
    assert.equal(locateCalls, 2, "actualizar sin ubicación vuelve a pedirla");
    assert.ok(toasts.some((m) => /Primero necesito tu ubicación/.test(m)));
    assert.match(root.innerHTML, /no ha podido determinar tu ubicación/);
    G.unmount();
  } finally { restore(); }
});

test("actualizar mientras ya se actualiza avisa y no duplica la descarga", async () => {
  G._test.clearSessionCache();
  let fetchCalls = 0;
  const hangingFetch = () => { fetchCalls++; return new Promise(() => {}); };
  const root = fakeRoot();
  const toasts = [];
  G.mount(root, { coords: CENTRO, fetch: hangingFetch, favorites: [], toast: (m) => toasts.push(m) });
  await tick();
  assert.match(root.innerHTML, /Actualizando precios…/, "el botón declara la descarga en curso");
  assert.match(root.innerHTML, /gas-position-card/);
  click(root, "refresh");
  await tick();
  assert.equal(fetchCalls, 1, "no se lanza una segunda descarga");
  assert.ok(toasts.some((m) => /Ya se están actualizando los precios/.test(m)));
  G.unmount();
});

/* ---------- Última tabla buena de la sesión ---------- */
test("salir y volver conserva la última tabla y ubicación de la sesión, con su fecha", async () => {
  G._test.clearSessionCache();
  const root1 = fakeRoot();
  G.mount(root1, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  assert.match(root1.innerHTML, /1,419 €/);
  G.unmount();

  /* Segunda visita sin coordenadas del anfitrión y con la fuente
     caída: se enseña lo último bueno declarado, no una pantalla
     vacía, y la ubicación se declara como última conocida. */
  const restore = setGeolocation({
    getCurrentPosition(ok, err) { err({ code: 2, message: "unavailable" }); }
  });
  try {
    const root2 = fakeRoot();
    G.mount(root2, { fetch: async () => { throw new TypeError("Failed to fetch"); }, favorites: [] });
    await tick(30);
    assert.match(root2.innerHTML, /1,419 €/, "la última tabla buena sigue visible");
    assert.match(root2.innerHTML, /Último dato: 19 de diciembre de 2026/);
    assert.match(root2.innerHTML, /última ubicación conocida de esta sesión/);
    /* Y si al reintentar la fuente sigue caída, la tabla se conserva
       con el aviso de fallo de actualización. */
    click(root2, "refresh");
    await tick(30);
    assert.match(root2.innerHTML, /No se pudieron actualizar los precios/);
    assert.match(root2.innerHTML, /Se conservan los últimos precios consultados/);
    assert.match(root2.innerHTML, /1,419 €/);
    G.unmount();
  } finally { restore(); G._test.clearSessionCache(); }
});

test("el código declara la CSP necesaria y no usa diálogos nativos", () => {
  assert.match(source, /energia\.serviciosmin\.gob\.es/);
  assert.match(source, /connect-src/);
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(code, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(code, /localStorage|sessionStorage/,
    "la caché de sesión es solo memoria, nada en disco");
});
