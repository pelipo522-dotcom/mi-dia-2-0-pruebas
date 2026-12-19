import test from "node:test";
import assert from "node:assert/strict";

// places-map.js es un script clásico (IIFE) que expone window.MiDiaPlacesMap.
globalThis.window = globalThis.window || {};
await import("../places-map.js");
const { MiDiaPlacesMap } = globalThis.window;

// Datos totalmente ficticios, solo para probar las funciones puras.
const PLACES = [
  { id: "l1", title: "Playa de la Malagueta", date: "2026-12-01", address: "Málaga", category: "Playa", latitude: 36.718, longitude: -4.407 },
  { id: "l2", title: "Alcazaba", date: "2026-12-02", address: "Málaga", category: "Monumento", latitude: 36.721, longitude: -4.415 },
  { id: "l3", title: "Caminito del Rey", date: "2026-12-03", address: "Ardales", category: "Naturaleza", latitude: 36.915, longitude: -4.806 },
  { id: "l4", title: "Café del centro", date: "2026-12-04", address: "Málaga", category: "Café" }, // sin coordenadas
  { id: "l5", title: "Mirador raro", date: "2026-12-05", address: "Ninguna parte", latitude: 200, longitude: -4.4 }, // latitud imposible
  { id: "l6", title: "Plaza inventada", date: "2026-12-06", address: "Ninguna parte", latitude: "no-es-un-numero", longitude: 2 }, // latitud no numérica
];

test("expone VERSION, mount y las funciones puras", () => {
  assert.equal(MiDiaPlacesMap.VERSION, 1);
  assert.equal(typeof MiDiaPlacesMap.mount, "function");
  assert.equal(typeof MiDiaPlacesMap.validCoords, "function");
  assert.equal(typeof MiDiaPlacesMap.placesMapModel, "function");
  assert.equal(typeof MiDiaPlacesMap.placesMapHtml, "function");
  assert.ok(Object.isFrozen(MiDiaPlacesMap));
});

test("separa los lugares con coordenadas de los que no las tienen", () => {
  const model = MiDiaPlacesMap.placesMapModel(PLACES);
  assert.equal(model.total, 6);
  assert.equal(model.plottedCount, 3);
  assert.equal(model.unlocatedCount, 3);
  assert.deepEqual(model.plotted.map((p) => p.id), ["l1", "l2", "l3"]);
  assert.deepEqual(model.unlocated.map((p) => p.id), ["l4", "l5", "l6"]);
  assert.deepEqual(model.bounds, { minLat: 36.718, maxLat: 36.915, minLon: -4.806, maxLon: -4.407 });
});

test("las coordenadas relativas están entre 0 y 100, con el norte arriba", () => {
  const model = MiDiaPlacesMap.placesMapModel(PLACES);
  for (const p of model.plotted) {
    assert.ok(p.x >= 0 && p.x <= 100, "x fuera de rango: " + p.x);
    assert.ok(p.y >= 0 && p.y <= 100, "y fuera de rango: " + p.y);
  }
  // El lugar más al norte (Caminito, lat 36.915) queda arriba (y menor).
  const north = model.plotted.find((p) => p.id === "l3");
  const south = model.plotted.find((p) => p.id === "l1");
  assert.ok(north.y < south.y);
  // El lugar más al este (Malagueta, lon -4.407) queda a la derecha (x mayor).
  const east = model.plotted.find((p) => p.id === "l1");
  const west = model.plotted.find((p) => p.id === "l3");
  assert.ok(east.x > west.x);
  // Números de leyenda consecutivos desde 1.
  assert.deepEqual(model.plotted.map((p) => p.number), [1, 2, 3]);
});

test("un solo lugar queda centrado y varios en el mismo punto no rompen el mapa", () => {
  const single = MiDiaPlacesMap.placesMapModel([
    { id: "s1", title: "Solo", latitude: 40.4, longitude: -3.7 },
  ]);
  assert.deepEqual([single.plotted[0].x, single.plotted[0].y], [50, 50]);
  const same = MiDiaPlacesMap.placesMapModel([
    { id: "s1", title: "Uno", latitude: 40.4, longitude: -3.7 },
    { id: "s2", title: "Dos", latitude: 40.4, longitude: -3.7 },
  ]);
  assert.equal(same.plottedCount, 2);
  assert.deepEqual([same.plotted[0].x, same.plotted[0].y], [50, 50]);
  assert.deepEqual([same.plotted[1].x, same.plotted[1].y], [50, 50]);
});

