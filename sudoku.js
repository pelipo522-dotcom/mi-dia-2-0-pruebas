/* Mi Todo — Módulo Sudoku (parte del módulo Juegos).
   Sudoku local, sin ninguna fuente externa: el tablero se genera en el
   propio dispositivo con un generador y un resolvedor por backtracking,
   con solución única verificada. Tres niveles (Fácil, Medio y Difícil)
   que se distinguen por el número de casillas dadas.
   Privacidad (LOPD): todo se guarda cifrado en este dispositivo (IndexedDB,
   como el resto de módulos) y solo se guarda la partida en curso, nada más.
   No se envía ningún dato a ningún servidor: el módulo no hace ninguna
   petición de red y funciona sin conexión. */
(function () {
"use strict";

var VERSION = 1;

/* Niveles: se distinguen por el número de casillas dadas que se intenta
   dejar (targetGivens). El generador quita casillas de una en una y solo
   conserva la retirada si el tablero sigue teniendo solución única, así
   que el número final de dadas puede quedar algo por encima del objetivo
   en los niveles difíciles; la unicidad de la solución está garantizada
   siempre. Fácil ≈ 42 dadas, Medio ≈ 32, Difícil ≈ 26. */
var LEVELS = {
  facil: { label: "Fácil", givens: 42 },
  medio: { label: "Medio", givens: 32 },
  dificil: { label: "Difícil", givens: 26 }
};
var LEVEL_ORDER = ["facil", "medio", "dificil"];

function defaultRng() { return Math.random(); }

/* Mezcla de Fisher-Yates sobre una copia; rng es () => [0,1). */
function shuffle(arr, rng) {
  var out = arr.slice();
  for (var i = out.length - 1; i > 0; i--) {
    var j = Math.floor((rng || defaultRng)() * (i + 1));
    var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

function emptyGrid() {
  var g = new Array(81);
  for (var i = 0; i < 81; i++) g[i] = 0;
  return g;
}

function rowOf(i) { return Math.floor(i / 9); }
function colOf(i) { return i % 9; }
function boxOf(i) { return Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3); }

/* ¿Se puede poner `value` (1-9) en la casilla (row, col) sin romper las
   reglas? Se ignora lo que haya ahora mismo en esa casilla, así que vale
   para comprobar un movimiento sobre una casilla vacía o para validar una
   casilla ya rellenada. */
function isValidMove(grid, row, col, value) {
  if (!Array.isArray(grid) || grid.length !== 81) return false;
  if (!Number.isInteger(row) || row < 0 || row > 8) return false;
  if (!Number.isInteger(col) || col < 0 || col > 8) return false;
  if (!Number.isInteger(value) || value < 1 || value > 9) return false;
  var r, c, idx = row * 9 + col;
  for (c = 0; c < 9; c++) {
    if (c !== col && grid[row * 9 + c] === value) return false;
  }
  for (r = 0; r < 9; r++) {
    if (r !== row && grid[r * 9 + col] === value) return false;
  }
  var br = Math.floor(row / 3) * 3, bc = Math.floor(col / 3) * 3;
  for (r = br; r < br + 3; r++) {
    for (c = bc; c < bc + 3; c++) {
      var k = r * 9 + c;
      if (k !== idx && grid[k] === value) return false;
    }
  }
  return true;
}

/* Candidatos posibles para una casilla vacía. */
function candidatesFor(grid, index) {
  var out = [];
  for (var v = 1; v <= 9; v++) {
    if (isValidMove(grid, rowOf(index), colOf(index), v)) out.push(v);
  }
  return out;
}

/* Resolvedor por backtracking con MRV (casilla con menos candidatos
   primero). No modifica el tablero recibido. Devuelve el tablero resuelto
   (81 números) o null si no tiene solución. */
function solveSudoku(grid) {
  if (!Array.isArray(grid) || grid.length !== 81) return null;
  for (var i = 0; i < 81; i++) {
    var v = grid[i];
    if (!Number.isInteger(v) || v < 0 || v > 9) return null;
  }
  /* Un tablero de partida inválido (dadas que se contradicen) no tiene
     solución: se comprueba antes de resolver. */
  for (var k = 0; k < 81; k++) {
    if (grid[k] !== 0) {
      var saved = grid[k];
      grid = grid.slice(); grid[k] = 0;
      if (!isValidMove(grid, rowOf(k), colOf(k), saved)) return null;
      grid[k] = saved;
    }
  }
  var work = grid.slice();
  return solveInto(work) ? work : null;
}

function solveInto(work) {
  var best = -1, bestCount = 10, bestCands = null;
  for (var i = 0; i < 81; i++) {
    if (work[i] !== 0) continue;
    var cands = candidatesFor(work, i);
    if (cands.length === 0) return false;
    if (cands.length < bestCount) {
      best = i; bestCount = cands.length; bestCands = cands;
      if (bestCount === 1) break;
    }
  }
  if (best === -1) return true;
  for (var j = 0; j < bestCands.length; j++) {
    work[best] = bestCands[j];
    if (solveInto(work)) return true;
    work[best] = 0;
  }
  return false;
}

/* Cuenta las soluciones de un tablero, hasta `limit` (por defecto 2):
   basta con saber si hay 0, 1 o más de 1. Es la pieza que garantiza la
   solución única de los tableros generados. */
function countSolutions(grid, limit) {
  if (!Array.isArray(grid) || grid.length !== 81) return 0;
  var max = Number.isInteger(limit) && limit > 0 ? limit : 2;
  var work = grid.slice();
  var count = 0;
  (function search() {
    if (count >= max) return;
    var best = -1, bestCount = 10, bestCands = null;
    for (var i = 0; i < 81; i++) {
      if (work[i] !== 0) continue;
      var cands = candidatesFor(work, i);
      if (cands.length === 0) return;
      if (cands.length < bestCount) {
        best = i; bestCount = cands.length; bestCands = cands;
        if (bestCount === 1) break;
      }
    }
    if (best === -1) { count++; return; }
    for (var j = 0; j < bestCands.length; j++) {
      work[best] = bestCands[j];
      search();
      work[best] = 0;
      if (count >= max) return;
    }
  })();
  return count;
}

function countGivens(grid) {
  if (!Array.isArray(grid)) return 0;
  var n = 0;
  for (var i = 0; i < grid.length; i++) if (grid[i]) n++;
  return n;
}

/* ¿Está el tablero completo y sin errores? */
function isComplete(grid) {
  if (!Array.isArray(grid) || grid.length !== 81) return false;
  for (var i = 0; i < 81; i++) {
    if (!grid[i]) return false;
    var saved = grid[i];
    grid = grid.slice(); grid[i] = 0;
    if (!isValidMove(grid, rowOf(i), colOf(i), saved)) return false;
    grid[i] = saved;
  }
  return true;
}

/* Genera un tablero completo válido rellenando por backtracking con los
   números en orden aleatorio (rng). */
function generateSolvedGrid(rng) {
  var grid = emptyGrid();
  var order = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  /* Rellenar la primera fila con el orden aleatorio acelera el
     backtracking y basta para que cada partida sea distinta. */
  for (var c = 0; c < 9; c++) grid[c] = order[c];
  var rest = grid.slice();
  if (!solveIntoShuffled(rest, rng)) return generateSolvedGrid(rng);
  return rest;
}

function solveIntoShuffled(work, rng) {
  var best = -1, bestCount = 10, bestCands = null;
  for (var i = 0; i < 81; i++) {
    if (work[i] !== 0) continue;
    var cands = candidatesFor(work, i);
    if (cands.length === 0) return false;
    if (cands.length < bestCount) {
      best = i; bestCount = cands.length; bestCands = cands;
      if (bestCount === 1) break;
    }
  }
  if (best === -1) return true;
  var shuffled = shuffle(bestCands, rng);
  for (var j = 0; j < shuffled.length; j++) {
    work[best] = shuffled[j];
    if (solveIntoShuffled(work, rng)) return true;
    work[best] = 0;
  }
  return false;
}

/* Genera un tablero de un nivel: solución completa + retirada de casillas
   en orden aleatorio, conservando la retirada solo si la solución sigue
   siendo única. Devuelve { puzzle, solution, level, givens } donde puzzle
   y solution son arrays de 81 números (0 = vacía). */
function generateSudoku(level, rng) {
  var key = LEVELS[level] ? level : "medio";
  var target = LEVELS[key].givens;
  var random = typeof rng === "function" ? rng : defaultRng;
  var solution = generateSolvedGrid(random);
  var puzzle = solution.slice();
  var positions = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43,
    44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67,
    68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80], random);
  for (var p = 0; p < positions.length; p++) {
    if (countGivens(puzzle) <= target) break;
    var idx = positions[p];
    var saved = puzzle[idx];
    puzzle[idx] = 0;
    if (countSolutions(puzzle, 2) !== 1) puzzle[idx] = saved;
  }
  return { puzzle: puzzle, solution: solution, level: key, givens: countGivens(puzzle) };
}

function emptyNotes() {
  var notes = new Array(81);
  for (var i = 0; i < 81; i++) notes[i] = [];
  return notes;
}

/* Crea el objeto de partida que se guarda (colección `sudokuGame` en la
   app: un solo objeto, la partida en curso, o null si no hay ninguna). */
function newGame(level, rng) {
  var gen = generateSudoku(level, rng);
  return {
    id: "sud" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    level: gen.level,
    puzzle: gen.puzzle,
    solution: gen.solution,
    grid: gen.puzzle.slice(),
    notes: emptyNotes(),
    mistakes: 0,
    elapsedSeconds: 0,
    status: "playing",
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/* Valida una partida guardada antes de reanudarla: protege frente a datos
   corruptos o de una versión anterior. */
function validateGame(game) {
  if (!game || typeof game !== "object") return false;
  if (!LEVELS[game.level]) return false;
  if (game.status !== "playing" && game.status !== "completed") return false;
  var lists = [game.puzzle, game.solution, game.grid];
  for (var l = 0; l < lists.length; l++) {
    if (!Array.isArray(lists[l]) || lists[l].length !== 81) return false;
    for (var i = 0; i < 81; i++) {
      if (!Number.isInteger(lists[l][i]) || lists[l][i] < 0 || lists[l][i] > 9) return false;
    }
  }
  if (!Array.isArray(game.notes) || game.notes.length !== 81) return false;
  for (var n = 0; n < 81; n++) {
    if (!Array.isArray(game.notes[n])) return false;
    for (var m = 0; m < game.notes[n].length; m++) {
      if (!Number.isInteger(game.notes[n][m]) || game.notes[n][m] < 1 || game.notes[n][m] > 9) return false;
    }
  }
  if (!Number.isInteger(game.mistakes) || game.mistakes < 0) return false;
  if (!Number.isInteger(game.elapsedSeconds) || game.elapsedSeconds < 0) return false;
  /* Las dadas del tablero en curso deben coincidir con el puzzle. */
  for (var k = 0; k < 81; k++) {
    if (game.puzzle[k] !== 0 && game.grid[k] !== game.puzzle[k]) return false;
  }
  return true;
}

function formatTime(totalSeconds) {
  var s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  var m = Math.floor(s / 60);
  var rest = s % 60;
  return String(m).padStart(2, "0") + ":" + String(rest).padStart(2, "0");
}

function levelLabel(level) {
  return LEVELS[level] ? LEVELS[level].label : LEVELS.medio.label;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var timerId = null;
var state = {
  game: null,
  level: "medio",
  selected: -1,
  notesMode: false,
  lastError: null /* { index, value }: último número erróneo, se muestra en rojo */
};

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) {
  if (api.toast) { try { api.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ } }
}

function saveGame() {
  if (!state.game) return Promise.resolve();
  state.game.updatedAt = new Date().toISOString();
  var copy = JSON.parse(JSON.stringify(state.game));
  if (api.onGame) {
    try {
      var result = api.onGame(copy);
      return Promise.resolve(result).catch(function (err) {
        toast("No se ha podido guardar la partida: " + ((err && err.message) || "error al guardar."));
      });
    } catch (err) {
      toast("No se ha podido guardar la partida: " + ((err && err.message) || "error al guardar."));
    }
  }
  return Promise.resolve();
}

function stopTimer() {
  if (timerId !== null) { clearInterval(timerId); timerId = null; }
}

function startTimer() {
  stopTimer();
  /* En Node (pruebas) no hay document: el temporizador solo vive en el navegador. */
  if (typeof document === "undefined" || typeof setInterval === "undefined") return;
  timerId = setInterval(function () {
    if (!state.game || state.game.status !== "playing") return;
    if (document.hidden) return;
    state.game.elapsedSeconds++;
    var el = rootEl && rootEl.querySelector ? rootEl.querySelector("#sudokuTimer") : null;
    if (el) el.textContent = formatTime(state.game.elapsedSeconds);
    /* Persistir el tiempo cada 30 segundos, para no perderlo si se cierra la app. */
    if (state.game.elapsedSeconds % 30 === 0) saveGame();
  }, 1000);
  if (typeof document !== "undefined" && document.addEventListener && !rootEl._sudokuVisibilityBound) {
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) saveGame();
    });
    rootEl._sudokuVisibilityBound = true;
  }
}

