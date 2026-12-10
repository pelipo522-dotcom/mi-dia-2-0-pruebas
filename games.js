/* Mi Día 2.0 — Módulo Juegos: Memoria, Sudoku, Quiz y «A suertes».
   El hub solo presenta las pestañas y monta cada juego una vez en su
   contenedor; cambiar de pestaña no reinicia la partida en curso.
   Todo local y sin conexión (LOPD), sin confirm() ni prompt() nativos
   y sin peticiones de red. */
(function () {
"use strict";
var VERSION = 1;
var TABS = [
  { id: "memory", label: "🧠 Memoria" },
  { id: "sudoku", label: "🔢 Sudoku" },
  { id: "quiz", label: "❓ Quiz" },
  { id: "decide", label: "🎲 A suertes" }
];
var PANES = { memory: "#gameMemoryRoot", sudoku: "#gameSudokuRoot", quiz: "#gameQuizRoot", decide: "#gameDecideRoot" };
var api = {};
var rootEl = null;
var activeTab = "memory";

function esc(s) {
  if (api.esc) return api.esc(s);
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function showTab(id) {
  if (!PANES[id]) id = "memory";
  activeTab = id;
  if (!rootEl) return;
  var btns = rootEl.querySelectorAll ? rootEl.querySelectorAll("[data-games-tab]") : [];
  for (var i = 0; i < btns.length; i++) {
    var b = btns[i];
    var isActive = b.getAttribute && b.getAttribute("data-games-tab") === id;
    if (b.classList && b.classList.toggle) { b.classList.toggle("primary", !!isActive); b.classList.toggle("secondary", !isActive); }
  }
  for (var k in PANES) {
    var pane = rootEl.querySelector ? rootEl.querySelector(PANES[k]) : null;
    if (pane) pane.hidden = (k !== id);
  }
}
function mount(root, deps) {
  api = deps || {};
  rootEl = root;
  /* Si la página se vuelve a pintar, no se reinician las partidas:
     se muestra la pestaña activa tal como estaba. */
  if (rootEl._gamesMounted) { showTab(activeTab); return; }
  rootEl._gamesMounted = true;
  var tabsHtml = TABS.map(function (t) {
    return '<button class="btn ' + (t.id === activeTab ? "primary" : "secondary") + '" data-games-tab="' + esc(t.id) + '">' + esc(t.label) + "</button>";
  }).join("");
  rootEl.innerHTML = '<div class="toolbar" role="tablist">' + tabsHtml + "</div>" +
    '<div id="gameMemoryRoot"></div>' +
    '<div id="gameSudokuRoot" hidden></div>' +
    '<div id="gameQuizRoot" hidden></div>' +
    '<div id="gameDecideRoot" hidden></div>';
  try {
    if (window.MiDiaMemory) window.MiDiaMemory.mount(rootEl.querySelector("#gameMemoryRoot"), { confirm: api.confirm, toast: api.toast, esc: api.esc });
  } catch (e) { console.error("Juego Memoria:", e); }
  try {
    if (window.MiDiaSudoku) window.MiDiaSudoku.mount(rootEl.querySelector("#gameSudokuRoot"), { game: api.game || null, onGame: api.onGame, confirm: api.confirm, toast: api.toast, esc: api.esc });
  } catch (e) { console.error("Juego Sudoku:", e); }
  try {
    if (window.MiDiaQuiz) window.MiDiaQuiz.mount(rootEl.querySelector("#gameQuizRoot"), { confirm: api.confirm, toast: api.toast, esc: api.esc });
  } catch (e) { console.error("Juego Quiz:", e); }
  try {
    if (window.MiDiaDecide) window.MiDiaDecide.mount(rootEl.querySelector("#gameDecideRoot"), { decideOptions: api.decideOptions || [], onDecideOptions: api.onDecideOptions, confirm: api.confirm, toast: api.toast, esc: api.esc });
  } catch (e) { console.error("A suertes:", e); }
  if (!rootEl._gamesBound) {
    rootEl.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-games-tab]") : null;
      if (b) showTab(b.getAttribute("data-games-tab"));
    });
    rootEl._gamesBound = true;
  }
  showTab(activeTab);
}

window.MiDiaGames = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  showTab: showTab,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { TABS: TABS, PANES: PANES }
});

})();
