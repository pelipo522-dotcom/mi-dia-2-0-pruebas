/* Pruebas del juego de Memoria (memory.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   memory.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../memory.js");
const Memory = globalThis.window.MiDiaMemory;

/* Generador pseudoaleatorio con semilla, para barajas reproducibles. */
function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* Almacenamiento falso tipo localStorage. */
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}

/* Raíz falsa mínima para probar que mount pinta la UI. */
function fakeRoot() {
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener() {},
    querySelector() { return null; }
  };
}

test("expone el contrato de integración", () => {
  assert.equal(Memory.VERSION, 1);
  assert.equal(typeof Memory.mount, "function");
  assert.equal(typeof Memory.createDeck, "function");
  assert.equal(typeof Memory.isMatch, "function");
  assert.equal(typeof Memory.flipCard, "function");
  assert.equal(typeof Memory.resolveMismatch, "function");
  assert.equal(typeof Memory.formatTime, "function");
  assert.equal(typeof Memory.isBetterScore, "function");
});

test("createDeck con número crea exactamente 2 cartas de cada símbolo", () => {
  const deck = Memory.createDeck(8, seededRng(42));
  assert.equal(deck.length, 16);
  const counts = {};
  deck.forEach((c) => { counts[c.symbol] = (counts[c.symbol] || 0) + 1; });
  assert.equal(Object.keys(counts).length, 8);
  for (const symbol of Object.keys(counts)) assert.equal(counts[symbol], 2);
  const ids = new Set(deck.map((c) => c.id));
  assert.equal(ids.size, 16); /* cada carta tiene id propio */
});

test("createDeck con lista de símbolos usa esos símbolos", () => {
  const deck = Memory.createDeck(["🍎", "🍐", "🍊"], seededRng(7));
  assert.equal(deck.length, 6);
  assert.deepEqual(deck.map((c) => c.symbol).sort(), ["🍊", "🍊", "🍎", "🍎", "🍐", "🍐"]);
});

test("createDeck con la misma semilla da la misma baraja y sin ella varía el orden", () => {
  const a = Memory.createDeck(8, seededRng(123));
  const b = Memory.createDeck(8, seededRng(123));
  assert.deepEqual(a, b);
  const c = Memory.createDeck(8, seededRng(999));
  assert.notDeepEqual(a.map((x) => x.symbol), c.map((x) => x.symbol));
});

test("createDeck rechaza parejas inválidas o símbolos repetidos", () => {
  assert.throws(() => Memory.createDeck(1));
  assert.throws(() => Memory.createDeck(13));
  assert.throws(() => Memory.createDeck(["🍎"]));
  assert.throws(() => Memory.createDeck(["🍎", "🍎", "🍐"]));
  assert.throws(() => Memory.createDeck("ocho"));
  assert.doesNotThrow(() => Memory.createDeck(2));
  assert.doesNotThrow(() => Memory.createDeck(12));
});

test("isMatch: mismo símbolo y cartas distintas es pareja; una carta consigo misma no", () => {
  assert.equal(Memory.isMatch({ id: "m0a", symbol: "🐶" }, { id: "m0b", symbol: "🐶" }), true);
  assert.equal(Memory.isMatch({ id: "m0a", symbol: "🐶" }, { id: "m0a", symbol: "🐶" }), false);
  assert.equal(Memory.isMatch({ id: "m0a", symbol: "🐶" }, { id: "m1a", symbol: "🐱" }), false);
  assert.equal(Memory.isMatch(null, { id: "m0a", symbol: "🐶" }), false);
  assert.equal(Memory.isMatch(undefined, undefined), false);
});

test("flipCard: una pareja acertada suma 1 movimiento y la deja emparejada", () => {
  const deck = [
    { id: "a1", symbol: "🐶" }, { id: "a2", symbol: "🐶" },
    { id: "b1", symbol: "🐱" }, { id: "b2", symbol: "🐱" }
  ];
  let game = Memory._test.newGame(deck);
  let r1 = Memory.flipCard(game, 0);
  assert.equal(r1.event, "flip");
  assert.equal(r1.game.moves, 0);
  let r2 = Memory.flipCard(r1.game, 1);
  assert.equal(r2.event, "match");
  assert.equal(r2.game.moves, 1);
  assert.deepEqual(r2.game.matched, ["a1", "a2"]);
  assert.deepEqual(r2.game.flipped, []);
  assert.equal(r2.game.won, false);
  /* flipCard no modifica el juego recibido */
  assert.deepEqual(game.flipped, []);
});

test("flipCard: una pareja fallida bloquea el juego hasta resolveMismatch", () => {
  const deck = [
    { id: "a1", symbol: "🐶" }, { id: "a2", symbol: "🐶" },
    { id: "b1", symbol: "🐱" }, { id: "b2", symbol: "🐱" }
  ];
  let game = Memory._test.newGame(deck);
  game = Memory.flipCard(game, 0).game;
  const r = Memory.flipCard(game, 2);
  assert.equal(r.event, "mismatch");
  assert.equal(r.game.moves, 1);
  assert.equal(r.game.lock, true);
  assert.equal(Memory.flipCard(r.game, 3).event, "ignored");
  const cleared = Memory.resolveMismatch(r.game);
  assert.deepEqual(cleared.flipped, []);
  assert.equal(cleared.lock, false);
  assert.equal(cleared.moves, 1);
  assert.deepEqual(cleared.matched, []);
});

