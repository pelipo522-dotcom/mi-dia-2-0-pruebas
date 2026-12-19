/* Puntos 7 y 8 (test.105): mapa con TODAS las gasolineras del radio
   y ruta a la más barata (gas.js); Palabra oculta diaria determinista,
   un intento diario guardado localmente y resultado compartible sin
   revelar la palabra (games.js). Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../gas.js");
await import("../games.js");
const Gas = globalThis.window.MiDiaGas;
const T = globalThis.window.MiDiaGames._test;
const gasSource = await readFile(new URL("../gas.js", import.meta.url), "utf8");
const gamesSource = await readFile(new URL("../games.js", import.meta.url), "utf8");

/* ---------- Punto 7: mapa completo del radio ---------- */
/* 300 estaciones ficticias dentro de ~9 km de un centro inventado,
   5 fuera del radio y 3 dentro sin precio para gas95. */
const CENTRO = { lat: 36.72, lon: -4.42 };
function estacionesFicticias() {
  const out = [];
  for (let i = 0; i < 300; i++) {
    out.push({
      id: "f" + i, brand: "FICTICIA " + i, locality: "Pueblo Ficticio",
      lat: CENTRO.lat + ((i % 20) - 10) * 0.004,
      lon: CENTRO.lon + (Math.floor(i / 20) - 7) * 0.005,
      prices: { gas95: 1.4 + (i % 50) * 0.002 }
    });
  }
  out[137].prices.gas95 = 1.299; /* la más barata, lejos en la lista */
  for (let i = 0; i < 5; i++) {
    out.push({ id: "lejos" + i, brand: "FICTICIA LEJOS", lat: 40.4 + i * 0.01, lon: -3.7,
      prices: { gas95: 1.1 } }); /* más baratas pero fuera del radio */
  }
  for (let i = 0; i < 3; i++) {
    out.push({ id: "sin" + i, brand: "FICTICIA SIN PRECIO", lat: CENTRO.lat, lon: CENTRO.lon,
      prices: { gas95: null } });
  }
  return out;
}

test("gas: el mapa recibe todas las del radio, no solo la página visible", () => {
  const stations = estacionesFicticias();
  const res = Gas.radiusStations(stations, CENTRO.lat, CENTRO.lon, "gas95", 10);
  assert.equal(res.total, 300);
  assert.equal(res.list.length, 300);
  assert.equal(res.excludedNoPrice, 3); /* solo cuentan las de dentro */
  const pagina = Gas.nearestStations(stations, CENTRO.lat, CENTRO.lon, "gas95", 10);
  assert.ok(pagina.list.length < 300, "la lista sí se pagina");
  assert.equal(pagina.total, 300);
});

test("gas: la más barata del radio es correcta y va destacada sin agrupar", () => {
  const res = Gas.radiusStations(estacionesFicticias(), CENTRO.lat, CENTRO.lon, "gas95", 10);
  const cheapest = Gas.cheapestStation(res.list);
  assert.equal(cheapest.station.id, "f137");
  assert.equal(cheapest.price, 1.299);
  assert.equal(res.list[0].station.id, "f137");
  const plan = Gas.planMapPoints(res.list, CENTRO.lat, CENTRO.lon, 10, 1, 0, 0);
  assert.equal(plan.total, 300);
  assert.equal(plan.clustered, true); /* cientos: se agrupa y se declara */
  assert.ok(plan.nodeCount < 300);
  assert.equal(plan.represented + plan.offscreen, 300);
  const nodoBarata = plan.nodes.find((n) => n.cheapest);
  assert.ok(nodoBarata, "la más barata se dibuja aparte");
  assert.equal(nodoBarata.kind, "point");
  assert.equal(nodoBarata.item.station.id, "f137");
  for (const nodo of plan.nodes) {
    if (nodo.kind === "cluster") {
      assert.ok(nodo.count >= 1);
      assert.equal(nodo.price, nodo.item.price); /* precio real, no inventado */
    }
  }
});

test("gas: con pocas, una pastilla por gasolinera y sin agrupar", () => {
  const res = Gas.radiusStations(estacionesFicticias().slice(0, 12),
    CENTRO.lat, CENTRO.lon, "gas95", 10);
  const plan = Gas.planMapPoints(res.list, CENTRO.lat, CENTRO.lon, 10, 1, 0, 0);
  assert.equal(plan.clustered, false);
  assert.equal(plan.nodes.length, res.list.length);
  assert.equal(plan.represented, res.list.length);
});

