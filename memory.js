/* Mi Día 2.0 — Juego de Memoria (parejas).
   Encuentra todas las parejas de cartas iguales: cada carta muestra un
   emoji del sistema. Cuenta los movimientos y el tiempo, y guarda la
   mejor puntuación (menos movimientos; a igualdad, menos tiempo).
   Privacidad (LOPD): todo es local. La mejor puntuación se guarda, si el
   coordinador lo conecta, en la colección cifrada de la app mediante las
   deps onBestScore/bestScore (como onMediaItems en media.js); si no se
   pasa ese callback, se guarda en localStorage con la clave
   "mi-dia-memory-best" de este dispositivo. Nada se envía a ningún
   servidor: el módulo no hace ninguna petición de red y funciona sin
   conexión. No usa diálogos nativos del navegador: la confirmación
   de reinicio usa deps.confirm (el diálogo propio de la app). */
(function () {
"use strict";

var VERSION = 1;

/* Símbolos del sistema (emoji) con los que se forman las parejas. */
var SYMBOLS = ["🐶", "🐱", "🦊", "🦁", "🐸", "🐷", "🦉", "🐼", "🐨", "🦄", "🐢", "🦋"];

var DIFFICULTIES = {
  "facil": { pairs: 6, cols: 3, label: "Fácil · 6 parejas" },
  "normal": { pairs: 8, cols: 4, label: "Normal · 8 parejas" },
  "dificil": { pairs: 12, cols: 4, label: "Difícil · 12 parejas" }
};

var BEST_KEY = "mi-dia-memory-best";
var CARD_BACK = "🎴";

/* ---------- Funciones puras ---------- */

/* Baraja con exactamente 2 cartas de cada símbolo. `pairs` puede ser un
   número (se usan los primeros N símbolos) o una lista de símbolos.
   `rng` es opcional: una función que devuelve un número en [0, 1); si no
   se pasa, se usa Math.random. */
function createDeck(pairs, rng) {
  var symbols;
  if (typeof pairs === "number") {
    if (!Number.isInteger(pairs) || pairs < 2 || pairs > SYMBOLS.length) {
      throw new Error("El número de parejas tiene que estar entre 2 y " + SYMBOLS.length + ".");
    }
    symbols = SYMBOLS.slice(0, pairs);
  } else if (Array.isArray(pairs)) {
    if (pairs.length < 2) throw new Error("Hacen falta al menos 2 símbolos para jugar.");
    var seen = {};
    pairs.forEach(function (s) {
      if (typeof s !== "string" || !s) throw new Error("Cada símbolo tiene que ser un texto no vacío.");
      if (seen[s]) throw new Error("Los símbolos no se pueden repetir: " + s);
      seen[s] = true;
    });
    symbols = pairs.slice();
  } else {
    throw new Error("createDeck necesita un número de parejas o una lista de símbolos.");
  }
  var random = typeof rng === "function" ? rng : Math.random;
  var deck = [];
  symbols.forEach(function (symbol, i) {
    deck.push({ id: "m" + i + "a", symbol: symbol });
    deck.push({ id: "m" + i + "b", symbol: symbol });
  });
  /* Fisher-Yates. */
  for (var i = deck.length - 1; i > 0; i--) {
    var j = Math.floor(random() * (i + 1));
    var tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
  }
  return deck;
}

/* Dos cartas forman pareja si tienen el mismo símbolo y son cartas
   distintas (el id evita que una carta haga pareja consigo misma). */
function isMatch(a, b) {
  if (!a || !b) return false;
  return a.id !== b.id && a.symbol === b.symbol;
}

/* Estado de una partida: deck (baraja), flipped (índices boca arriba,
   como mucho 2), matched (ids emparejados), moves, lock (esperando a
   tapar una pareja fallida) y won. */
function newGame(deck) {
  return { deck: deck, flipped: [], matched: [], moves: 0, lock: false, won: false };
}

/* Gira una carta. Devuelve { game, event } sin modificar el juego
   recibido. event es "flip" (primera carta), "match" (pareja acertada),
   "mismatch" (pareja fallida: el juego queda bloqueado hasta
   resolveMismatch), "win" (última pareja) o "ignored" (carta no válida,
   ya boca arriba, ya emparejada o juego bloqueado). */
function flipCard(game, index) {
  var g = {
    deck: game.deck,
    flipped: game.flipped.slice(),
    matched: game.matched.slice(),
    moves: game.moves,
    lock: game.lock,
    won: game.won
  };
  if (g.lock || g.won) return { game: g, event: "ignored" };
  if (!Number.isInteger(index) || index < 0 || index >= g.deck.length) return { game: g, event: "ignored" };
  var card = g.deck[index];
  if (g.flipped.indexOf(index) >= 0) return { game: g, event: "ignored" };
  if (g.matched.indexOf(card.id) >= 0) return { game: g, event: "ignored" };
  g.flipped.push(index);
  if (g.flipped.length < 2) return { game: g, event: "flip" };
  g.moves++;
  var a = g.deck[g.flipped[0]];
  var b = g.deck[g.flipped[1]];
  if (isMatch(a, b)) {
    g.matched.push(a.id, b.id);
    g.flipped = [];
    if (g.matched.length === g.deck.length) {
      g.won = true;
      return { game: g, event: "win" };
    }
    return { game: g, event: "match" };
  }
  g.lock = true;
  return { game: g, event: "mismatch" };
}

/* Tapa las dos cartas de una pareja fallida y desbloquea el juego. */
function resolveMismatch(game) {
  return {
    deck: game.deck,
    flipped: [],
    matched: game.matched.slice(),
    moves: game.moves,
    lock: false,
    won: game.won
  };
}

function formatTime(totalSeconds) {
  var s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  var m = Math.floor(s / 60);
  var rest = s % 60;
  return m + ":" + (rest < 10 ? "0" : "") + rest;
}

/* Una puntuación es mejor que otra si tiene menos movimientos y, a
   igualdad de movimientos, menos tiempo. Sin puntuación previa, la
   primera siempre es mejor. */
function isBetterScore(candidate, best) {
  if (!candidate || !Number.isFinite(candidate.moves) || !Number.isFinite(candidate.seconds)) return false;
  if (!best) return true;
  if (!Number.isFinite(best.moves) || !Number.isFinite(best.seconds)) return true;
  if (candidate.moves !== best.moves) return candidate.moves < best.moves;
  return candidate.seconds < best.seconds;
}

/* Lee la mejor puntuación de un almacenamiento tipo localStorage
   (getItem). Devuelve null si no hay ninguna guardada o no es válida. */
function loadBestScore(storage) {
  try {
    if (!storage || typeof storage.getItem !== "function") return null;
    var raw = storage.getItem(BEST_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || !Number.isFinite(parsed.moves) || !Number.isFinite(parsed.seconds)) return null;
    return { moves: parsed.moves, seconds: parsed.seconds, date: parsed.date || "" };
  } catch (e) {
    return null;
  }
}

/* Guarda la mejor puntuación en un almacenamiento tipo localStorage
   (setItem). No lanza errores: si el almacenamiento falla, se ignora. */
function saveBestScore(storage, score) {
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    if (!score || !Number.isFinite(score.moves) || !Number.isFinite(score.seconds)) return false;
    storage.setItem(BEST_KEY, JSON.stringify({ moves: score.moves, seconds: score.seconds, date: score.date || "" }));
    return true;
  } catch (e) {
    return false;
  }
}

function todayIso() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

/* ---------- Interfaz ---------- */
var api = {};
var rootEl = null;
var state = {
  difficulty: "normal",
  game: null,
  seconds: 0,
  timerId: null,
  best: null,
  started: false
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

function stopTimer() {
  if (state.timerId != null) { clearInterval(state.timerId); state.timerId = null; }
}
function startTimer() {
  if (state.timerId != null) return;
  state.timerId = setInterval(function () {
    state.seconds++;
    var el = rootEl && rootEl.querySelector ? rootEl.querySelector("#memoryTime") : null;
    if (el) el.textContent = formatTime(state.seconds);
    else render();
  }, 1000);
}

function persistBest(score) {
  state.best = score;
  if (api.onBestScore) {
    try {
      var r = api.onBestScore({ moves: score.moves, seconds: score.seconds, date: score.date || "" });
      if (r && typeof r.catch === "function") r.catch(function () { /* guardar es opcional; no bloquea el juego */ });
    } catch (e) { /* guardar es opcional; no bloquea el juego */ }
    return;
  }
  try {
    if (typeof localStorage !== "undefined") saveBestScore(localStorage, score);
  } catch (e) { /* sin almacenamiento local, la puntuación solo vive en la sesión */ }
}

function newRound() {
  stopTimer();
  var diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;
  state.game = newGame(createDeck(diff.pairs));
  state.seconds = 0;
  state.started = false;
}

function bestText() {
  if (!state.best) return "Sin partidas todavía";
  return state.best.moves + " movimientos · " + formatTime(state.best.seconds);
}

function render() {
  if (!rootEl) return;
  var diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;
  var g = state.game;
  var matchedCount = g ? g.matched.length / 2 : 0;
  var totalPairs = diff.pairs;

  var html = "";
  html += "<div class=\"section-head\"><div><h2>🧠 Memoria</h2><p>Encuentra todas las parejas de cartas iguales</p></div></div>";
  html += "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">👆</span><small>Movimientos</small><strong>" + (g ? g.moves : 0) + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">⏱️</span><small>Tiempo</small><strong id=\"memoryTime\">" + formatTime(state.seconds) + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🎯</span><small>Parejas</small><strong>" + matchedCount + " / " + totalPairs + "</strong></div>" +
    "<div class=\"stat-card\"><span class=\"stat-icon\">🏆</span><small>Mejor puntuación</small><strong style=\"font-size:15px\">" + esc(bestText()) + "</strong></div>" +
    "</div>";

  html += "<section class=\"card\"><h3>🃏 Tablero</h3>" +
    "<div class=\"toolbar\" style=\"margin-bottom:14px\">" +
    "<label for=\"memoryDifficulty\" style=\"font-size:12px;color:var(--muted)\">Dificultad</label>" +
    "<select id=\"memoryDifficulty\" aria-label=\"Dificultad del juego de memoria\">" +
    Object.keys(DIFFICULTIES).map(function (key) {
      return "<option value=\"" + key + "\"" + (key === state.difficulty ? " selected" : "") + ">" + esc(DIFFICULTIES[key].label) + "</option>";
    }).join("") + "</select>" +
    "<button type=\"button\" class=\"btn primary\" data-memory-action=\"restart\">↻ Nueva partida</button>" +
    "</div>";

  if (g && g.won) {
    html += "<div class=\"empty\" style=\"margin-bottom:14px\"><b>🎉 ¡Enhorabuena! Has encontrado todas las parejas</b>" +
      "Lo has conseguido en " + g.moves + " movimientos y " + formatTime(state.seconds) + "." +
      (state.best && state.best.moves === g.moves && state.best.seconds === state.seconds ? " ¡Es tu mejor puntuación!" : "") +
      "</div>";
  } else {
    html += "<p class=\"muted\">Toca una carta para darle la vuelta. Encuentra su pareja antes de que se te olvide dónde estaba.</p>";
  }

  html += "<div style=\"display:grid;grid-template-columns:repeat(" + diff.cols + ",minmax(0,1fr));gap:9px\" role=\"grid\" aria-label=\"Tablero de memoria\">";
  g.deck.forEach(function (card, i) {
    var faceUp = g.flipped.indexOf(i) >= 0 || g.matched.indexOf(card.id) >= 0;
    var matched = g.matched.indexOf(card.id) >= 0;
    var bg = matched ? "var(--surface2)" : faceUp ? "#fff" : "var(--accent)";
    var fg = matched ? "var(--accent-dark)" : faceUp ? "var(--text)" : "#fff";
    html += "<button type=\"button\" data-memory-card=\"" + i + "\" aria-label=\"" + (faceUp ? "Carta " + esc(card.symbol) : "Carta boca abajo") + "\"" +
      " style=\"aspect-ratio:1;min-height:64px;border:1px solid var(--line);border-radius:14px;background:" + bg +
      ";color:" + fg + ";font-size:30px;display:grid;place-items:center;cursor:pointer;opacity:" + (matched ? "0.55" : "1") + "\">" +
      (faceUp ? esc(card.symbol) : CARD_BACK) + "</button>";
  });
  html += "</div></section>";

  html += "<section class=\"card\"><h3>Privacidad</h3>" +
    "<p class=\"muted\">El juego es solo tuyo y no sale de este dispositivo: la mejor puntuación se guarda cifrada con el resto de tus datos (o en este dispositivo si la app aún no la conecta). Nada se envía a ningún servidor.</p></section>";

  rootEl.innerHTML = html;
}

/* ---------- Acciones ---------- */
function onCard(index) {
  if (!state.game) return;
  if (!state.started) { state.started = true; startTimer(); }
  var result = flipCard(state.game, index);
  state.game = result.game;
  if (result.event === "ignored") return;
  if (result.event === "mismatch") {
    render();
    setTimeout(function () {
      if (!state.game) return;
      state.game = resolveMismatch(state.game);
      render();
    }, 800);
    return;
  }
  if (result.event === "win") {
    stopTimer();
    var score = { moves: state.game.moves, seconds: state.seconds, date: todayIso() };
    if (isBetterScore(score, state.best)) {
      persistBest(score);
      toast("¡Enhorabuena! Nueva mejor puntuación: " + score.moves + " movimientos en " + formatTime(score.seconds) + ".");
    } else {
      toast("¡Enhorabuena! Has completado la partida en " + score.moves + " movimientos y " + formatTime(score.seconds) + ".");
    }
  }
  render();
}

function restart() {
  (async function () {
    if (state.game && !state.game.won && state.game.moves > 0 && api.confirm) {
      var ok = await api.confirm("¿Empezar una partida nueva? Se perderá el progreso de la partida actual.", "Nueva partida de Memoria");
      if (!ok) return;
    }
    newRound();
    render();
  })();
}

/* ---------- Eventos ---------- */
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-memory-card],[data-memory-action]") : null;
  if (!t) return;
  var cardIndex = t.getAttribute("data-memory-card");
  if (cardIndex !== null && cardIndex !== undefined && cardIndex !== "") {
    onCard(Number(cardIndex));
    return;
  }
  if (t.getAttribute("data-memory-action") === "restart") restart();
}