function hasProgress(game) {
  if (!game) return false;
  for (var i = 0; i < 81; i++) if (game.grid[i] !== game.puzzle[i]) return true;
  return game.mistakes > 0 || game.elapsedSeconds > 5;
}

function cellClasses(game, index) {
  var row = rowOf(index), col = colOf(index);
  var cls = ["sudoku-cell"];
  if (game.puzzle[index] !== 0) cls.push("given");
  if (col % 3 === 2 && col !== 8) cls.push("box-right");
  if (row % 3 === 2 && row !== 8) cls.push("box-bottom");
  if (state.selected === index) cls.push("selected");
  else if (state.selected >= 0) {
    var selRow = rowOf(state.selected), selCol = colOf(state.selected);
    if (row === selRow || col === selCol || boxOf(index) === boxOf(state.selected)) cls.push("related");
    if (game.grid[state.selected] !== 0 && game.grid[index] === game.grid[state.selected]) cls.push("same");
  }
  if (state.lastError && state.lastError.index === index) cls.push("error");
  return cls.join(" ");
}

function cellLabel(game, index) {
  var row = rowOf(index) + 1, col = colOf(index) + 1;
  var value = game.grid[index];
  if (state.lastError && state.lastError.index === index) value = state.lastError.value;
  return "Fila " + row + ", columna " + col + (value ? ", " + value : ", vacía") +
    (game.puzzle[index] !== 0 ? " (dada)" : "");
}