test("flipCard: encontrar la última pareja gana la partida", () => {
  const deck = [{ id: "a1", symbol: "🐶" }, { id: "a2", symbol: "🐶" }];
  let game = Memory._test.newGame(deck);
  game = Memory.flipCard(game, 0).game;
  const r = Memory.flipCard(game, 1);
  assert.equal(r.event, "win");
  assert.equal(r.game.won, true);
  assert.equal(r.game.moves, 1);
  assert.equal(Memory.flipCard(r.game, 0).event, "ignored");
});

test("flipCard ignora índices no válidos, cartas boca arriba y cartas ya emparejadas", () => {
  const deck = [
    { id: "a1", symbol: "🐶" }, { id: "a2", symbol: "🐶" },
    { id: "b1", symbol: "🐱" }, { id: "b2", symbol: "🐱" }
  ];
  let game = Memory._test.newGame(deck);
  assert.equal(Memory.flipCard(game, -1).event, "ignored");
  assert.equal(Memory.flipCard(game, 4).event, "ignored");
  assert.equal(Memory.flipCard(game, 1.5).event, "ignored");
  game = Memory.flipCard(game, 0).game;
  assert.equal(Memory.flipCard(game, 0).event, "ignored");
  game = Memory.flipCard(game, 1).game; /* pareja a1-a2 */
  assert.equal(Memory.flipCard(game, 0).event, "ignored");
});

test("formatTime muestra minutos y segundos con dos cifras", () => {
  assert.equal(Memory.formatTime(0), "0:00");
  assert.equal(Memory.formatTime(7), "0:07");
  assert.equal(Memory.formatTime(65), "1:05");
  assert.equal(Memory.formatTime(600), "10:00");
  assert.equal(Memory.formatTime(-5), "0:00");
});

test("isBetterScore: menos movimientos gana; a igualdad, menos tiempo", () => {
  assert.equal(Memory.isBetterScore({ moves: 10, seconds: 60 }, null), true);
  assert.equal(Memory.isBetterScore({ moves: 9, seconds: 90 }, { moves: 10, seconds: 30 }), true);
  assert.equal(Memory.isBetterScore({ moves: 10, seconds: 25 }, { moves: 10, seconds: 30 }), true);
  assert.equal(Memory.isBetterScore({ moves: 10, seconds: 30 }, { moves: 10, seconds: 30 }), false);
  assert.equal(Memory.isBetterScore({ moves: 11, seconds: 5 }, { moves: 10, seconds: 90 }), false);
  assert.equal(Memory.isBetterScore(null, { moves: 10, seconds: 30 }), false);
  assert.equal(Memory.isBetterScore({ moves: "diez", seconds: 30 }, null), false);
});

test("la mejor puntuación se guarda y se lee del almacenamiento local", () => {
  const storage = fakeStorage();
  assert.equal(Memory.loadBestScore(storage), null);
  assert.equal(Memory.saveBestScore(storage, { moves: 14, seconds: 72, date: "2026-12-10" }), true);
  assert.deepEqual(Memory.loadBestScore(storage), { moves: 14, seconds: 72, date: "2026-12-10" });
  assert.equal(Memory.saveBestScore(storage, { moves: "x", seconds: 1 }), false);
  const broken = fakeStorage();
  broken.getItem = () => "{no es json";
  assert.equal(Memory.loadBestScore(broken), null);
  assert.equal(Memory.loadBestScore(null), null);
  assert.equal(Memory.saveBestScore(null, { moves: 1, seconds: 1 }), false);
});

test("mount pinta la rejilla, las estadísticas y el selector de dificultad", () => {
  const root = fakeRoot();
  const toasts = [];
  Memory.mount(root, { toast: (m) => toasts.push(m), esc: (s) => String(s) });
  assert.match(root.innerHTML, /Memoria/);
  assert.match(root.innerHTML, /Movimientos/);
  assert.match(root.innerHTML, /Tiempo/);
  assert.match(root.innerHTML, /Mejor puntuación/);
  assert.match(root.innerHTML, /memoryDifficulty/);
  assert.match(root.innerHTML, /data-memory-card="0"/);
  assert.match(root.innerHTML, /data-memory-card="15"/); /* normal: 8 parejas = 16 cartas */
  assert.match(root.innerHTML, /Nueva partida/);
});

test("mount muestra la mejor puntuación que le pasa la app", () => {
  const root = fakeRoot();
  Memory.mount(root, { bestScore: { moves: 12, seconds: 45, date: "2026-12-10" }, toast: () => {}, esc: (s) => String(s) });
  assert.match(root.innerHTML, /12 movimientos · 0:45/);
});

test("el módulo es local: no usa fetch ni diálogos nativos del navegador", async () => {
  const src = await readFile(new URL("../memory.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /api\.confirm/);
  assert.match(src, /mi-dia-memory-best/);
});
