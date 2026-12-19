/* Polish 107 · Gasolineras, refuerzo de Josemi: «que aparezca un mapa
   donde se representan de manera actualizada las gasolineras y los
   precios, destacando los precios más baratos de este tipo de
   gasolina». El mapa propio ya existía (SVG local, pastillas
   verde->rojo, ruta a la más barata, agrupación declarada); aquí se
   verifica de punta a punta y se cubre lo añadido: las tres más
   baratas destacadas con insignia 1/2/3 y pastilla mayor, fecha/hora
   MITERD pegada a la cabecera del mapa y radio sin estaciones con
   reintento y ampliar radio en el propio aviso.
   Solo datos ficticios con el formato real de la API del MITERD
   (campos con acentos, precios y coordenadas como texto con coma
   decimal, Fecha «DD/MM/AAAA HH:MM:SS») alrededor de un centro
   redondeado de Marbella (36.51, -4.88), sin ubicación de nadie.
   Los precios reales no se pueden verificar desde fuera de España
   (el servidor oficial no responde); por eso todo es ficticio. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../gas.js");
const G = globalThis.window.MiDiaGas;
const source = await readFile(new URL("../gas.js", import.meta.url), "utf8");

const CENTRO = { lat: 36.51, lon: -4.88 };
/* Cuatro ficticias: 9004 es la más barata en 95 pero está a ~6,6 km
   (fuera de un radio de 5, dentro del de 10); con diésel la más
   barata pasa a ser 9003. Ninguna publica gasóleo B. */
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
      Margen: "I", Municipio: "Marbella", "Precio Gasoleo A": "1,369",
      "Precio Gasoleo B": "", "Precio Gasoleo Premium": "1,429",
      "Precio Gasolina 95 E5": "1,419", "Precio Gasolina 95 E5 Premium": "",
      "Precio Gasolina 98 E5": "1,529", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA BARATA", "Tipo Venta": "P" },
    { IDEESS: "9003", "C.P.": "29600", "Dirección": "Calle Ficticia 3", Horario: "L-D: 07:00-22:00",
      Latitud: "36,5200", Localidad: "Marbella", "Longitud (WGS84)": "-4,8950",
      Margen: "D", Municipio: "Marbella", "Precio Gasoleo A": "1,339",
      "Precio Gasoleo B": "", "Precio Gasoleo Premium": "1,419",
      "Precio Gasolina 95 E5": "1,439", "Precio Gasolina 95 E5 Premium": "",
      "Precio Gasolina 98 E5": "1,579", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA DIESEL", "Tipo Venta": "P" },
    { IDEESS: "9004", "C.P.": "29600", "Dirección": "Calle Ficticia 4", Horario: "L-D: 24H",
      Latitud: "36,5700", Localidad: "Marbella", "Longitud (WGS84)": "-4,8800",
      Margen: "D", Municipio: "Marbella", "Precio Gasoleo A": "1,409",
      "Precio Gasoleo B": "", "Precio Gasoleo Premium": "1,479",
      "Precio Gasolina 95 E5": "1,399", "Precio Gasolina 95 E5 Premium": "",
      "Precio Gasolina 98 E5": "1,499", Provincia: "Málaga", Remisión: "dm",
      "Rótulo": "FICTICIA NORTE", "Tipo Venta": "P" }
  ]
};
const okFetch = async () => ({ ok: true, status: 200, json: async () => FIXTURE });
const failFetch = async () => { throw new TypeError("Failed to fetch"); };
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
function click(root, action) {
  const btn = {
    getAttribute(n) { return n === "data-gas-action" ? action : null; },
    closest() { return this; }
  };
  root._handlers.click({ target: { closest: () => btn } });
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
/* La tarjeta del mapa, para afirmar cosas «junto al mapa» y no en
   cualquier parte de la pantalla. */
function mapCard(html) {
  const i = html.indexOf("gas-map-card");
  assert.ok(i !== -1, "hay tarjeta de mapa");
  return html.slice(i);
}

/* ---------- Con datos: mapa, precios, posición y destacadas ---------- */
test("con datos, el mapa muestra las del radio con su precio y tu posición", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  const mapa = mapCard(root.innerHTML);
  assert.match(mapa, /Mapa de precios/);
  assert.match(mapa, /gas-map-svg/);
  assert.match(mapa, /data-map-total="4"/, "las 4 del radio de 10 km están en el mapa");
  for (const id of ["9001", "9002", "9003", "9004"]) {
    assert.match(mapa, new RegExp('data-gas-action="map-point" data-station="' + id + '"'), id);
  }
  /* Cada pastilla lleva el precio del carburante elegido (95). */
  for (const precio of ["1,399", "1,419", "1,439", "1,459"]) {
    assert.ok(mapa.includes(">" + precio + "<"), "pastilla con " + precio);
  }
  assert.match(mapa, /📍 Marbella/, "tu posición se dibuja en el mapa");
  assert.match(mapa, /1,399 € · más barata/);
  assert.match(mapa, /1,459 € · más cara/);
  G.unmount();
});