function cellContent(game, index) {
  if (state.lastError && state.lastError.index === index) return String(state.lastError.value);
  var value = game.grid[index];
  if (value !== 0) return String(value);
  var notes = game.notes[index] || [];
  if (!notes.length) return "";
  return "<span class=\"sudoku-notes\">" + notes.slice(0, 9).map(function (n) {
    return "<span>" + n + "</span>";
  }).join("") + "</span>";
}

function render() {
  if (!rootEl) return;
  var game = state.game;
  var html = "";
  html += "<div class=\"section-head\"><div><h2>🔢 Sudoku</h2><p>Completa la rejilla: cada fila, columna y caja 3×3 tiene los números del 1 al 9</p></div></div>";

  html += "<section class=\"card\"><div class=\"toolbar\" role=\"group\" aria-label=\"Nivel de dificultad\">" +
    LEVEL_ORDER.map(function (key) {
      var active = (game ? game.level : state.level) === key;
      return "<button type=\"button\" class=\"btn " + (active ? "primary" : "secondary") + "\" data-sudoku-level=\"" + key + "\" aria-pressed=\"" + active + "\">" + LEVELS[key].label + "</button>";
    }).join("") +
    "</div>" +
    "<div class=\"toolbar\" style=\"margin-top:10px\">" +
    "<button type=\"button\" class=\"btn primary\" data-sudoku-action=\"new\">Nueva partida</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-sudoku-action=\"restart\">Reiniciar esta partida</button>" +
    "</div>" +
    "<p class=\"muted\">El nivel se distingue por las casillas dadas: Fácil unas 42, Medio unas 32 y Difícil unas 26. Todos los tableros tienen una única solución.</p></section>";

  if (!game) {
    html += "<section class=\"card\"><div class=\"empty\"><b>Aún no has empezado ninguna partida</b>" +
      "Elige un nivel y pulsa «Nueva partida». La partida se guarda sola: si cierras la app, la retomas donde la dejaste.</div></section>";
    html += privacyHtml();
    rootEl.innerHTML = html;
    return;
  }

  var givens = countGivens(game.puzzle);
  html += "<section class=\"card\"><div class=\"sudoku-status\">" +
    "<span><b>Nivel:</b> " + esc(levelLabel(game.level)) + " · " + givens + " dadas</span>" +
    "<span><b>Tiempo:</b> <span id=\"sudokuTimer\">" + esc(formatTime(game.elapsedSeconds)) + "</span></span>" +
    "<span><b>Errores:</b> " + game.mistakes + "</span>" +
    "</div>";

  if (game.status === "completed") {
    html += "<div class=\"empty\" style=\"margin-top:12px\"><b>🎉 ¡Sudoku completado!</b>" +
      "Nivel " + esc(levelLabel(game.level)) + " en " + esc(formatTime(game.elapsedSeconds)) +
      " con " + game.mistakes + (game.mistakes === 1 ? " error." : " errores.") +
      " Pulsa «Nueva partida» para jugar otra vez.</div>";
  }

  html += "<div class=\"sudoku-grid\" role=\"grid\" aria-label=\"Tablero de sudoku\">";
  for (var i = 0; i < 81; i++) {
    html += "<button type=\"button\" class=\"" + cellClasses(game, i) + "\" data-sudoku-cell=\"" + i + "\" role=\"gridcell\" aria-label=\"" + esc(cellLabel(game, i)) + "\"" +
      (game.status === "completed" ? " disabled" : "") + ">" + cellContent(game, i) + "</button>";
  }
  html += "</div>";

  html += "<div class=\"toolbar\" style=\"margin-top:12px\" role=\"group\" aria-label=\"Modo de entrada\">" +
    "<button type=\"button\" class=\"btn " + (state.notesMode ? "primary" : "secondary") + "\" data-sudoku-action=\"toggle-notes\" aria-pressed=\"" + state.notesMode + "\">✏️ Notas " + (state.notesMode ? "activadas" : "desactivadas") + "</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-sudoku-action=\"erase\">⌫ Borrar</button>" +
    "</div>";

  html += "<div class=\"sudoku-pad\" role=\"group\" aria-label=\"Teclado numérico\">";
  for (var n = 1; n <= 9; n++) {
    html += "<button type=\"button\" class=\"btn sudoku-pad-btn\" data-sudoku-number=\"" + n + "\" aria-label=\"Número " + n + "\">" + n + "</button>";
  }
  html += "</div>";

  html += "<p class=\"muted\">Toca una casilla y luego un número. En modo notas, los números se apuntan como candidatos en pequeño. Un número erróneo suma un error y no se coloca.</p>";
  html += "</section>";
  html += privacyHtml();
  rootEl.innerHTML = html;
}

