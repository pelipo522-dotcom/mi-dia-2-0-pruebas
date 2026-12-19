/* Pruebas del módulo Sudoku (sudoku.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   sudoku.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../sudoku.js");
const Sudoku = globalThis.window.MiDiaSudoku;

/* Generador determinista (mulberry32) para que las pruebas no dependan
   del azar: misma semilla, mismo tablero. */
function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Tablero de ejemplo (ficticio, un clásico fácil) y su solución. */
const PUZZLE_ROWS = [
  [5, 3, 0, 0, 7, 0, 0, 0, 0],
  [6, 0, 0, 1, 9, 5, 0, 0, 0],
  [0, 9, 8, 0, 0, 0, 0, 6, 0],
  [8, 0, 0, 0, 6, 0, 0, 0, 3],
  [4, 0, 0, 8, 0, 3, 0, 0, 1],
  [7, 0, 0, 0, 2, 0, 0, 0, 6],
  [0, 6, 0, 0, 0, 0, 2, 8, 0],
  [0, 0, 0, 4, 1, 9, 0, 0, 5],
  [0, 0, 0, 0, 8, 0, 0, 7, 9]
];
const SOLUTION_ROWS = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9]
];
const flat = (rows) => rows.flat();
const PUZZLE = flat(PUZZLE_ROWS);
const SOLUTION = flat(SOLUTION_ROWS);

test("expone el contrato de integración", () => {
  assert.equal(Sudoku.VERSION, 1);
  assert.equal(typeof Sudoku.mount, "function");
  assert.equal(typeof Sudoku.generateSudoku, "function");
  assert.equal(typeof Sudoku.solveSudoku, "function");
  assert.equal(typeof Sudoku.isValidMove, "function");
});

test("solveSudoku resuelve el tablero de ejemplo con la solución conocida", () => {
  const solved = Sudoku.solveSudoku(PUZZLE);
  assert.deepEqual(solved, SOLUTION);
});

test("solveSudoku no modifica el tablero recibido", () => {
  const before = PUZZLE.slice();
  Sudoku.solveSudoku(PUZZLE);
  assert.deepEqual(PUZZLE, before);
});

test("solveSudoku devuelve null si el tablero no tiene solución", () => {
  /* Dos 5 en la primera fila: dadas que se contradicen. */
  const bad = PUZZLE.slice();
  bad[2] = 5;
  assert.equal(Sudoku.solveSudoku(bad), null);
  /* Tablero con una casilla sin candidatos posibles: la fila 0 tiene 1..8
     y la columna 8 ya tiene el 9, así que (0,8) no admite ningún número. */
  const blocked = new Array(81).fill(0);
  for (let c = 0; c < 8; c++) blocked[c] = c + 1; /* fila 0: 1..8 */
  blocked[17] = 9; /* fila 1, columna 8: el 9 */
  assert.equal(Sudoku.solveSudoku(blocked), null);
});

test("solveSudoku rechaza tableros no válidos sin lanzar errores", () => {
  assert.equal(Sudoku.solveSudoku(null), null);
  assert.equal(Sudoku.solveSudoku([1, 2, 3]), null);
  assert.equal(Sudoku.solveSudoku(new Array(81).fill(10)), null);
});

test("isValidMove respeta fila, columna y caja 3x3", () => {
  const grid = PUZZLE.slice();
  assert.equal(Sudoku.isValidMove(grid, 0, 2, 4), true); /* la solución pone un 4 */
  assert.equal(Sudoku.isValidMove(grid, 0, 2, 5), false); /* 5 ya en la fila */
  assert.equal(Sudoku.isValidMove(grid, 0, 2, 3), false); /* 3 ya en la fila */
  assert.equal(Sudoku.isValidMove(grid, 0, 2, 6), false); /* 6 ya en la columna */
  assert.equal(Sudoku.isValidMove(grid, 0, 2, 9), false); /* 9 ya en la caja */
  assert.equal(Sudoku.isValidMove(grid, 4, 4, 5), true); /* casilla con 5: se ignora su propio valor */
});