test("las tres más baratas destacan (insignia, escala, ⭐) y la 1ª tiene su ruta", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  const mapa = mapCard(root.innerHTML);
  assert.match(mapa, /data-station="9004"[^>]*data-cheapest="1"[^>]*data-top="1"/);
  assert.match(mapa, /data-station="9002"[^>]*data-top="2"/);
  assert.match(mapa, /data-station="9003"[^>]*data-top="3"/);
  assert.equal((mapa.match(/data-top=/g) || []).length, 3, "solo tres destacadas");
  assert.doesNotMatch(mapa, /data-station="9001"[^>]*data-top=/, "la 4ª no lleva insignia");
  assert.match(mapa, /⭐/);
  assert.match(mapa, /La más barata del radio, a /, "aria de la 1ª");
  assert.match(mapa, /La segunda más barata del radio, a /);
  assert.match(mapa, /La tercera más barata del radio, a /);
  assert.match(mapa, /Las 3 más baratas llevan insignia/, "el destacado se declara");
  /* Escala: la pastilla de la más barata es mayor que una normal. */
  const pill = (id) => {
    const seg = mapa.slice(mapa.indexOf('data-station="' + id + '"'));
    return Number(/<rect[^>]* width="(\d+)"/.exec(seg)[1]);
  };
  assert.ok(pill("9004") > pill("9002"),
    "la 1ª (" + pill("9004") + "), mayor que la 2ª (" + pill("9002") + ")");
  assert.ok(pill("9002") > pill("9001"),
    "la 2ª (" + pill("9002") + "), mayor que una normal (" + pill("9001") + ")");
  /* Ruta a la más barata, a sus coordenadas. */
  assert.match(mapa, /La más barata en 10 km:<\/strong> FICTICIA NORTE/);
  assert.match(mapa, /Ruta a la más barata · Cómo llegar/);
  assert.match(mapa, /google\.com\/maps\/dir\/\?api=1&amp;destination=36\.57%2C-4\.88/);
  G.unmount();
});

test("planMapPoints ordena el top 3 por precio y marca rank/top en los nodos", () => {
  const parsed = G.parseFuelPayload(FIXTURE);
  const res = G.radiusStations(parsed.stations, CENTRO.lat, CENTRO.lon, "gas95", 10);
  const plan = G.planMapPoints(res.list, CENTRO.lat, CENTRO.lon, 10, 1, 0, 0);
  assert.deepEqual(plan.top.map((x) => x.station.id), ["9004", "9002", "9003"]);
  assert.deepEqual(plan.nodes.filter((n) => n.top).map((n) => n.rank).sort(), [1, 2, 3]);
  assert.equal(plan.nodes.find((n) => n.cheapest).rank, 1);
});

/* ---------- Carburante, radio, fecha MITERD y refresco ---------- */
test("cambiar de carburante o de radio actualiza mapa, precios y destacada", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  /* Diésel: otros precios en las pastillas y otra más barata (9003). */
  root._handlers.change({ target: { id: "gasFuel", value: "diesel" } });
  let mapa = mapCard(root.innerHTML);
  for (const precio of ["1,339", "1,369", "1,389", "1,409"]) {
    assert.ok(mapa.includes(">" + precio + "<"), "pastilla diésel " + precio);
  }
  assert.ok(!mapa.includes(">1,399<"), "el precio de 95 ya no está en el mapa");
  assert.match(mapa, /data-station="9003"[^>]*data-cheapest="1"/);
  assert.match(mapa, /La más barata en 10 km:<\/strong> FICTICIA DIESEL/);
  assert.match(mapa, /Diésel · radio de 10 km/);
  /* Radio 5 con 95: la del norte (6,6 km) sale del mapa y la más
     barata pasa a ser 9002. */
  root._handlers.change({ target: { id: "gasFuel", value: "gas95" } });
  root._handlers.change({ target: { id: "gasRadius", value: "5" } });
  mapa = mapCard(root.innerHTML);
  assert.match(mapa, /data-map-total="3"/);
  assert.ok(!mapa.includes('data-station="9004"'), "fuera del radio, fuera del mapa");
  assert.match(mapa, /data-station="9002"[^>]*data-cheapest="1"/);
  assert.match(mapa, /Gasolina 95 · radio de 5 km/);
  G.unmount();
});

