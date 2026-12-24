/* Pruebas del hub de Juegos y de los cinco minijuegos nuevos
   (games.js): Palabra oculta, Ahorcado, Cálculo rápido, Simón dice y
   Tres en raya, además de Memoria, Sudoku, Quiz y «A suertes».
   Solo datos ficticios. games.js es un script clásico, así que se carga
   con import dinámico después de preparar globalThis.window y los
   juegos externos (aquí, dobles de prueba que registran sus montajes).
   El azar de las pruebas usa un RNG con semilla para que sean
   deterministas. */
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
const T = G._test;
const source = await readFile(new URL("../games.js", import.meta.url), "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("expone window.MiDiaGames con VERSION 2, menú y las diez pestañas de juego", () => {
  assert.equal(typeof G, "object");
  assert.equal(G.VERSION, 2);
  assert.equal(typeof G.mount, "function");
  assert.equal(typeof G.showTab, "function");
  assert.deepEqual(T.TABS.map((t) => t.id),
    ["menu", "palabra", "ahorcado", "calculo", "simon", "tres", "memory", "sudoku", "quiz", "decide", "mas"]);
  assert.equal(T.TABS[0].label, "🎮 Menú");
  assert.equal(T.TABS[9].label, "🎲 A suertes");
  assert.deepEqual(T.MENU_CARDS.map((c) => c.name),
    ["Palabra oculta", "Ahorcado", "Cálculo rápido", "Simón dice", "Tres en raya",
     "Memoria", "Sudoku", "Quiz", "A suertes", "Más juegos"]);
});