test("isValidMove rechaza valores y posiciones fuera de rango", () => {
  assert.equal(Sudoku.isValidMove(PUZZLE, 0, 2, 0), false);
  assert.equal(Sudoku.isValidMove(PUZZLE, 0, 2, 10), false);
  assert.equal(Sudoku.isValidMove(PUZZLE, -1, 2, 4), false);
  assert.equal(Sudoku.isValidMove(PUZZLE, 0, 9, 4), false);
  assert.equal(Sudoku.isValidMove(null, 0, 2, 4), false);
});

test("countSolutions: el ejemplo tiene solución única y un tablero vacío tiene muchas", () => {
  assert.equal(Sudoku._test.countSolutions(PUZZLE, 2), 1);
  assert.equal(Sudoku._test.countSolutions(new Array(81).fill(0), 2), 2);
  assert.equal(Sudoku._test.countSolutions(SOLUTION, 2), 1);
});

test("generateSudoku genera tableros válidos con solución única en los tres niveles", () => {
  for (const level of ["facil", "medio", "dificil"]) {
    const gen = Sudoku.generateSudoku(level, seededRng(1234));
    assert.equal(gen.level, level);
    assert.equal(gen.puzzle.length, 81);
    assert.equal(gen.solution.length, 81);
    /* La solución resuelve el puzzle y coincide con las dadas. */
    assert.deepEqual(Sudoku.solveSudoku(gen.puzzle), gen.solution);
    for (let i = 0; i < 81; i++) {
      if (gen.puzzle[i] !== 0) assert.equal(gen.solution[i], gen.puzzle[i]);
    }
    /* Solución única verificada por el contador. */
    assert.equal(Sudoku._test.countSolutions(gen.puzzle, 2), 1);
    /* El número de dadas es el del nivel. */
    assert.equal(gen.givens, Sudoku._test.countGivens(gen.puzzle));
  }
});

test("los niveles se distinguen por el número de casillas dadas", () => {
  const facil = Sudoku.generateSudoku("facil", seededRng(99));
  const medio = Sudoku.generateSudoku("medio", seededRng(99));
  const dificil = Sudoku.generateSudoku("dificil", seededRng(99));
  assert.ok(facil.givens >= 38 && facil.givens <= 46, "Fácil debería rondar 42 dadas, tiene " + facil.givens);
  assert.ok(medio.givens >= 28 && medio.givens <= 36, "Medio debería rondar 32 dadas, tiene " + medio.givens);
  assert.ok(dificil.givens >= 22 && dificil.givens <= 32, "Difícil debería rondar 26 dadas, tiene " + dificil.givens);
  assert.ok(facil.givens > medio.givens, "Fácil debe tener más dadas que Medio");
  assert.ok(medio.givens > dificil.givens, "Medio debe tener más dadas que Difícil");
});

test("generateSudoku con nivel desconocido usa el nivel Medio", () => {
  const gen = Sudoku.generateSudoku("imposible", seededRng(7));
  assert.equal(gen.level, "medio");
  assert.equal(Sudoku._test.countSolutions(gen.puzzle, 2), 1);
});

test("generateSudoku es determinista con la misma semilla", () => {
  const a = Sudoku.generateSudoku("medio", seededRng(42));
  const b = Sudoku.generateSudoku("medio", seededRng(42));
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.deepEqual(a.solution, b.solution);
});

test("isComplete solo acepta tableros llenos y sin errores", () => {
  assert.equal(Sudoku._test.isComplete(SOLUTION), true);
  assert.equal(Sudoku._test.isComplete(PUZZLE), false);
  const wrong = SOLUTION.slice();
  wrong[0] = 1;
  assert.equal(Sudoku._test.isComplete(wrong), false);
});

test("newGame crea una partida válida lista para guardar y reanudar", () => {
  const game = Sudoku._test.newGame("facil", seededRng(5));
  assert.equal(game.level, "facil");
  assert.equal(game.status, "playing");
  assert.equal(game.mistakes, 0);
  assert.equal(game.elapsedSeconds, 0);
  assert.equal(game.grid.length, 81);
  assert.equal(game.notes.length, 81);
  assert.deepEqual(game.grid, game.puzzle);
  assert.equal(Sudoku._test.validateGame(game), true);
});