test("validCoords acepta números y cadenas numéricas y rechaza lo demás", () => {
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: 36.7, longitude: -4.4 }), true);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: "36.7", longitude: "-4.4" }), true);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: 90, longitude: 180 }), true);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: -90, longitude: -180 }), true);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: 91, longitude: 0 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: 0, longitude: 181 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: "", longitude: 0 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: 36.7 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: null, longitude: 0 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({ latitude: "abc", longitude: 0 }), false);
  assert.equal(MiDiaPlacesMap.validCoords({}), false);
  assert.equal(MiDiaPlacesMap.validCoords(null), false);
});

test("el HTML pinta un SVG sin URLs externas y lista los lugares sin coordenadas", () => {
  const html = MiDiaPlacesMap.placesMapHtml(PLACES);
  assert.match(html, /<svg[^>]*viewBox="0 0 100 100"/);
  assert.match(html, /Playa de la Malagueta/);
  assert.match(html, /Caminito del Rey/);
  assert.match(html, /Sin coordenadas \(3\)/);
  assert.match(html, /Café del centro/);
  assert.match(html, /Mirador raro/);
  // Sin llamadas a ningún servidor: ni teselas, ni librerías, ni enlaces.
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script/);
  assert.doesNotMatch(html, /<img/);
});

test("con lugares pero sin coordenadas avisa de que no se puede dibujar el mapa", () => {
  const html = MiDiaPlacesMap.placesMapHtml([
    { id: "n1", title: "Sitio sin coords", date: "2026-12-01" },
  ]);
  assert.doesNotMatch(html, /<svg/);
  assert.match(html, /Sin lugares con coordenadas/);
  assert.match(html, /Sitio sin coords/);
});

test("sin lugares muestra el estado vacío y no dibuja nada", () => {
  const html = MiDiaPlacesMap.placesMapHtml([]);
  assert.doesNotMatch(html, /<svg/);
  assert.match(html, /Sin lugares todavía/);
  const model = MiDiaPlacesMap.placesMapModel([]);
  assert.deepEqual(model, { plotted: [], unlocated: [], bounds: null, total: 0, plottedCount: 0, unlocatedCount: 0 });
  const modelNull = MiDiaPlacesMap.placesMapModel(null);
  assert.equal(modelNull.total, 0);
});

test("escapa el HTML de los títulos y no modifica los datos", () => {
  const items = [
    { id: "e1", title: "<script>alert(1)</script>", date: "2026-12-01", latitude: 36.7, longitude: -4.4 },
  ];
  const before = JSON.stringify(items);
  const html = MiDiaPlacesMap.placesMapHtml(items);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
  assert.equal(JSON.stringify(items), before);
});

/* ---------- Punto 15: coordenadas automáticas ---------- */
// Respuesta simulada de Nominatim (ficticia en formato, sin red).
const NOMINATIM_OK = [
  { display_name: "Playa de la Malagueta, Málaga, España", lat: "36.7181234", lon: "-4.4075678" },
  { display_name: "Malagueta, otro sitio inventado", lat: "36.7200000", lon: "-4.4100000" },
  { display_name: "Resultado roto sin coordenadas", lat: "no-es-numero", lon: "" },
];

test("punto 15: expone las ayudas de coordenadas automáticas", () => {
  for (const name of ["roundCoord", "formatCoord", "geolocationErrorMessage",
    "requestCurrentPosition", "buildNominatimUrl", "parseNominatimResults",
    "geocodePlace", "coordToolsHtml", "attachCoordHelpers"]) {
    assert.equal(typeof MiDiaPlacesMap[name], "function", name);
  }
  assert.equal(MiDiaPlacesMap.NOMINATIM_SOURCE_LABEL, "OpenStreetMap Nominatim");
});

test("punto 15: roundCoord/formatCoord redondean a 6 decimales y rechazan basura", () => {
  assert.equal(MiDiaPlacesMap.roundCoord(36.7181234), 36.718123);
  assert.equal(MiDiaPlacesMap.roundCoord("-4.4075678"), -4.407568);
  assert.equal(MiDiaPlacesMap.roundCoord("abc"), null);
  assert.equal(MiDiaPlacesMap.formatCoord(36.7), "36.700000");
  assert.equal(MiDiaPlacesMap.formatCoord(null), ""); // nunca un 0,0 inventado
  assert.equal(MiDiaPlacesMap.roundCoord(""), null);
  assert.equal(MiDiaPlacesMap.roundCoord(null), null);
});

test("punto 15: geolocalización correcta devuelve coordenadas redondeadas", async () => {
  const fakeGeo = {
    getCurrentPosition(ok) { ok({ coords: { latitude: 36.7181234, longitude: -4.4075678 } }); },
  };
  const coords = await MiDiaPlacesMap.requestCurrentPosition({ geolocation: fakeGeo });
  assert.deepEqual(coords, { latitude: 36.718123, longitude: -4.407568 });
});