test("el hub es local: sin red ni diálogos nativos, con nota LOPD y guardado local", () => {
  assert.doesNotMatch(code, /fetch\s*\(/);
  assert.doesNotMatch(code, /XMLHttpRequest/);
  assert.doesNotMatch(code, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(code, /(?<![\w.])prompt\s*\(/);
  assert.doesNotMatch(code, /(?<![\w.])alert\s*\(/);
  assert.match(source, /LOPD/);
  assert.equal(T.BEST_KEY, "mi-dia-games-best-v1");
});

/* ---------- Raíz falsa ---------- */
function fakeRoot() {
  const els = {};
  function elFor(sel) {
    if (!els[sel]) {
      els[sel] = {
        innerHTML: "", hidden: false, textContent: "",
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
        getAttribute() { return null; }, setAttribute() {}, closest() { return null; }
      };
    }
    return els[sel];
  }
  const buttons = T.TABS.map((t) => ({
    _tab: t.id,
    classList: { toggle() {}, add() {}, remove() {} },
    getAttribute(n) { return n === "data-games-tab" ? this._tab : null; },
    setAttribute() {},
    closest() { return this; }
  }));
  const handlers = {};
  return {
    innerHTML: "", _gamesMounted: false, _gamesBound: false, isConnected: true,
    querySelector(sel) { return elFor(sel); },
    querySelectorAll(sel) { return sel === "[data-games-tab]" ? buttons : []; },
    addEventListener(type, fn) { handlers[type] = fn; },
    scrollIntoView() {},
    _handlers: handlers, _buttons: buttons, _els: els
  };
}
function fakeButton(attrs) {
  return {
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null; },
    closest() { return this; }
  };
}
function click(root, attrs) {
  root._handlers.click({ target: fakeButton(attrs) });
}
function resetCalls() { for (const k of Object.keys(calls)) calls[k].length = 0; }

test("mount pinta menú y pestañas, monta los juegos externos una vez y abre el menú", () => {
  resetCalls();
  G.showTab("menu");
  const root = fakeRoot();
  const game = { id: "g1", level: "medio" };
  G.mount(root, {
    game, onGame: async () => {},
    decideOptions: ["Pizza", "Tortilla"], onDecideOptions: async () => {},
    confirm: async () => true, toast: () => {}, esc: (s) => String(s)
  });
  for (const label of ["Menú", "Palabra", "Ahorcado", "Cálculo", "Simón", "Tres en raya",
                       "Memoria", "Sudoku", "Quiz", "A suertes", "Más juegos"]) {
    assert.match(root.innerHTML, new RegExp(label), "Falta la pestaña " + label);
  }
  const menuHtml = root._els["#gameMenuRoot"].innerHTML;
  for (const name of ["Palabra oculta", "Ahorcado", "Cálculo rápido", "Simón dice",
                      "Tres en raya", "Memoria", "Sudoku", "Quiz", "A suertes", "Más juegos"]) {
    assert.match(menuHtml, new RegExp(name), "Falta la tarjeta " + name);
  }
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
  assert.equal(calls.sudoku[0].deps.game, game);
  assert.equal(typeof calls.sudoku[0].deps.onGame, "function");
  assert.deepEqual(calls.decide[0].deps.decideOptions, ["Pizza", "Tortilla"]);
  /* El menú visible al entrar; el resto oculto pero ya pintado. */
  assert.equal(root._els["#gameMenuRoot"].hidden, false);
  assert.equal(root._els["#gamePalabraRoot"].hidden, true);
  assert.match(root._els["#gamePalabraRoot"].innerHTML, /Palabra oculta/);
  assert.match(root._els["#gameAhorcadoRoot"].innerHTML, /Ahorcado/);
  assert.match(root._els["#gameCalculoRoot"].innerHTML, /Cálculo rápido/);
  assert.match(root._els["#gameSimonRoot"].innerHTML, /Simón dice/);
  assert.match(root._els["#gameTresRoot"].innerHTML, /Tres en raya/);
});

test("cambiar de pestaña y abrir desde el menú muestra ese juego sin remontar", () => {
  resetCalls();
  const root = fakeRoot();
  G.mount(root, { confirm: async () => true, toast: () => {}, esc: (s) => String(s) });
  click(root, { "data-games-open": "palabra" });
  assert.equal(root._els["#gamePalabraRoot"].hidden, false);
  assert.equal(root._els["#gameMenuRoot"].hidden, true);
  click(root, { "data-games-action": "menu" });
  assert.equal(root._els["#gameMenuRoot"].hidden, false);
  assert.equal(root._els["#gamePalabraRoot"].hidden, true);
  root._handlers.click({ target: root._buttons[9] });
  assert.equal(root._els["#gameDecideRoot"].hidden, false);
  assert.equal(root._els["#gameMenuRoot"].hidden, true);
  root._handlers.click({ target: root._buttons[7] });
  assert.equal(root._els["#gameSudokuRoot"].hidden, false);
  assert.equal(root._els["#gameDecideRoot"].hidden, true);
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
  G.showTab("menu");
});

test("volver a montar la misma raíz no reinicia los juegos externos", () => {
  resetCalls();
  const root = fakeRoot();
  G.mount(root, {});
  G.mount(root, {});
  assert.equal(calls.memory.length, 1);
  assert.equal(calls.sudoku.length, 1);
  assert.equal(calls.quiz.length, 1);
  assert.equal(calls.decide.length, 1);
});

/* ---------- Palabra oculta ---------- */
test("palabra: diccionario local amplio, sin duplicados y con Ñ", () => {
  assert.ok(T.WORD_SOLUTIONS.length >= 200, "al menos 200 soluciones");
  assert.equal(new Set(T.WORD_SOLUTIONS).size, T.WORD_SOLUTIONS.length);
  assert.equal(new Set(T.WORD_EXTRA).size, T.WORD_EXTRA.length);
  for (const word of T.WORD_SOLUTIONS.concat(T.WORD_EXTRA)) {
    assert.match(word, /^[A-ZÑ]{5}$/, word);
  }
  const overlap = T.WORD_EXTRA.filter((w) => T.WORD_SOLUTIONS.includes(w));
  assert.deepEqual(overlap, []);
  assert.ok(T.WORD_SOLUTIONS.some((w) => w.includes("Ñ")), "hay soluciones con Ñ");
  assert.equal(T.isValidWordGuess("casas"), true);
  assert.equal(T.isValidWordGuess("ÁRBOL"), true);
  assert.equal(T.isValidWordGuess("ZZZZZ"), false);
  assert.equal(T.isValidWordGuess("CASA"), false);
  assert.equal(T.normalizeWord("pingüino"), "PINGUINO");
  assert.equal(T.normalizeWord("niño"), "NIÑO");
});

test("palabra: evaluación con letras duplicadas", () => {
  assert.deepEqual(T.evaluateWordGuess("CASAS", "CASAS"),
    ["correct", "correct", "correct", "correct", "correct"]);
  assert.deepEqual(T.evaluateWordGuess("SACAS", "CASAS"),
    ["present", "correct", "present", "correct", "correct"]);
  /* La A extra no se marca: la solución solo tiene una A y ya está en su sitio. */
  assert.deepEqual(T.evaluateWordGuess("AAAAA", "ABETO"),
    ["correct", "absent", "absent", "absent", "absent"]);
  assert.deepEqual(T.evaluateWordGuess("ALASA", "ALAMO"),
    ["correct", "correct", "correct", "absent", "absent"]);
  assert.deepEqual(T.evaluateWordGuess("PERRO", "CASAS"),
    ["absent", "absent", "absent", "absent", "absent"]);
});

test("palabra: victoria, derrota e intentos que no cuentan", () => {
  let game = T.newWordGame(seededRng(7), "CASAS");
  let result = T.applyWordGuess(game, "ZZZZZ");
  assert.equal(result.event, "invalid");
  assert.equal(result.game.guesses.length, 0);
  assert.match(result.message, /no está en el diccionario/);
  result = T.applyWordGuess(game, "CAS");
  assert.equal(result.event, "short");
  assert.equal(result.game.guesses.length, 0);
  result = T.applyWordGuess(game, "ABETO");
  assert.equal(result.event, "ok");
  game = result.game;
  result = T.applyWordGuess(game, "ABETO");
  assert.equal(result.event, "invalid");
  assert.equal(result.game.guesses.length, 1);
  result = T.applyWordGuess(game, "CASAS");
  assert.equal(result.event, "win");
  assert.equal(result.game.status, "won");
  assert.equal(T.applyWordGuess(result.game, "PERRO").event, "ignored");
  /* El juego recibido no se modifica. */
  assert.equal(game.guesses.length, 1);

  /* Seis intentos válidos distintos agotan la partida. */
  let losing = T.newWordGame(null, "CASAS");
  for (const guess of ["ABETO", "ACERO", "ACTOR", "ADIOS", "AGUJA", "AHORA"]) {
    assert.equal(T.isValidWordGuess(guess), true, guess);
    losing = T.applyWordGuess(losing, guess).game;
  }
  assert.equal(losing.guesses.length, 6);
  assert.equal(losing.status, "lost");

  const keys = T.wordKeyboardState({ solution: "CASAS", guesses: ["SACAS", "PERRO"] });
  assert.equal(keys.A, "correct");
  assert.equal(keys.C, "present");
  assert.equal(keys.P, "absent");
});

/* ---------- Ahorcado ---------- */
test("ahorcado: categorías, aciertos con tilde, victoria y derrota", () => {
  assert.ok(T.HANGMAN_ENTRIES.length >= 80);
  const categories = new Set(T.HANGMAN_ENTRIES.map((e) => e[0]));
  assert.ok(categories.has("Lengua y literatura"));
  assert.ok(categories.size >= 5);
  assert.equal(new Set(T.HANGMAN_ENTRIES.map((e) => e[1])).size, T.HANGMAN_ENTRIES.length);
  for (const [, word] of T.HANGMAN_ENTRIES) {
    assert.equal(T.normalizeWord(word).length, word.length, word);
    assert.ok(word.length >= 4, word);
  }
  let game = T.newHangmanGame(null, ["Lengua y literatura", "METÁFORA"]);
  assert.deepEqual(T.hangmanMasked(game), ["_", "_", "_", "_", "_", "_", "_", "_"]);
  let result = T.guessHangmanLetter(game, "A");
  assert.equal(result.event, "hit");
  game = result.game;
  /* La A revela también la Á. */
  assert.deepEqual(T.hangmanMasked(game), ["_", "_", "_", "Á", "_", "_", "_", "A"]);
  assert.equal(T.guessHangmanLetter(game, "A").event, "repeated");
  assert.equal(T.guessHangmanLetter(game, "Z").event, "miss");
  for (const letter of ["M", "E", "T", "F", "O", "R"]) {
    game = T.guessHangmanLetter(game, letter).game;
  }
  assert.equal(game.status, "won");
  assert.equal(T.guessHangmanLetter(game, "B").event, "ignored");

  let losing = T.newHangmanGame(null, ["Prueba", "VERSO"]);
  for (const letter of ["A", "B", "C", "D", "F", "G", "H"]) {
    losing = T.guessHangmanLetter(losing, letter).game;
  }
  assert.equal(losing.errors, T.HANGMAN_MAX_ERRORS);
  assert.equal(losing.status, "lost");
  assert.deepEqual(T.hangmanMasked(losing), ["V", "E", "R", "S", "O"]);
});

/* ---------- Cálculo rápido ---------- */
test("cálculo: preguntas válidas en los tres niveles con RNG con semilla", () => {
  for (const level of ["facil", "normal", "dificil"]) {
    const rng = seededRng(1234);
    for (let i = 0; i < 300; i++) {
      const q = T.makeMathQuestion(level, rng);
      assert.equal(q.level, level);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0, q.text);
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.options.includes(q.answer));
      assert.ok(q.options.every((o) => Number.isInteger(o) && o >= 0));
      assert.match(q.text, /\d/);
    }
  }
  assert.equal(T.makeMathQuestion("inventado", seededRng(1)).level, "normal");
});

test("cálculo: puntuación, racha con bonus y fallo que la corta", () => {
  let game = T.newMathGame("normal");
  assert.equal(T.applyMathAnswer(game, 0).event, "ignored");
  game.status = "playing";
  game.question = { text: "2 + 2", answer: 4, options: [3, 4, 5, 6] };
  let result = T.applyMathAnswer(game, 4);
  assert.equal(result.event, "correct");
  assert.equal(result.points, 10);
  game = result.game;
  game.question = { text: "3 + 3", answer: 6, options: [5, 6, 7, 8] };
  game = T.applyMathAnswer(game, 6).game;
  game.question = { text: "4 + 4", answer: 8, options: [7, 8, 9, 10] };
  result = T.applyMathAnswer(game, 8);
  assert.equal(result.points, 15, "tercer acierto seguido con bonus");
  game = result.game;
  assert.equal(game.score, 35);
  assert.equal(game.bestStreak, 3);
  game.question = { text: "5 + 5", answer: 10, options: [9, 10, 11, 12] };
  result = T.applyMathAnswer(game, 9);
  assert.equal(result.event, "wrong");
  assert.match(result.message, /5 \+ 5 = 10/);
  assert.equal(result.game.streak, 0);
  assert.equal(result.game.score, 35);
});

/* ---------- Simón dice ---------- */
test("simón: secuencia, progreso, ronda completada y fin", () => {
  const rng = seededRng(42);
  let game = T.extendSimon(T.newSimonGame(), rng);
  assert.equal(game.sequence.length, 1);
  assert.equal(game.status, "showing");
  assert.ok(T.SIMON_PADS.some((p) => p.id === game.sequence[0]));
  assert.equal(T.pressSimon(game, game.sequence[0]).event, "ignored");
  game.status = "input";
  let result = T.pressSimon(game, game.sequence[0]);
  assert.equal(result.event, "round");
  assert.equal(result.game.completed, 1);
  game = T.extendSimon(result.game, rng);
  assert.equal(game.sequence.length, 2);
  game.status = "input";
  result = T.pressSimon(game, game.sequence[0]);
  assert.equal(result.event, "progress");
  const wrong = T.SIMON_PADS.map((p) => p.id).find((id) => id !== game.sequence[1]);
  result = T.pressSimon(result.game, wrong);
  assert.equal(result.event, "over");
  assert.equal(result.game.status, "over");
  assert.equal(result.game.completed, 1);
});

/* ---------- Tres en raya ---------- */
test("tres en raya: ganador, empate y movimientos", () => {
  assert.deepEqual(
    T.ticWinner(["X", "X", "X", "O", "O", null, null, null, null]),
    { player: "X", line: [0, 1, 2] });
  assert.equal(T.ticWinner(["X", "O", "X", "X", "O", "O", "O", "X", "X"]), null);
  assert.deepEqual(T.ticMoves(["X", null, "O", null, null, null, null, null, "X"]), [1, 3, 4, 5, 6, 7]);
});

test("tres en raya: la app gana si puede y bloquea en normal y difícil", () => {
  const canWin = ["O", "O", null, "X", "X", null, null, null, null];
  assert.equal(T.chooseTicMove(canWin, "normal", seededRng(3)), 2);
  assert.equal(T.chooseTicMove(canWin, "dificil", seededRng(3)), 2);
  const mustBlock = ["X", "X", null, null, "O", null, null, null, null];
  assert.equal(T.chooseTicMove(mustBlock, "normal", seededRng(3)), 2);
  assert.equal(T.chooseTicMove(mustBlock, "dificil", seededRng(3)), 2);
  assert.equal(T.chooseTicMove(Array(9).fill("X"), "normal", seededRng(3)), -1);
});

test("tres en raya: en difícil la app no pierde nunca (árbol completo)", () => {
  let finished = 0;
  function play(board) {
    const winner = T.ticWinner(board);
    if (winner) {
      finished++;
      assert.notEqual(winner.player, "X", "la app no debe perder: " + board.join(","));
      return;
    }
    const moves = T.ticMoves(board);
    if (!moves.length) { finished++; return; }
    for (const move of moves) {
      const afterX = board.slice();
      afterX[move] = "X";
      if (T.ticWinner(afterX) || !T.ticMoves(afterX).length) { play(afterX); continue; }
      const aiMove = T.chooseTicMove(afterX, "dificil", () => 0);
      assert.ok(aiMove >= 0 && !afterX[aiMove]);
      const afterO = afterX.slice();
      afterO[aiMove] = "O";
      play(afterO);
    }
  }
  play(Array(9).fill(null));
  assert.ok(finished > 100, "se han explorado partidas completas: " + finished);
});

/* ---------- Mejores puntuaciones ---------- */
test("mejores puntuaciones: guardar, cargar y tolerar datos corruptos", () => {
  const store = {
    data: {},
    getItem(k) { return this.data[k] || null; },
    setItem(k, v) { this.data[k] = v; }
  };
  const best = T.emptyBest();
  best.palabra = { played: 3, wins: 2, bestAttempts: 4 };
  best.calculo.normal = 120;
  best.simon.best = 7;
  assert.equal(T.saveBest(store, best), true);
  const loaded = T.loadBest(store);
  assert.deepEqual(loaded.palabra, { played: 3, wins: 2, bestAttempts: 4 });
  assert.equal(loaded.calculo.normal, 120);
  assert.equal(loaded.simon.best, 7);
  store.data[T.BEST_KEY] = "{esto no es json";
  assert.deepEqual(T.loadBest(store), T.emptyBest());
  assert.deepEqual(T.loadBest(null), T.emptyBest());
  assert.equal(T.saveBest(null, best), false);
  assert.equal(T.saveBest({ setItem() { throw new Error("sin sitio"); } }, best), false);
});

/* ---------- Integración en pantalla (raíz falsa) ---------- */
test("en pantalla: palabra oculta se juega con el teclado y registra el acierto", () => {
  const root = fakeRoot();
  G.mount(root, { confirm: async () => true, toast: () => {}, esc: (s) => String(s) });
  const state = T.getState();
  const before = { ...state.best.palabra };
  state.palabra = T.newWordGame(null, "CASAS");
  state.palabraMode = "libre"; /* la diaria es el modo por defecto (punto 8) */
  click(root, { "data-games-open": "palabra" });
  for (const letter of ["C", "A", "S", "A", "S"]) {
    click(root, { "data-games-action": "palabra-key", "data-value": letter });
  }
  click(root, { "data-games-action": "palabra-enter" });
  assert.equal(state.palabra.status, "won");
  assert.match(root._els["#gamePalabraRoot"].innerHTML, /Enhorabuena/);
  assert.match(root._els["#gamePalabraRoot"].innerHTML, /Volver al menú/);
  assert.equal(state.best.palabra.played, before.played + 1);
  assert.equal(state.best.palabra.wins, before.wins + 1);
  click(root, { "data-games-action": "menu" });
  assert.equal(root._els["#gameMenuRoot"].hidden, false);
});

test("en pantalla: ahorcado, cálculo, simón y tres en raya responden", async () => {
  const root = fakeRoot();
  G.mount(root, { confirm: async () => true, toast: () => {}, esc: (s) => String(s) });
  const state = T.getState();

  state.ahorcado = T.newHangmanGame(null, ["Prueba", "VERSO"]);
  click(root, { "data-games-open": "ahorcado" });
  click(root, { "data-games-action": "ahorcado-key", "data-value": "V" });
  assert.match(root._els["#gameAhorcadoRoot"].innerHTML, /La V está/);
  click(root, { "data-games-action": "ahorcado-key", "data-value": "A" });
  assert.match(root._els["#gameAhorcadoRoot"].innerHTML, /La A no está/);
  assert.equal(state.ahorcado.errors, 1);

  click(root, { "data-games-open": "calculo" });
  click(root, { "data-games-action": "calculo-start" });
  assert.equal(state.calculo.status, "playing");
  click(root, {
    "data-games-action": "calculo-answer",
    "data-value": String(state.calculo.question.answer),
    "data-qid": String(state.calculo.questionId)
  });
  assert.equal(state.calculo.correct, 1);
  assert.ok(state.calculo.score >= 10);
  click(root, { "data-games-action": "calculo-finish" });
  assert.equal(state.calculo.status, "finished");
  assert.equal(state.calculoTimer, null);
  assert.match(root._els["#gameCalculoRoot"].innerHTML, /puntos/);

  click(root, { "data-games-open": "simon" });
  click(root, { "data-games-action": "simon-start" });
  await sleep(20);
  assert.equal(state.simon.sequence.length, 1);
  clearTimeout(state.simonTimer);
  state.simonTimer = null;
  state.simon.status = "input";
  click(root, { "data-games-action": "simon-pad", "data-value": state.simon.sequence[0] });
  assert.equal(state.simon.completed, 1);
  assert.equal(state.simon.sequence.length, 2);
  clearTimeout(state.simonTimer);
  state.simonTimer = null;
  state.simon.status = "input";
  const wrongPad = T.SIMON_PADS.map((p) => p.id).find((id) => id !== state.simon.sequence[0]);
  click(root, { "data-games-action": "simon-pad", "data-value": wrongPad });
  assert.equal(state.simon.status, "over");
  assert.match(root._els["#gameSimonRoot"].innerHTML, /Fin de la secuencia/);

  state.tres = T.newTicGame("dificil");
  click(root, { "data-games-open": "tres" });
  click(root, { "data-games-action": "tres-cell", "data-value": "4" });
  assert.equal(state.tres.board[4], "X");
  await sleep(520);
  assert.equal(state.tres.board.filter((v) => v === "O").length, 1);
  assert.match(root._els["#gameTresRoot"].innerHTML, /Tu turno/);
  G.showTab("menu");
});