test("fecha/hora MITERD junto al mapa y refresco de 30 min con botón y estado", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  const mapa = mapCard(root.innerHTML);
  const cabecera = mapa.slice(0, mapa.indexOf("gas-map-svg"));
  assert.match(cabecera, /gas-map-date/, "la fecha va en la cabecera del mapa");
  assert.match(cabecera, /Precios oficiales MITERD del 19 de diciembre de 2026/);
  assert.match(cabecera, /0?5:20/, "con su hora");
  assert.match(cabecera, /no son en tiempo real/);
  assert.equal(G.REFRESH_MINUTES, 30);
  assert.match(root.innerHTML, /Actualizar precios/);
  assert.match(root.innerHTML, /Actualizar ahora/);
  assert.match(root.innerHTML, /Última actualización: \d{1,2}:\d{2}/);
  assert.match(root.innerHTML, /Próxima actualización automática en <span id="gasCountdown">\d+:\d{2}<\/span>/);
  assert.match(root.innerHTML, /se vuelven a consultar cada 30 minutos/);
  G.unmount();
});

/* ---------- Sin datos: nunca un mapa vacío sin explicación ---------- */
test("fuente caída sin tabla previa: posición, error en español y reintento, sin mapa de precios", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: failFetch, favorites: [] });
  await tick(30);
  assert.ok(!root.innerHTML.includes("gas-map-svg"), "sin precios no se finge un mapa");
  assert.match(root.innerHTML, /gas-position-card/, "tu posición sí se dibuja");
  assert.match(root.innerHTML, /No se pudieron consultar los precios/);
  assert.match(root.innerHTML, /directa: sin conexión/, "vías probadas declaradas");
  assert.match(root.innerHTML, /data-gas-action="refresh">Reintentar</);
  assert.doesNotMatch(root.innerHTML, /Failed to fetch/);
  assert.doesNotMatch(root.innerHTML, />1,\d{3}</, "ningún precio inventado");
  G.unmount();
});

test("sin ubicación: explicación con reintento y localidad manual, sin mapa vacío", async () => {
  G._test.clearSessionCache();
  const restore = setGeolocation({
    getCurrentPosition(ok, err) { err({ code: 1, message: "denied" }); }
  });
  try {
    const root = fakeRoot();
    G.mount(root, { fetch: okFetch, favorites: [] });
    await tick(30);
    assert.ok(!root.innerHTML.includes("gas-map-svg"));
    assert.match(root.innerHTML, /No se pudo obtener tu ubicación/);
    assert.match(root.innerHTML, /Reintentar mi ubicación/);
    assert.match(root.innerHTML, /Escribir mi localidad/);
    assert.match(root.innerHTML, /Todavía no hay ubicación: sin ella no se pueden ordenar/);
    G.unmount();
  } finally { restore(); }
});

test("radio sin estaciones para el carburante: explicación, reintento y ampliar radio", async () => {
  G._test.clearSessionCache();
  let fetchCalls = 0;
  const countingFetch = async () => { fetchCalls++; return okFetch(); };
  const root = fakeRoot();
  /* Gasóleo B: ninguna ficticia lo publica. */
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fuel: "gasoleoB", radius: 5,
    fetch: countingFetch, favorites: [] });
  await tick(30);
  assert.ok(!root.innerHTML.includes("gas-map-svg"), "no hay mapa de precios que dibujar");
  assert.match(root.innerHTML, /gas-position-card/, "tu posición y el radio sí se ven");
  assert.match(root.innerHTML, /No hay gasolineras con precio para este carburante en este radio/);
  assert.match(root.innerHTML, /data-gas-action="refresh">🔄 Actualizar precios</, "reintento en el aviso");
  assert.match(root.innerHTML, /data-gas-action="radius-up">Ampliar radio a 10 km</);
  assert.match(root.innerHTML, /no publican precio para este carburante/);
  /* Ampliar el radio desde el aviso actualiza el estado y el aviso. */
  click(root, "radius-up");
  assert.match(root.innerHTML, /Ampliar radio a 25 km/);
  assert.match(root.innerHTML, /Radio: 10 km/);
  /* Y el reintento vuelve a consultar la fuente de verdad. */
  const antes = fetchCalls;
  click(root, "refresh");
  await tick(30);
  assert.ok(fetchCalls > antes, "el reintento consulta la fuente");
  G.unmount();
});