test("validateGame rechaza partidas corruptas o incompletas", () => {
  const good = Sudoku._test.newGame("medio", seededRng(5));
  assert.equal(Sudoku._test.validateGame(null), false);
  assert.equal(Sudoku._test.validateGame({}), false);
  assert.equal(Sudoku._test.validateGame({ ...good, level: "extremo" }), false);
  assert.equal(Sudoku._test.validateGame({ ...good, grid: good.grid.slice(0, 80) }), false);
  assert.equal(Sudoku._test.validateGame({ ...good, notes: [] }), false);
  assert.equal(Sudoku._test.validateGame({ ...good, mistakes: -1 }), false);
  assert.equal(Sudoku._test.validateGame({ ...good, status: "pausado" }), false);
  const tampered = { ...good, grid: good.grid.slice() };
  for (let i = 0; i < 81; i++) if (tampered.puzzle[i] !== 0) { tampered.grid[i] = 0; break; }
  assert.equal(Sudoku._test.validateGame(tampered), false);
});

test("formatTime muestra minutos y segundos con dos dígitos", () => {
  assert.equal(Sudoku._test.formatTime(0), "00:00");
  assert.equal(Sudoku._test.formatTime(5), "00:05");
  assert.equal(Sudoku._test.formatTime(65), "01:05");
  assert.equal(Sudoku._test.formatTime(600), "10:00");
  assert.equal(Sudoku._test.formatTime(-3), "00:00");
});

test("mount pinta la rejilla 9x9, el teclado y el selector de nivel sin partida guardada", () => {
  const root = fakeRoot();
  Sudoku.mount(root, { confirm: async () => true, toast: () => {}, esc: undefined });
  assert.match(root.innerHTML, /Sudoku/);
  assert.match(root.innerHTML, /Fácil/);
  assert.match(root.innerHTML, /Medio/);
  assert.match(root.innerHTML, /Difícil/);
  assert.match(root.innerHTML, /Nueva partida/);
  assert.match(root.innerHTML, /Aún no has empezado ninguna partida/);
});