function onChange(e) {
  var t = e.target;
  if (!t || t.id !== "memoryDifficulty") return;
  if (!DIFFICULTIES[t.value]) return;
  state.difficulty = t.value;
  newRound();
  render();
}

function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("memory-root");
  state.difficulty = "normal";
  state.best = null;
  if (api.bestScore && Number.isFinite(api.bestScore.moves) && Number.isFinite(api.bestScore.seconds)) {
    state.best = { moves: api.bestScore.moves, seconds: api.bestScore.seconds, date: api.bestScore.date || "" };
  } else {
    try {
      if (typeof localStorage !== "undefined") state.best = loadBestScore(localStorage);
    } catch (e) { state.best = null; }
  }
  newRound();
  if (!rootEl._memoryBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("change", onChange);
    rootEl._memoryBound = true;
  }
  render();
}

window.MiDiaMemory = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  createDeck: createDeck,
  isMatch: isMatch,
  flipCard: flipCard,
  resolveMismatch: resolveMismatch,
  formatTime: formatTime,
  isBetterScore: isBetterScore,
  loadBestScore: loadBestScore,
  saveBestScore: saveBestScore,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { SYMBOLS: SYMBOLS, DIFFICULTIES: DIFFICULTIES, BEST_KEY: BEST_KEY, newGame: newGame }
});

})();