test("gas: pantalla declara agrupación, ruta a la más barata y fecha MITERD", () => {
  assert.match(gasSource, /se agrupan por cercanía/);
  assert.match(gasSource, /Ruta a la más barata/);
  assert.match(gasSource, /Precios oficiales MITERD del/);
  assert.match(gasSource, /no son en tiempo real/);
  assert.match(gasSource, /el mapa, no/);
  assert.doesNotMatch(gasSource.replace(/\/\*[\s\S]*?\*\//g, ""), /(?<![\w.])confirm\s*\(/);
});

/* ---------- Punto 8: Palabra oculta diaria ---------- */
test("palabra diaria: determinista por fecha local y distinta entre días", () => {
  assert.equal(T.dailyWordForDate("2026-12-19"), T.dailyWordForDate("2026-12-19"));
  assert.equal(T.dailyWordForDate(new Date(2026, 11, 19, 0, 1)),
    T.dailyWordForDate(new Date(2026, 11, 19, 23, 59)));
  assert.equal(T.localDateKey(new Date(2026, 0, 5, 12, 0)), "2026-01-05");
  const dias = [];
  for (let i = 0; i < 60; i++) {
    const d = new Date(2026, 11, 19 + i);
    dias.push(T.dailyWordForDate(d));
    if (i > 0) assert.notEqual(dias[i], dias[i - 1], "días consecutivos distintos");
  }
  assert.equal(new Set(dias).size, 60, "sin repetir en 60 días");
  for (const w of dias) assert.ok(T.WORD_SOLUTIONS.includes(w), w);
});

test("palabra diaria: un intento diario guardado localmente y restaurado", () => {
  const store = { data: {},
    getItem(k) { return this.data[k] ?? null; },
    setItem(k, v) { this.data[k] = v; } };
  let game = T.newDailyWordGame("2026-12-19");
  assert.equal(game.daily, true);
  const otra = T.WORD_SOLUTIONS.find((w) => w !== game.solution);
  game = T.applyWordGuess(game, otra).game;
  assert.equal(game.date, "2026-12-19"); /* applyWordGuess conserva la fecha */
  assert.equal(T.saveDailyWordGame(store, game), true);
  assert.ok(store.data[T.DAILY_KEY]);
  const restored = T.loadDailyWordGame(store, "2026-12-19");
  assert.deepEqual(restored.guesses, [otra]);
  assert.equal(restored.solution, game.solution);
  assert.equal(restored.status, "playing");
  /* Al día siguiente, partida nueva con otra palabra. */
  const manana = T.loadDailyWordGame(store, "2026-12-20");
  assert.deepEqual(manana.guesses, []);
  assert.notEqual(manana.solution, game.solution);
  /* Guardado corrupto o con intentos inválidos: se sanea, no rompe. */
  store.data[T.DAILY_KEY] = "{no es json";
  assert.deepEqual(T.loadDailyWordGame(store, "2026-12-19").guesses, []);
  const sucio = T.restoreDailyWordGame(
    { date: "2026-12-19", guesses: ["ZZZZZ", otra, otra, 42] }, "2026-12-19");
  assert.deepEqual(sucio.guesses, [otra]);
  assert.equal(T.saveDailyWordGame({ setItem() { throw new Error("sin sitio"); } }, game), false);
});

test("palabra diaria: compartible con rejilla de colores y sin la palabra", () => {
  let game = T.newDailyWordGame("2026-12-19");
  const otra = T.WORD_SOLUTIONS.find((w) => w !== game.solution);
  game = T.applyWordGuess(game, otra).game;
  game = T.applyWordGuess(game, game.solution).game;
  assert.equal(game.status, "won");
  const text = T.dailyShareText(game);
  assert.match(text, /Palabra oculta diaria · 19\/12\/2026/);
  assert.match(text, /2\/6/);
  assert.ok(text.includes("🟩🟩🟩🟩🟩"));
  assert.ok(!text.includes(game.solution), "no revela la solución");
  assert.ok(!text.includes(otra), "no revela los intentos");
  assert.doesNotMatch(text, /[A-ZÑ]{5}/);
  /* Derrota: X/6 y tampoco revela. */
  let lost = T.newDailyWordGame("2026-12-20");
  const fallos = T.WORD_SOLUTIONS.filter((w) => w !== lost.solution).slice(0, 6);
  for (const f of fallos) lost = T.applyWordGuess(lost, f).game;
  assert.equal(lost.status, "lost");
  const lostText = T.dailyShareText(lost);
  assert.match(lostText, /X\/6/);
  assert.ok(!lostText.includes(lost.solution));
});

test("palabra: diccionario ampliado y modo libre intacto", () => {
  const total = new Set([...T.WORD_SOLUTIONS, ...T.WORD_EXTRA]).size;
  assert.ok(total > 678, "más que las 678 de antes: " + total);
  assert.equal(new Set(T.WORD_SOLUTIONS).size, T.WORD_SOLUTIONS.length);
  assert.equal(T.WORD_EXTRA.filter((w) => T.WORD_SOLUTIONS.includes(w)).length, 0);
  for (const w of [...T.WORD_SOLUTIONS, ...T.WORD_EXTRA]) {
    assert.match(w, /^[A-ZÑ]{5}$/, w);
  }
  assert.equal(T.isValidWordGuess("PERRO"), true);
  const libre = T.applyWordGuess(T.newWordGame(null, "CASAS"), "CASAS");
  assert.equal(libre.event, "win");
  assert.match(gamesSource, /Palabra del día/);
  assert.match(gamesSource, /Modo libre/);
  assert.match(gamesSource, /navigator\.share/);
  assert.match(gamesSource, /clipboard\.writeText/);
  assert.doesNotMatch(gamesSource.replace(/\/\*[\s\S]*?\*\//g, ""), /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(gamesSource.replace(/\/\*[\s\S]*?\*\//g, ""), /(?<![\w.])prompt\s*\(/);
});