function privacyHtml() {
  return "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">El sudoku se genera en este dispositivo y la partida en curso se guarda solo aquí, cifrada como el resto de tus datos. Nada se envía a ningún servidor.</p></section>";
}

/* Quita de las notas de la fila, columna y caja el candidato `value`
   cuando ese número ya está colocado. */
function pruneNotes(game, index, value) {
  var row = rowOf(index), col = colOf(index), box = boxOf(index);
  for (var i = 0; i < 81; i++) {
    if (i === index) continue;
    if (rowOf(i) !== row && colOf(i) !== col && boxOf(i) !== box) continue;
    var notes = game.notes[i] || [];
    var at = notes.indexOf(value);
    if (at >= 0) notes.splice(at, 1);
  }
}

function enterNumber(value) {
  var game = state.game;
  if (!game || game.status !== "playing") return;
  var index = state.selected;
  if (index < 0 || index > 80) { toast("Toca primero una casilla del tablero."); return; }
  if (game.puzzle[index] !== 0) { toast("Esa casilla es una dada y no se puede cambiar."); return; }
  state.lastError = null;
  if (state.notesMode) {
    var notes = game.notes[index] || [];
    var at = notes.indexOf(value);
    if (at >= 0) notes.splice(at, 1);
    else { notes.push(value); notes.sort(function (a, b) { return a - b; }); }
    game.notes[index] = notes;
    saveGame();
    render();
    return;
  }
  if (game.solution[index] !== value) {
    game.mistakes++;
    state.lastError = { index: index, value: value };
    toast("Ese número no encaja ahí. Llevas " + game.mistakes + (game.mistakes === 1 ? " error." : " errores."));
    if (game.mistakes === 3) toast("Ya van 3 errores: tómate tu tiempo, las notas ayudan.");
    saveGame();
    render();
    return;
  }
  game.grid[index] = value;
  game.notes[index] = [];
  pruneNotes(game, index, value);
  if (isComplete(game.grid)) {
    game.status = "completed";
    stopTimer();
    saveGame().then(function () {
      toast("🎉 ¡Sudoku completado en " + formatTime(game.elapsedSeconds) + "!");
    });
  } else {
    saveGame();
  }
  render();
}