test("punto 15: permiso denegado, no disponible y timeout dan error visible en español", async () => {
  for (const [code, pattern] of [[1, /denegado el permiso/], [2, /No se ha podido determinar/], [3, /tardado demasiado/]]) {
    const fakeGeo = { getCurrentPosition(ok, fail) { fail({ code }); } };
    await assert.rejects(
      MiDiaPlacesMap.requestCurrentPosition({ geolocation: fakeGeo }),
      pattern,
    );
  }
  // Sin geolocalización en el navegador tampoco hay silencio.
  await assert.rejects(
    MiDiaPlacesMap.requestCurrentPosition({ geolocation: null }),
    /no permite consultar la ubicación|No se ha podido/,
  );
  // Coordenadas imposibles del GPS: se rechazan, no se rellenan.
  const badGeo = { getCurrentPosition(ok) { ok({ coords: { latitude: 200, longitude: 0 } }); } };
  await assert.rejects(
    MiDiaPlacesMap.requestCurrentPosition({ geolocation: badGeo }),
    /no es válida/,
  );
});

test("punto 15: la URL de Nominatim codifica la búsqueda y limita resultados", () => {
  const url = MiDiaPlacesMap.buildNominatimUrl("Playa de la Malagueta, Málaga");
  assert.match(url, /^https:\/\/nominatim\.openstreetmap\.org\/search\?/);
  assert.match(url, /format=jsonv2/);
  assert.match(url, /limit=5/);
  assert.match(url, /accept-language=es/);
  assert.ok(url.includes("q=" + encodeURIComponent("Playa de la Malagueta, Málaga")));
});

test("punto 15: parseNominatimResults valida y redondea, sin inventar coordenadas", () => {
  const results = MiDiaPlacesMap.parseNominatimResults(NOMINATIM_OK);
  assert.equal(results.length, 2); // el resultado roto se descarta
  assert.deepEqual(results[0], {
    label: "Playa de la Malagueta, Málaga, España",
    latitude: 36.718123, longitude: -4.407568,
  });
  assert.deepEqual(MiDiaPlacesMap.parseNominatimResults([]), []);
  assert.deepEqual(MiDiaPlacesMap.parseNominatimResults(null), []);
  assert.deepEqual(MiDiaPlacesMap.parseNominatimResults({ error: "x" }), []);
});

test("punto 15: geocodePlace hace UNA petición por llamada y devuelve resultados", async () => {
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    assert.match(url, /nominatim\.openstreetmap\.org/);
    return { ok: true, status: 200, json: async () => NOMINATIM_OK };
  };
  const outcome = await MiDiaPlacesMap.geocodePlace("Malagueta", { fetchImpl });
  assert.equal(calls, 1);
  assert.equal(outcome.results.length, 2);
  assert.equal(outcome.error, undefined);
});

test("punto 15: sin resultados, sin conexión o con error HTTP se dice y no se inventa nada", async () => {
  const empty = await MiDiaPlacesMap.geocodePlace("Sitio que no existe xyz", {
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => [] }),
  });
  assert.match(empty.error, /No se ha encontrado/);
  assert.match(empty.error, /No se ha rellenado nada/);
  assert.equal(empty.results, undefined);

  const offline = await MiDiaPlacesMap.geocodePlace("Malagueta", {
    fetchImpl: async () => { throw new TypeError("Failed to fetch"); },
  });
  assert.match(offline.error, /hace falta conexión/);

  const http = await MiDiaPlacesMap.geocodePlace("Malagueta", {
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => [] }),
  });
  assert.match(http.error, /no ha respondido bien \(error 503\)/);

  // Búsqueda demasiado corta: ni siquiera se hace la petición.
  let calls = 0;
  const short = await MiDiaPlacesMap.geocodePlace("ab", {
    fetchImpl: async () => { calls++; return { ok: true, json: async () => [] }; },
  });
  assert.match(short.error, /al menos 3 letras/);
  assert.equal(calls, 0);
});

test("punto 15: el HTML de las ayudas declara la fuente y los dos botones", () => {
  const html = MiDiaPlacesMap.coordToolsHtml();
  assert.match(html, /Usar mi ubicación/);
  assert.match(html, /Buscar coordenadas por nombre/);
  assert.match(html, /OpenStreetMap Nominatim/);
  assert.match(html, /necesita conexión/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /type="button"/); // nunca envía el formulario
});

/* Formulario falso mínimo para attachCoordHelpers: campos por nombre,
   caja insertada tras Longitud y clics delegados simulados. */
