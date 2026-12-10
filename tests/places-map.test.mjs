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