function eraseSelected() {
  var game = state.game;
  if (!game || game.status !== "playing") return;
  var index = state.selected;
  if (index < 0 || index > 80) { toast("Toca primero una casilla del tablero."); return; }
  if (game.puzzle[index] !== 0) { toast("Esa casilla es una dada y no se puede cambiar."); return; }
  state.lastError = null;
  game.grid[index] = 0;
  game.notes[index] = [];
  saveGame();
  render();
}

function startNewGame() {
  (async function () {
    if (state.game && state.game.status === "playing" && hasProgress(state.game)) {
      var ok = api.confirm ? await api.confirm("¿Empezar una partida nueva? Se perderá el progreso de la partida actual.", "Nueva partida de Sudoku") : true;
      if (!ok) return;
    }
    state.game = newGame(state.level);
    state.selected = -1;
    state.notesMode = false;
    state.lastError = null;
    await saveGame();
    startTimer();
    toast("Nueva partida de Sudoku (" + levelLabel(state.game.level) + "). ¡Suerte!");
    render();
  })();
}

function restartGame() {
  var game = state.game;
  if (!game) return;
  (async function () {
    if (hasProgress(game)) {
      var ok = api.confirm ? await api.confirm("¿Reiniciar esta partida? Se borran tus números y notas, pero el tablero es el mismo.", "Reiniciar partida") : true;
      if (!ok) return;
    }
    game.grid = game.puzzle.slice();
    game.notes = emptyNotes();
    game.mistakes = 0;
    game.elapsedSeconds = 0;
    game.status = "playing";
    state.selected = -1;
    state.notesMode = false;
    state.lastError = null;
    await saveGame();
    startTimer();
    toast("Partida reiniciada.");
    render();
  })();
}

