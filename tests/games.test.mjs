/* Pruebas del hub de Juegos (games.js, test.97).
   Solo datos ficticios. games.js es un script clásico, así que se carga
   con import dinámico después de preparar globalThis.window y los tres
   juegos (aquí, dobles de prueba que registran sus montajes). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
const calls = { memory: [], sudoku: [], quiz: [], decide: [] };
globalThis.window.MiDiaMemory = { mount(root, deps) { calls.memory.push({ root, deps }); } };
globalThis.window.MiDiaSudoku = { mount(root, deps) { calls.sudoku.push({ root, deps }); } };
globalThis.window.MiDiaQuiz = { mount(root, deps) { calls.quiz.push({ root, deps }); } };
globalThis.window.MiDiaDecide = { mount(root, deps) { calls.decide.push({ root, deps }); } };
await import("../games.js");
const G = globalThis.window.MiDiaGames;
const source = await readFile(new URL("../games.js", import.meta.url), "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

test("expone window.MiDiaGames con VERSION 1, mount y las cuatro pestañas", () => {
  assert.equal(typeof G, "object");
  assert.equal(G.VERSION, 1);
  assert.equal(typeof G.mount, "function");
  assert.deepEqual(G._test.TABS.map((t) => t.id), ["memory", "sudoku", "quiz", "decide"]);
  assert.equal(G._test.TABS[3].label, "🎲 A suertes");
});

test("el hub es local: sin peticiones de red ni diálogos nativos, con nota LOPD", () => {
  assert.doesNotMatch(code, /fetch\s*\(/);
  assert.doesNotMatch(code, /XMLHttpRequest/);
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
  assert.doesNotMatch(code, /alert\s*\(/);
  assert.match(source, /LOPD/);
});

/* ---------- Raíz falsa ---------- */
function fakeRoot() {
  const els = {};
  function elFor(sel) {
    if (!els[sel]) {
      els[sel] = {
        hidden: false,
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
        getAttribute() { return null; }, setAttribute() {}, closest() { return null; }
      };
    }
    return els[sel];
  }
  const buttons = G._test.TABS.map((t) => ({
    _tab: t.id,
    classList: { toggle() {}, add() {}, remove() {} },
    getAttribute(n) { return n === "data-games-tab" ? this._tab : null; }
  }));
  const handlers = {};
  return {
    innerHTML: "", _gamesMounted: false, _gamesBound: false,
    querySelector(sel) { return elFor(sel); },
    querySelectorAll(sel) { return sel === "[data-games-tab]" ? buttons : []; },
    addEventListener(type, fn) { handlers[type] = fn; },
    _handlers: handlers, _buttons: buttons, _els: els
  };
}
function resetCalls() { for (const k of Object.keys(calls)) calls[k].length = 0; }

test("mount pinta las cuatro pestañas y monta cada juego una sola vez", () => {
  resetCalls();
  const root = fakeRoot();
  const game = { id: "g1", level: "medio" };
  let savedGame = null;
  G.mount(root, {
    game, onGame: async (g) => { savedGame = g; },
    decideOptions: ["Pizza", "Tortilla"], onDecideOptions: async () => {},
    confirm: () => {}, toast: () => {}, esc: (s) => String(s)
  });
  for (const label of ["Memoria", "Sudoku", "Quiz", "A suertes"]) {
    assert.match(root.innerHTML, new RegExp(label), "Falta la pestaña " + label);
  }
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
  assert.equal(calls.sudoku[0].deps.game, game);
  assert.equal(typeof calls.sudoku[0].deps.onGame, "function");
  assert.deepEqual(calls.decide[0].deps.decideOptions, ["Pizza", "Tortilla"]);
  assert.equal(typeof calls.decide[0].deps.onDecideOptions, "function");
  assert.equal(savedGame, null);
  /* Memoria visible al entrar; el resto oculto. */
  assert.equal(root._els["#gameMemoryRoot"].hidden, false);
  assert.equal(root._els["#gameSudokuRoot"].hidden, true);
  assert.equal(root._els["#gameQuizRoot"].hidden, true);
  assert.equal(root._els["#gameDecideRoot"].hidden, true);
});

test("cambiar de pestaña muestra ese juego y oculta los demás, sin remontar", () => {
  resetCalls();
  const root = fakeRoot();
  G.mount(root, {});
  root._handlers.click({ target: { closest: () => root._buttons[3] } });
  assert.equal(root._els["#gameDecideRoot"].hidden, false);
  assert.equal(root._els["#gameMemoryRoot"].hidden, true);
  assert.equal(root._els["#gameSudokuRoot"].hidden, true);
  assert.equal(root._els["#gameQuizRoot"].hidden, true);
  root._handlers.click({ target: { closest: () => root._buttons[1] } });
  assert.equal(root._els["#gameSudokuRoot"].hidden, false);
  assert.equal(root._els["#gameDecideRoot"].hidden, true);
  /* Ningún juego se ha vuelto a montar al cambiar de pestaña. */
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
});

test("volver a montar la misma raíz no reinicia los juegos", () => {
  resetCalls();
  const root = fakeRoot();
  G.mount(root, {});
  G.mount(root, {});
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
});