test("con última tabla buena y fuente caída, el mapa sigue con esos datos y su fecha", async () => {
  G._test.clearSessionCache();
  const root1 = fakeRoot();
  G.mount(root1, { coords: CENTRO, placeName: "Marbella", fetch: okFetch, favorites: [] });
  await tick(30);
  assert.match(mapCard(root1.innerHTML), /data-map-total="4"/);
  G.unmount();

  const root2 = fakeRoot();
  G.mount(root2, { fetch: failFetch, favorites: [] });
  await tick(30);
  let mapa = mapCard(root2.innerHTML);
  assert.match(mapa, /data-map-total="4"/, "el mapa de la última tabla buena sigue");
  assert.ok(mapa.includes(">1,399<"));
  assert.match(mapa, /Precios oficiales MITERD del 19 de diciembre de 2026/,
    "declarando la fecha de esos datos");
  assert.match(root2.innerHTML, /última ubicación conocida de esta sesión/);
  /* Al reintentar y seguir caída la fuente, se conserva y se avisa. */
  click(root2, "refresh");
  await tick(30);
  mapa = mapCard(root2.innerHTML);
  assert.match(root2.innerHTML, /No se pudieron actualizar los precios/);
  assert.match(root2.innerHTML, /Se conservan los últimos precios consultados/);
  assert.match(mapa, /data-map-total="4"/);
  assert.match(mapa, /19 de diciembre de 2026/);
  G.unmount();
  G._test.clearSessionCache();
});

/* ---------- Muchas estaciones: agrupación declarada ---------- */
test("con muchas estaciones se agrupa, se declara y la más barata va aparte", async () => {
  G._test.clearSessionCache();
  const coma = (v) => v.toFixed(4).replace(".", ",");
  const lista = [];
  for (let i = 0; i < 150; i++) {
    lista.push({
      IDEESS: "c" + i, "Rótulo": "FICTICIA " + i, "Dirección": "Calle Ficticia " + i,
      Localidad: "Marbella", Municipio: "Marbella", Provincia: "Málaga", Horario: "L-D: 24H",
      Latitud: coma(CENTRO.lat + ((i % 15) - 7) * 0.004),
      "Longitud (WGS84)": coma(CENTRO.lon + (Math.floor(i / 15) - 5) * 0.005),
      "Precio Gasolina 95 E5": (1.4 + (i % 40) * 0.002).toFixed(3).replace(".", ","),
      "Precio Gasolina 98 E5": "", "Precio Gasoleo A": "", "Precio Gasoleo Premium": "",
      "Precio Gasolina 95 E5 Premium": "", "Precio Gasoleo B": ""
    });
  }
  lista[137]["Precio Gasolina 95 E5"] = "1,299"; /* la más barata */
  const manyFetch = async () => ({ ok: true, status: 200,
    json: async () => ({ Fecha: FIXTURE.Fecha, ListaEESSPrecio: lista }) });
  const root = fakeRoot();
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: manyFetch, favorites: [] });
  await tick(30);
  const mapa = mapCard(root.innerHTML);
  assert.match(mapa, /data-map-total="150"/);
  assert.match(mapa, /se agrupan por cercanía en \d+ pastillas/, "agrupación declarada");
  assert.match(mapa, /cada grupo enseña su precio más bajo y cuántas reúne/);
  assert.match(mapa, /gas-map-cluster/, "hay pastillas de grupo");
  assert.match(mapa, />1,\d{3} ·\d+</, "el grupo enseña precio ·nº");
  assert.match(mapa, /data-station="c137"[^>]*data-cheapest="1"/,
    "la más barata se dibuja aparte, sin agrupar");
  assert.ok(mapa.includes(">1,299<"));
  assert.match(mapa, /Ruta a la más barata/);
  G.unmount();
  G._test.clearSessionCache();
});

