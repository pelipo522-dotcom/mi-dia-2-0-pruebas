/* Pruebas del módulo Gasolineras (gas.js, test.97).
   Solo datos ficticios: las estaciones del fixture son inventadas
   (marca "Ficticia"), con precios plausibles pero no reales.
   gas.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../gas.js");
const G = globalThis.window.MiDiaGas;
const source = await readFile(new URL("../gas.js", import.meta.url), "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------- Fixture ficticio (Málaga y alrededores) ---------- */
const FIXTURE = {
  Fecha: "10/12/2026 21:31:14",
  ListaEESSPrecio: [
    { IDEESS: "1", "Rótulo": "FICTICIA NORTE", "Dirección": "Calle Ficticia 1", Localidad: "Málaga", Municipio: "Málaga", Provincia: "Málaga", Horario: "L-D: 07:00-22:00", Latitud: "36,7300", "Longitud (WGS84)": "-4,4200", "Precio Gasolina 95 E5": "1,459", "Precio Gasolina 98 E5": "1,559", "Precio Gasoleo A": "1,389", "Precio Gasoleo Premium": "1,459", "Precio Gasolina 95 E5 Premium": "1,519", "Precio Gasoleo B": "1,199" },
    { IDEESS: "2", "Rótulo": "FICTICIA SUR", "Dirección": "Calle Ficticia 2", Localidad: "Málaga", Municipio: "Málaga", Provincia: "Málaga", Horario: "L-D: 06:00-23:00", Latitud: "36,7100", "Longitud (WGS84)": "-4,4300", "Precio Gasolina 95 E5": "1,429", "Precio Gasolina 98 E5": "1,529", "Precio Gasoleo A": "1,359", "Precio Gasoleo Premium": "1,429", "Precio Gasolina 95 E5 Premium": "1,499", "Precio Gasoleo B": "1,179" },
    { IDEESS: "3", "Rótulo": "FICTICIA ESTE", "Dirección": "Calle Ficticia 3", Localidad: "Málaga", Municipio: "Málaga", Provincia: "Málaga", Horario: "L-D: 07:00-22:00", Latitud: "36,7200", "Longitud (WGS84)": "-4,4000", "Precio Gasolina 95 E5": "", "Precio Gasolina 98 E5": "1,599", "Precio Gasoleo A": "1,399", "Precio Gasoleo Premium": "1,469", "Precio Gasolina 95 E5 Premium": "", "Precio Gasoleo B": "" },
    { IDEESS: "4", "Rótulo": "FICTICIA LEJOS", "Dirección": "Calle Ficticia 4", Localidad: "Madrid", Municipio: "Madrid", Provincia: "Madrid", Horario: "L-D: 07:00-22:00", Latitud: "40,4168", "Longitud (WGS84)": "-3,7038", "Precio Gasolina 95 E5": "1,199", "Precio Gasolina 98 E5": "1,299", "Precio Gasoleo A": "1,099", "Precio Gasoleo Premium": "1,199", "Precio Gasolina 95 E5 Premium": "1,299", "Precio Gasoleo B": "0,999" },
    { IDEESS: "5", "Rótulo": "FICTICIA OESTE", "Dirección": "Calle Ficticia 5", Localidad: "Málaga", Municipio: "Málaga", Provincia: "Málaga", Horario: "L-D: 07:00-22:00", Latitud: "36,7213", "Longitud (WGS84)": "-4,5100", "Precio Gasolina 95 E5": "1,399", "Precio Gasolina 98 E5": "1,499", "Precio Gasoleo A": "1,379", "Precio Gasoleo Premium": "1,449", "Precio Gasolina 95 E5 Premium": "1,489", "Precio Gasoleo B": "1,189" }
  ]
};
const MALAGA = { lat: 36.7213, lon: -4.4214 };
const okFetch = async () => ({ ok: true, json: async () => FIXTURE });
const stations = () => FIXTURE.ListaEESSPrecio.map(G.normalizeStation);