function selectLevel(level) {
  if (!LEVELS[level]) return;
  state.level = level;
  if (!state.game) { render(); return; }
  /* Cambiar de nivel no borra la partida en curso: solo marca el nivel
     de la próxima partida nueva. */
  toast("La próxima partida nueva será de nivel " + LEVELS[level].label + ".");
  render();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-sudoku-cell],[data-sudoku-number],[data-sudoku-level],[data-sudoku-action]") : null;
  if (!t) return;
  var cell = t.getAttribute("data-sudoku-cell");
  if (cell !== null && cell !== "") {
    var index = Number(cell);
    if (Number.isInteger(index) && index >= 0 && index < 81) {
      if (state.lastError && state.lastError.index !== index) state.lastError = null;
      state.selected = index;
      render();
    }
    return;
  }
  var num = t.getAttribute("data-sudoku-number");
  if (num !== null && num !== "") { enterNumber(Number(num)); return; }
  var level = t.getAttribute("data-sudoku-level");
  if (level) { selectLevel(level); return; }
  var action = t.getAttribute("data-sudoku-action");
  if (action === "new") { startNewGame(); return; }
  if (action === "restart") { restartGame(); return; }
  if (action === "erase") { eraseSelected(); return; }
  if (action === "toggle-notes") {
    state.notesMode = !state.notesMode;
    toast(state.notesMode ? "Modo notas activado: los números se apuntan como candidatos." : "Modo notas desactivado.");
    render();
  }
}

/* Estilos del tablero (punto 16: «que los cuadrados estén alineados unos
   encima de otros»). Diagnóstico de la desalineación: el <style> se
   añadía dentro de rootEl y el primer render() lo borraba al asignar
   rootEl.innerHTML, así que el tablero se pintaba SIN CSS: 81 botones
   en línea, de ancho según su contenido (vacía ≠ dígito ≠ notas),
   saltando de fila donde cupieran. Ahora el estilo se inyecta en
   document.head (como packing.js/lottery.js), fuera del root, y
   sobrevive a cada render().
   Alineación: rejilla 9×9 con columnas y filas minmax(0,1fr) iguales,
   tablero cuadrado (aspect-ratio 1/1) y casillas con box-sizing:
   border-box, de modo que los bordes gruesos de bloque 3×3 quedan
   DENTRO de cada columna y no desplazan las siguientes. Sin gap.
   Solo se pintan bordes derecho/inferior (el marco lo pone el
   contenedor), así ninguna casilla suma píxeles extra. */