test("el mapa es local: sin teselas externas ni diálogos nativos", () => {
  assert.doesNotMatch(source, /leaflet|openstreetmap|tile\.|tiles\.|mapbox|googleapis\.com\/maps/i);
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(code, /(?<![\w.])prompt\s*\(/);
});

/* ---------- Fuente alternativa: Gasolina hoy (preciosgasolina.es) ----------
   Fixture ficticio con el formato real verificado el 2026-12-19:
   dos líneas de comentario con atribución y fecha ISO, cabecera de
   24 columnas, precios con punto decimal y vacío si no se vende,
   direcciones entrecomilladas con comas dentro. */
const ALT_CSV = [
  "# Gasolineras de venta al público de España con sus precios de hoy (euros con impuestos).",
  "# Fuente: Gasolina hoy (preciosgasolina.es), con datos del Ministerio para la Transición Ecológica y el Reto Demográfico (Geoportal de Gasolineras). Licencia CC BY 4.0: https://creativecommons.org/licenses/by/4.0/deed.es · Actualizado: 2026-12-18T07:10:00.246245+00:00",
  "id_ministerio,rotulo,marca,direccion,municipio,provincia,codigo_ine_provincia,comunidad,latitud,longitud,gasolina_95_eur_l,gasolina_98_eur_l,gasoleo_a_eur_l,gasoleo_premium_eur_l,glp_eur_l,gnc_eur_kg,abierta_24h,ficha,adblue_eur_l,gasoleo_b_eur_l,hvo_eur_l,gnl_eur_kg,gasolina_95_e10_eur_l,gasolina_98_e10_eur_l",
  '9001,FICTICIA CENTRO,,"Calle Ficticia 1, esquina",Marbella,Málaga,29,Andalucía,36.512000,-4.882000,1.459,1.559,1.389,1.459,,,si,https://preciosgasolina.es/gasolineras/ficticia-9001/,,1.199,,,,',
  "9002,FICTICIA BARATA,,Calle Ficticia 2,Marbella,Málaga,29,Andalucía,36.505000,-4.875000,1.419,1.529,1.369,1.429,,,no,https://preciosgasolina.es/gasolineras/ficticia-9002/,,1.179,,,,",
  "9003,FICTICIA SIN 95,,Calle Ficticia 3,Marbella,Málaga,29,Andalucía,36.520000,-4.895000,,1.579,1.339,,,,no,https://preciosgasolina.es/gasolineras/ficticia-9003/,,,,,,"
].join("\n");
const altResponse = () => ({ ok: true, status: 200,
  text: async () => ALT_CSV,
  headers: { get: (n) => (n === "last-modified" ? "Fri, 18 Dec 2026 07:10:00 GMT" : null) } });

test("parseo de la CSV alternativa: fecha, comillas, precios y huecos declarados", () => {
  const parsed = G.parseAltFuelCsv(ALT_CSV, null);
  assert.equal(parsed.source, "preciosgasolina");
  assert.match(parsed.sourceLabel, /Gasolina hoy \(preciosgasolina\.es\), con datos del MITERD/);
  assert.equal(parsed.date.getTime(), Date.parse("2026-12-18T07:10:00.246245+00:00"));
  assert.equal(parsed.stations.length, 3);
  const centro = parsed.stations[0];
  assert.equal(centro.address, "Calle Ficticia 1, esquina", "la coma entrecomillada no rompe la fila");
  assert.equal(centro.locality, "Marbella");
  assert.equal(centro.schedule, "Abierta 24 h");
  assert.equal(centro.prices.gas95, 1.459);
  assert.equal(centro.prices.diesel, 1.389);
  assert.equal(centro.prices.gasoleoB, 1.199);
  assert.equal(centro.prices.gas95Premium, null, "esa fuente no publica 95 Premium");
  assert.equal(parsed.stations[1].schedule, "", "sin horario completo inventado");
  assert.equal(parsed.stations[2].prices.gas95, null, "vacío = no lo vende");
  const res = G.nearestStations(parsed.stations, CENTRO.lat, CENTRO.lon, "gas95", 10, 20);
  assert.deepEqual(res.list.map((x) => x.station.id), ["9002", "9001"]);
  assert.equal(res.excludedNoPrice, 1);
  /* Sin fecha en el comentario se usa Last-Modified; formato roto o
     sin precios = fallo de la vía, no lista vacía disfrazada. */
  const sinFecha = ALT_CSV.replace(/ · Actualizado:.*/, "");
  assert.equal(G.parseAltFuelCsv(sinFecha, "Fri, 18 Dec 2026 07:10:00 GMT").date.getTime(),
    Date.parse("Fri, 18 Dec 2026 07:10:00 GMT"));
  assert.throws(() => G.parseAltFuelCsv("<html>error</html>", null), /ninguna gasolinera|cambió de formato/);
  assert.throws(() => G.parseAltFuelCsv(ALT_CSV.replace(/1\.\d{3}/g, ""), null), /sin ningún precio/);
});

test("orden de vías: MITERD directo, alternativa, su proxy, proxies al MITERD y dominio antiguo", () => {
  const routes = G.fuelRoutes();
  assert.deepEqual(routes.map((r) => r.name), [
    "directa", "preciosgasolina.es", "proxy.cors.dev (preciosgasolina.es)",
    "proxy.cors.dev", "AllOrigins", "directa (dominio antiguo)"
  ]);
  assert.equal(routes[0].url, G.API_URL, "la oficial sigue primera");
  assert.equal(routes[1].url, "https://preciosgasolina.es/datos/gasolineras-hoy.csv");
  assert.equal(routes[1].kind, "alt");
  assert.equal(routes[2].url, "https://proxy.cors.dev/" + G.ALT_URL,
    "la alternativa por el proxy ya permitido en la CSP");
  assert.ok(routes.every((r) => !/lat|lon|36\.51/.test(r.url)),
    "ninguna vía lleva coordenadas: listado completo y filtro en local");
});

test("si el MITERD no responde se usa la alternativa; si su directa cae, su proxy", async () => {
  const directa = await G.fetchFuelData(async (url) => {
    if (url === G.API_URL) throw new TypeError("Failed to fetch");
    if (url === G.ALT_URL) return altResponse();
    throw new Error("no debería llegar aquí: " + url);
  });
  assert.equal(directa.via, "preciosgasolina.es");
  assert.equal(directa.source, "preciosgasolina");
  assert.equal(directa.stations.length, 3);

  const porProxy = await G.fetchFuelData(async (url) => {
    if (url === "https://proxy.cors.dev/" + G.ALT_URL) return altResponse();
    throw new TypeError("Failed to fetch"); /* MITERD caído y CSP sin el host nuevo */
  });
  assert.equal(porProxy.via, "proxy.cors.dev (preciosgasolina.es)");

  await assert.rejects(() => G.fetchFuelData(failFetch), (err) => {
    assert.match(err.message, /directa: sin conexión/);
    assert.match(err.message, /preciosgasolina\.es: sin conexión/);
    assert.match(err.message, /proxy\.cors\.dev \(preciosgasolina\.es\): sin conexión/);
    assert.match(err.message, /AllOrigins: sin conexión/);
    assert.doesNotMatch(err.message, /Failed to fetch/);
    return true;
  });
});

test("con la fuente alternativa el mapa funciona y la fuente se declara con su fecha", async () => {
  G._test.clearSessionCache();
  const root = fakeRoot();
  const fetchFn = async (url) => {
    if (url === G.ALT_URL) return altResponse();
    throw new TypeError("Failed to fetch");
  };
  G.mount(root, { coords: CENTRO, placeName: "Marbella", fetch: fetchFn, favorites: [] });
  await tick(30);
  const mapa = mapCard(root.innerHTML);
  assert.match(mapa, /data-map-total="2"/);
  assert.ok(mapa.includes(">1,419<") && mapa.includes(">1,459<"), "pastillas con precios de la alternativa");
  assert.match(mapa, /data-station="9002"[^>]*data-cheapest="1"/);
  assert.match(mapa, /Ruta a la más barata/);
  assert.match(mapa, /Precios de Gasolina hoy \(preciosgasolina\.es\), con datos del MITERD del 18 de diciembre de 2026/,
    "fuente y fecha junto al mapa");
  assert.match(root.innerHTML, /Precios de Gasolina hoy/);
  assert.match(root.innerHTML, /porque la fuente oficial no respondió/);
  assert.match(root.innerHTML, /se actualiza dos veces al día/);
  assert.match(root.innerHTML, /CC BY 4\.0/, "atribución de la licencia");
  assert.match(root.innerHTML, /tu ubicación exacta no se envía a ninguna de las dos fuentes/);
  /* 95 Premium no se publica en esa fuente: se declara, no se inventa. */
  root._handlers.change({ target: { id: "gasFuel", value: "gas95Premium" } });
  assert.match(root.innerHTML, /La fuente alternativa no publica la gasolina 95 Premium/);
  assert.match(root.innerHTML, /No hay gasolineras con precio para este carburante en este radio/);
  G.unmount();
  G._test.clearSessionCache();
});