test("mount reanuda una partida guardada válida y muestra su tiempo y sus errores", () => {
  const game = Sudoku._test.newGame("dificil", seededRng(11));
  game.elapsedSeconds = 125;
  game.mistakes = 2;
  game.grid[2] = game.solution[2];
  const root = fakeRoot();
  Sudoku.mount(root, { game, confirm: async () => true, toast: () => {}, esc: undefined });
  assert.match(root.innerHTML, /Difícil/);
  assert.match(root.innerHTML, /02:05/);
  assert.match(root.innerHTML, /Errores:<\/b> 2/);
  assert.equal((root.innerHTML.match(/data-sudoku-cell="/g) || []).length, 81);
  assert.equal((root.innerHTML.match(/data-sudoku-number="/g) || []).length, 9);
  assert.match(root.innerHTML, /Notas/);
  assert.match(root.innerHTML, /Borrar/);
});

test("mount ignora una partida guardada corrupta y ofrece empezar una nueva", () => {
  const root = fakeRoot();
  Sudoku.mount(root, { game: { level: "medio", puzzle: [1, 2] }, confirm: async () => true, toast: () => {} });
  assert.match(root.innerHTML, /Aún no has empezado ninguna partida/);
});

test("el módulo es local: no usa fetch ni confirm()/prompt()/alert() nativos", async () => {
  const src = await readFile(new URL("../sudoku.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /XMLHttpRequest/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /window\.prompt\s*\(/);
  assert.doesNotMatch(src, /window\.alert\s*\(/);
  assert.doesNotMatch(src, /^\s*confirm\s*\(/m); /* ningún confirm() nativo suelto */
  assert.match(src, /LOPD/);
  assert.match(src, /api\.confirm/);
  assert.match(src, /window\.MiDiaSudoku/);
});

/* Raíz falsa mínima: basta con innerHTML, classList y addEventListener
   para que mount pinte la interfaz sin un DOM real. */
function fakeRoot() {
  const listeners = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { listeners[type] = fn; },
    querySelector() { return null; },
    _listeners: listeners
  };
}

/* Punto 16: «que los cuadrados estén alineados unos encima de otros».
   La causa era que el <style> se inyectaba dentro del root y el
   primer render() lo borraba con innerHTML: el tablero quedaba sin
   CSS y los 81 botones fluían con ancho según su contenido. */
test("punto 16: los estilos se inyectan en document.head, no dentro del root que render() borra", async () => {
  const src = await readFile(new URL("../sudoku.js", import.meta.url), "utf8");
  assert.match(src, /document\.head\.appendChild\(style\)/);
  assert.doesNotMatch(src, /rootEl\.appendChild\(style\)/);
  assert.match(src, /sudokuStyles/);
});

test("punto 16: la rejilla es 9x9 cuadrada, con columnas iguales y sin huecos", () => {
  const css = Sudoku._test.SUDOKU_CSS;
  assert.match(css, /\.sudoku-grid\{[^}]*display:grid/);
  assert.match(css, /grid-template-columns:repeat\(9,minmax\(0,1fr\)\)/);
  assert.match(css, /grid-template-rows:repeat\(9,minmax\(0,1fr\)\)/);
  assert.match(css, /\.sudoku-grid\{[^}]*aspect-ratio:1\/1/);
  assert.match(css, /\.sudoku-grid\{[^}]*gap:0/);
  assert.match(css, /\.sudoku-grid\{[^}]*width:min\(100%,430px\)/);
});

test("punto 16: las casillas no desplazan columnas (border-box, bordes solo derecho/inferior)", () => {
  const css = Sudoku._test.SUDOKU_CSS;
  assert.match(css, /\.sudoku-cell\{[^}]*box-sizing:border-box/);
  assert.match(css, /\.sudoku-cell\{[^}]*width:100%;height:100%/);
  assert.match(css, /\.sudoku-cell\{[^}]*min-width:0;min-height:0/);
  assert.match(css, /\.sudoku-cell\{[^}]*margin:0;padding:0/);
  // Números centrados en su casilla.
  assert.match(css, /\.sudoku-cell\{[^}]*display:flex;align-items:center;justify-content:center/);
  // Bloques 3x3: borde grueso dentro de la columna (border-box), sin
  // sumar ancho; última columna/fila sin borde (lo pone el marco).
  assert.match(css, /\.sudoku-cell\.box-right\{border-right:2px solid/);
  assert.match(css, /\.sudoku-cell\.box-bottom\{border-bottom:2px solid/);
  assert.match(css, /\.sudoku-cell:nth-child\(9n\)\{border-right:0\}/);
  assert.match(css, /\.sudoku-cell:nth-child\(n\+73\)\{border-bottom:0\}/);
  // El teclado numérico tampoco se desborda en pantallas estrechas.
  assert.match(css, /\.sudoku-pad\{[^}]*grid-template-columns:repeat\(9,minmax\(0,1fr\)\)/);
  assert.match(css, /\.sudoku-pad-btn\{[^}]*min-width:0;min-height:44px/);
});

test("punto 16: las clases de bloque 3x3 caen en las columnas/filas 3 y 6, nunca en la 9", () => {
  const game = Sudoku._test.newGame("facil", seededRng(3));
  const classesAt = (row, col) => Sudoku._test.cellClasses(game, row * 9 + col).split(" ");
  for (const col of [2, 5]) assert.ok(classesAt(0, col).includes("box-right"), "col " + col);
  for (const col of [0, 1, 3, 4, 6, 7, 8]) assert.ok(!classesAt(0, col).includes("box-right"), "col " + col);
  for (const row of [2, 5]) assert.ok(classesAt(row, 0).includes("box-bottom"), "fila " + row);
  for (const row of [0, 1, 3, 4, 6, 7, 8]) assert.ok(!classesAt(row, 0).includes("box-bottom"), "fila " + row);
});