var SUDOKU_CSS = [
  ".sudoku-root .sudoku-status{display:flex;flex-wrap:wrap;gap:4px 16px;margin-bottom:12px}",
  ".sudoku-root .sudoku-grid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));grid-template-rows:repeat(9,minmax(0,1fr));gap:0;width:min(100%,430px);aspect-ratio:1/1;margin:0 auto;box-sizing:border-box;border:2px solid var(--text,#27352e);border-radius:4px;overflow:hidden;background:var(--surface,#fff)}",
  ".sudoku-root .sudoku-cell{display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:0;min-height:0;margin:0;padding:0;box-sizing:border-box;border:0;border-right:1px solid var(--line,#c9d2c4);border-bottom:1px solid var(--line,#c9d2c4);border-radius:0;appearance:none;-webkit-appearance:none;background:var(--surface,#fff);color:var(--text,#27352e);font:inherit;font-size:clamp(16px,5.2vw,22px);font-weight:500;line-height:1;text-align:center;cursor:pointer}",
  ".sudoku-root .sudoku-cell:nth-child(9n){border-right:0}",
  ".sudoku-root .sudoku-cell:nth-child(n+73){border-bottom:0}",
  ".sudoku-root .sudoku-cell.given{font-weight:700}",
  ".sudoku-root .sudoku-cell.box-right{border-right:2px solid var(--text,#27352e)}",
  ".sudoku-root .sudoku-cell.box-bottom{border-bottom:2px solid var(--text,#27352e)}",
  ".sudoku-root .sudoku-cell.related{background:var(--surface2,#eef1e8)}",
  ".sudoku-root .sudoku-cell.same{background:#dbeafe}",
  ".sudoku-root .sudoku-cell.selected{background:#bfdbfe;box-shadow:inset 0 0 0 2px var(--accent,#718b72)}",
  ".sudoku-root .sudoku-cell.error{color:#b3261e;font-weight:700}",
  ".sudoku-root .sudoku-cell:disabled{cursor:default;opacity:1}",
  ".sudoku-root .sudoku-notes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));place-items:center;width:100%;height:100%;font-size:clamp(8px,2.4vw,10px);line-height:1;color:var(--muted,#7d8980)}",
  ".sudoku-root .sudoku-pad{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:6px;width:min(100%,430px);margin:12px auto 0;box-sizing:border-box}",
  ".sudoku-root .sudoku-pad-btn{width:100%;min-width:0;min-height:44px;margin:0;padding:0;font-size:18px}",
  "@media (max-width:340px){.sudoku-root .sudoku-pad{gap:4px}}"
].join("\n");

function injectStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById && document.getElementById("sudokuStyles")) return;
  var style = document.createElement("style");
  style.id = "sudokuStyles";
  style.textContent = SUDOKU_CSS;
  document.head.appendChild(style);
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("sudoku-root");
  var saved = api.game;
  state.game = validateGame(saved) ? JSON.parse(JSON.stringify(saved)) : null;
  state.level = state.game ? state.game.level : (LEVELS[api.level] ? api.level : "medio");
  state.selected = -1;
  state.notesMode = false;
  state.lastError = null;
  if (!rootEl._sudokuBound) {
    rootEl.addEventListener("click", onClick);
    rootEl._sudokuBound = true;
  }
  injectStyles();
  render();
  startTimer();
}

window.MiDiaSudoku = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  generateSudoku: generateSudoku,
  solveSudoku: solveSudoku,
  isValidMove: isValidMove,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: {
    LEVELS: LEVELS, LEVEL_ORDER: LEVEL_ORDER, countSolutions: countSolutions,
    countGivens: countGivens, isComplete: isComplete, newGame: newGame,
    validateGame: validateGame, formatTime: formatTime, levelLabel: levelLabel,
    generateSolvedGrid: generateSolvedGrid, emptyNotes: emptyNotes,
    SUDOKU_CSS: SUDOKU_CSS, injectStyles: injectStyles, cellClasses: cellClasses
  }
});

})();