function fakePlaceForm(values = {}) {
  const fields = {};
  for (const name of ["title", "address", "latitude", "longitude"]) {
    fields[name] = { value: values[name] || "", parentElement: null };
  }
  let inserted = null;
  fields.longitude.parentElement = {
    insertAdjacentElement(position, el) { inserted = { position, el }; },
  };
  const statusEl = { textContent: "", className: "" };
  const resultsEl = { innerHTML: "" };
  const box = {
    className: "", innerHTML: "", _click: null,
    querySelector(sel) {
      if (sel === "[data-places-status]") return statusEl;
      if (sel === "[data-places-results]") return resultsEl;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { if (type === "click") box._click = fn; },
  };
  const form = {
    ownerDocument: {
      head: { appendChild() {} },
      getElementById() { return {}; }, // estilos ya inyectados
      createElement() { return box; },
    },
    querySelector(sel) {
      const m = sel.match(/\[name="(\w+)"\]/);
      if (m) return fields[m[1]] || null;
      return null;
    },
    appendChild() {},
  };
  const click = (attrs) => box._click({
    target: {
      closest(sel) {
        if (sel === "[data-places-result]" && attrs.result !== undefined) {
          return { getAttribute: () => String(attrs.result) };
        }
        if (sel === "[data-places-action]" && attrs.action) {
          return { getAttribute: () => attrs.action };
        }
        return null;
      },
    },
  });
  return { form, fields, statusEl, resultsEl, box, click, inserted: () => inserted };
}

test("punto 15: attachCoordHelpers inserta las ayudas tras Longitud y «Usar mi ubicación» rellena", async () => {
  const fake = fakePlaceForm({ title: "Sitio ficticio" });
  const toasts = [];
  const ok = MiDiaPlacesMap.attachCoordHelpers(fake.form, {
    toast: (m) => toasts.push(m),
    geolocation: { getCurrentPosition(done) { done({ coords: { latitude: 36.7181234, longitude: -4.4075678 } }); } },
  });
  assert.equal(ok, true);
  assert.equal(fake.inserted().position, "afterend");
  assert.match(fake.box.innerHTML, /Usar mi ubicación/);
  await fake.click({ action: "locate" });
  assert.equal(fake.fields.latitude.value, "36.718123");
  assert.equal(fake.fields.longitude.value, "-4.407568");
  assert.match(fake.statusEl.textContent, /Ubicación obtenida/);
  assert.ok(toasts.length >= 1);
});

test("punto 15: permiso denegado en el formulario: error visible y campos intactos", async () => {
  const fake = fakePlaceForm({ title: "Sitio ficticio" });
  const toasts = [];
  MiDiaPlacesMap.attachCoordHelpers(fake.form, {
    toast: (m) => toasts.push(m),
    geolocation: { getCurrentPosition(done, fail) { fail({ code: 1 }); } },
  });
  await fake.click({ action: "locate" });
  assert.equal(fake.fields.latitude.value, "");
  assert.equal(fake.fields.longitude.value, "");
  assert.match(fake.statusEl.textContent, /denegado el permiso/);
  assert.match(fake.statusEl.className, /places-coord-error/);
  assert.ok(toasts.some((m) => /denegado el permiso/.test(m)));
});

test("punto 15: buscar por nombre con varios resultados deja elegir y rellena al tocar", async () => {
  const fake = fakePlaceForm({ title: "Malagueta", address: "Playa de la Malagueta, Málaga" });
  MiDiaPlacesMap.attachCoordHelpers(fake.form, {
    toast: () => {},
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => NOMINATIM_OK }),
  });
  await fake.click({ action: "geocode" });
  assert.match(fake.statusEl.textContent, /2 sitios parecidos/);
  assert.match(fake.resultsEl.innerHTML, /data-places-result="0"/);
  assert.equal(fake.fields.latitude.value, ""); // aún no se ha elegido
  await fake.click({ result: 1 });
  assert.equal(fake.fields.latitude.value, "36.720000");
  assert.equal(fake.fields.longitude.value, "-4.410000");
  assert.match(fake.statusEl.textContent, /rellenadas desde OpenStreetMap Nominatim/);
});

test("punto 15: buscar sin nombre ni dirección avisa sin hacer petición", async () => {
  const fake = fakePlaceForm({});
  let calls = 0;
  MiDiaPlacesMap.attachCoordHelpers(fake.form, {
    toast: () => {},
    fetchImpl: async () => { calls++; return { ok: true, json: async () => [] }; },
  });
  await fake.click({ action: "geocode" });
  assert.equal(calls, 0);
  assert.match(fake.statusEl.textContent, /al menos 3 letras/);
  assert.match(fake.statusEl.className, /places-coord-error/);
});

test("punto 15: attachCoordHelpers sin campos de coordenadas no toca el formulario", () => {
  assert.equal(MiDiaPlacesMap.attachCoordHelpers(null), false);
  assert.equal(MiDiaPlacesMap.attachCoordHelpers({ querySelector: () => null }), false);
});