/* ---------- Contrato de integración ---------- */
test("expone window.MiDiaGas con VERSION 1 y la API oficial del MITERD sin clave", () => {
  assert.equal(typeof G, "object");
  assert.equal(G.VERSION, 1);
  assert.equal(typeof G.mount, "function");
  assert.match(G.API_URL, /sedeaplicaciones\.minetur\.gob\.es\/ServiciosRESTCarburantes\/PreciosCarburantes\/EstacionesTerrestres\//);
  assert.deepEqual(G.FUELS.map((f) => f.id), ["gas95", "gas98", "diesel", "dieselPremium", "gas95Premium", "gasoleoB"]);
  assert.equal(G.FUELS[0].label, "Gasolina 95");
  assert.deepEqual(G.RADII, [5, 10, 25, 50]);
});

test("el módulo es local: sin diálogos nativos y sin inventar precios, con nota LOPD", () => {
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
  assert.doesNotMatch(code, /alert\s*\(/);
  assert.match(source, /LOPD/);
  assert.match(source, /No se muestra ningún precio para no enseñarte uno inventado/);
});

/* ---------- Funciones puras ---------- */
test("parsePrice entiende la coma decimal del Ministerio y rechaza vacíos", () => {
  assert.equal(G.parsePrice("1,459"), 1.459);
  assert.equal(G.parsePrice(" 1,399 "), 1.399);
  assert.equal(G.parsePrice("1.459"), 1.459);
  assert.equal(G.parsePrice(""), null);
  assert.equal(G.parsePrice(null), null);
  assert.equal(G.parsePrice("0"), null);
  assert.equal(G.parsePrice("abc"), null);
});

test("parseApiDate lee la fecha «DD/MM/AAAA HH:MM:SS» del Ministerio", () => {
  const d = G.parseApiDate("10/12/2026 21:31:14");
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 10);
  assert.equal(d.getHours(), 21);
  assert.equal(d.getMinutes(), 31);
  assert.equal(G.parseApiDate("no es una fecha"), null);
  assert.equal(G.parseApiDate(""), null);
});

test("normalizeStation mapea todos los campos y las coordenadas con coma", () => {
  const st = G.normalizeStation(FIXTURE.ListaEESSPrecio[0]);
  assert.equal(st.id, "1");
  assert.equal(st.brand, "FICTICIA NORTE");
  assert.equal(st.address, "Calle Ficticia 1");
  assert.equal(st.lat, 36.73);
  assert.equal(st.lon, -4.42);
  assert.equal(st.prices.gas95, 1.459);
  assert.equal(st.prices.diesel, 1.389);
  assert.equal(G.normalizeStation(FIXTURE.ListaEESSPrecio[2]).prices.gas95, null);
  assert.equal(G.normalizeStation(null), null);
});

test("haversineKm calcula distancias razonables", () => {
  assert.ok(G.haversineKm(36.7213, -4.4214, 36.7213, -4.4214) < 0.001);
  const d = G.haversineKm(36.7213, -4.4214, 36.73, -4.42);
  assert.ok(d > 0.8 && d < 1.2, "distancia esperada ~1 km, obtenida " + d);
  const madrid = G.haversineKm(36.7213, -4.4214, 40.4168, -3.7038);
  assert.ok(madrid > 400 && madrid < 450, "Málaga–Madrid ~420 km, obtenido " + madrid);
});

test("nearestStations ordena por precio, excluye sin precio y fuera de radio", () => {
  const r10 = G.nearestStations(stations(), MALAGA.lat, MALAGA.lon, "gas95", 10, 20);
  assert.deepEqual(r10.list.map((x) => x.station.id), ["5", "2", "1"]);
  assert.equal(r10.list[0].price, 1.399);
  assert.equal(r10.excludedNoPrice, 1);
  assert.ok(r10.list.every((x) => x.distanceKm <= 10));
  const r5 = G.nearestStations(stations(), MALAGA.lat, MALAGA.lon, "gas95", 5, 20);
  assert.deepEqual(r5.list.map((x) => x.station.id), ["2", "1"]);
  const diesel = G.nearestStations(stations(), MALAGA.lat, MALAGA.lon, "diesel", 10, 20);
  assert.deepEqual(diesel.list.map((x) => x.station.id), ["2", "5", "1", "3"]);
  const limited = G.nearestStations(stations(), MALAGA.lat, MALAGA.lon, "gas95", 10, 2);
  assert.equal(limited.list.length, 2);
  assert.equal(limited.total, 3);
});

test("formatPrice, formatDistance, formatApiDate e isStale", () => {
  assert.equal(G.formatPrice(1.459), "1,459 €");
  assert.equal(G.formatPrice(null), "—");
  assert.equal(G.formatDistance(0.85), "850 m");
  assert.match(G.formatDistance(7.9), /7,9 km/);
  assert.match(G.formatApiDate(G.parseApiDate("10/12/2026 21:31:14")), /10 de diciembre de 2026/);
  assert.equal(G.formatApiDate(null), "fecha desconocida");
  assert.equal(G.isStale(G.parseApiDate("10/12/2026 21:31:14"), new Date("2026-12-11T22:00:00").getTime()), true);
  assert.equal(G.isStale(G.parseApiDate("10/12/2026 21:31:14"), new Date("2026-12-11T10:00:00").getTime()), false);
  assert.match(G.mapsUrl(36.73, -4.42), /google\.com\/maps\/dir\/\?api=1&destination=36\.73%2C-4\.42/);
});

/* ---------- Descarga ---------- */
test("fetchFuelData lee el JSON del Ministerio y usa el proxy si falla lo directo", async () => {
  const direct = await G.fetchFuelData(okFetch);
  assert.equal(direct.stations.length, 5);
  assert.equal(direct.dateText, "10/12/2026 21:31:14");
  assert.equal(direct.via, "directa");
  const viaProxy = await G.fetchFuelData(async (url) => {
    if (url === G.API_URL) throw new Error("bloqueado por CORS");
    return { ok: true, json: async () => FIXTURE };
  });
  assert.equal(viaProxy.stations.length, 5);
  assert.equal(viaProxy.via, "proxy.cors.dev");
});

test("fetchFuelData falla con un error claro si no responde ninguna vía", async () => {
  await assert.rejects(() => G.fetchFuelData(async () => { throw new Error("sin red"); }), /sin red/);
  await assert.rejects(() => G.fetchFuelData(async () => ({ ok: false, status: 503, json: async () => ({}) })), /503/);
  await assert.rejects(() => G.fetchFuelData(async () => ({ ok: true, json: async () => ({ Fecha: "10/12/2026 21:31:14", ListaEESSPrecio: [] }) })), /ninguna gasolinera/);
});

/* ---------- Montaje (raíz falsa) ---------- */
function fakeRoot() {
  const els = {};
  function elFor(id) {
    if (!els[id]) {
      els[id] = {
        id, value: "", innerHTML: "", textContent: "", hidden: false,
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
        getAttribute() { return null; }, setAttribute() {}, closest() { return null; }
      };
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
function fakeBtn(action, extra) {
  return {
    getAttribute(n) {
      if (n === "data-gas-action") return action;
      return extra && extra[n] !== undefined ? extra[n] : null;
    },
    closest() { return this; }
  };
}
const tick = () => new Promise((r) => setTimeout(r, 10));

test("mount lista las gasolineras por precio con distancia, fecha y ruta", async () => {
  const root = fakeRoot();
  G.mount(root, { coords: MALAGA, placeName: "Málaga", fetch: okFetch, favorites: [], animate: false });
  await tick();
  assert.match(root.innerHTML, /Gasolineras/);
  assert.match(root.innerHTML, /10 de diciembre de 2026/);
  assert.match(root.innerHTML, /1,399 €/);
  const i5 = root.innerHTML.indexOf("FICTICIA OESTE");
  const i2 = root.innerHTML.indexOf("FICTICIA SUR");
  const i1 = root.innerHTML.indexOf("FICTICIA NORTE");
  assert.ok(i5 < i2 && i2 < i1, "la más barata (Oeste) debe ir primera");
  assert.ok(!root.innerHTML.includes("FICTICIA LEJOS"), "la de Madrid no entra en el radio");
  assert.match(root.innerHTML, /Cómo llegar/);
  assert.match(root.innerHTML, /google\.com\/maps\/dir/);
  assert.match(root.innerHTML, /km|m</);
});

test("mount muestra un error claro y ningún precio si la fuente falla", async () => {
  const root = fakeRoot();
  G.mount(root, { coords: MALAGA, fetch: async () => { throw new Error("sin red"); } });
  await tick();
  assert.match(root.innerHTML, /No se pudieron consultar los precios/);
  assert.doesNotMatch(root.innerHTML, /1,399 €/);
  assert.match(root.innerHTML, /Reintentar/);
});

test("cambiar el carburante reordena la lista y el radio filtra", async () => {
  const root = fakeRoot();
  G.mount(root, { coords: MALAGA, fetch: okFetch });
  await tick();
  root._handlers.change({ target: { id: "gasFuel", value: "diesel" } });
  const i2 = root.innerHTML.indexOf("FICTICIA SUR");
  const i5 = root.innerHTML.indexOf("FICTICIA OESTE");
  assert.ok(i2 < i5, "con diésel la más barata es Sur (1,359)");
  root._handlers.change({ target: { id: "gasRadius", value: "5" } });
  assert.ok(!root.innerHTML.includes("FICTICIA OESTE"), "con radio 5 km la del Oeste (7,9 km) queda fuera");
  assert.match(root.innerHTML, /FICTICIA SUR/);
});

test("la estrella guarda la favorita y el filtro solo muestra favoritas", async () => {
  const root = fakeRoot();
  let saved = null;
  G.mount(root, { coords: MALAGA, fetch: okFetch, favorites: [], onFavorites: async (list) => { saved = list; } });
  await tick();
  root._handlers.click({ target: { closest: () => fakeBtn("fav", { "data-station": "2" }) } });
  await tick();
  assert.deepEqual(saved, ["2"]);
  assert.match(root.innerHTML, /★ Favorita/);
  root._handlers.click({ target: { closest: () => fakeBtn("toggle-favorites") } });
  assert.match(root.innerHTML, /FICTICIA SUR/);
  assert.ok(!root.innerHTML.includes("FICTICIA NORTE"), "con el filtro solo se ve la favorita");
});
