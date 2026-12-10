/* Mi Día 2.0 — Módulo Mis entrenamientos.
   Registra entrenamientos (tipo, duración, ejercicios y peso opcional),
   resume las sesiones y los minutos de los últimos 7 y 30 días y los
   minutos por tipo, y muestra un resumen informativo de los minutos de
   ejercicio importados de Apple Salud, sin duplicarlos ni sumarlos a
   los entrenamientos registrados a mano.
   Privacidad (LOPD): todo se hace en este dispositivo; los
   entrenamientos se guardan cifrados en IndexedDB, como el resto de
   módulos, y se borran con el diálogo de confirmación propio de la
   app. No se envía ningún dato a ningún servidor. Funciona sin
   conexión. */
(function(){
"use strict";

var VERSION = 1;

var TYPE_SUGGESTIONS = ["Fuerza", "Cardio", "Yoga", "Natación", "Ciclismo", "Correr", "Otro"];
var MAX_EXERCISES_LENGTH = 500;
var MAX_ITEMS = 1000;

/* ---------- Estado y dependencias ---------- */
var deps = {};
var rootEl = null;
var state = { items: [] };

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtDate(iso){
  if (deps.dateText && iso) return deps.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function toast(msg){
  try { if (deps.toast) deps.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ }
}
function todayIso(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function fmtNumber(n){
  return Number(n).toLocaleString("es-ES");
}
function fmtWeight(kg){
  return fmtNumber(kg) + " kg";
}

/* ---------- Función pura: estadísticas ---------- */
/* workoutStats(items, referenceDateIso) devuelve:
   { week: { sessions, minutes }, month: { sessions, minutes },
     byType: { <tipo>: minutos }, totalSessions, totalMinutes }
   "week" son los últimos 7 días incluido el día de referencia;
   "month", los últimos 30 días incluido el día de referencia.
   "byType" agrupa los minutos de los últimos 30 días por tipo.
   Los entrenamientos con fecha no válida o posterior a la fecha de
   referencia no cuentan. No modifica los datos recibidos. */
function parseDay(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return day;
}
function workoutStats(items, referenceDateIso){
  var ref = parseDay(referenceDateIso) || parseDay(todayIso());
  var weekStart = ref - 6 * 24 * 60 * 60 * 1000;
  var monthStart = ref - 29 * 24 * 60 * 60 * 1000;
  var out = { week: { sessions: 0, minutes: 0 }, month: { sessions: 0, minutes: 0 },
    byType: {}, totalSessions: 0, totalMinutes: 0 };
  var list = Array.isArray(items) ? items : [];
  for (var i = 0; i < list.length; i++){
    var item = list[i] || {};
    var day = parseDay(item.date);
    if (day === null || day > ref) continue;
    var minutes = Number(item.durationMin);
    if (!Number.isFinite(minutes) || minutes <= 0) continue;
    minutes = Math.round(minutes);
    out.totalSessions++;
    out.totalMinutes += minutes;
    if (day >= weekStart){
      out.week.sessions++;
      out.week.minutes += minutes;
    }
    if (day >= monthStart){
      out.month.sessions++;
      out.month.minutes += minutes;
      var type = String(item.type || "Otro").trim() || "Otro";
      out.byType[type] = (out.byType[type] || 0) + minutes;
    }
  }
  return out;
}

/* ---------- Resumen de Apple Salud (solo informativo) ---------- */
/* healthMetrics: [{ date: "2026-12-10", type: "exercise"|"steps"|"weight"|...,
   title, value, unit, samples }] (ver health-import.js: un resumen por
   día y tipo; exercise suma minutos, weight es el último valor del día).
   Devuelve null si no hay minutos de ejercicio importados. */
function healthExerciseSummary(healthMetrics){
  var list = Array.isArray(healthMetrics) ? healthMetrics : [];
  var ref = parseDay(todayIso());
  var weekStart = ref - 6 * 24 * 60 * 60 * 1000;
  var monthStart = ref - 29 * 24 * 60 * 60 * 1000;
  var week = 0, month = 0, days = 0, latestWeight = null, latestWeightDate = "";
  for (var i = 0; i < list.length; i++){
    var m = list[i] || {};
    var day = parseDay(m.date);
    if (day === null || day > ref) continue;
    var value = Number(m.value);
    if (!Number.isFinite(value) || value <= 0) continue;
    if (m.type === "exercise"){
      if (day >= weekStart){ week += value; }
      if (day >= monthStart){ month += value; days++; }
    } else if (m.type === "weight"){
      if (!latestWeightDate || String(m.date) >= latestWeightDate){
        latestWeight = value;
        latestWeightDate = String(m.date).slice(0, 10);
      }
    }
  }
  if (month <= 0 && week <= 0) return null;
  return { weekMinutes: Math.round(week), monthMinutes: Math.round(month),
    daysWithData: days, latestWeight: latestWeight, latestWeightDate: latestWeightDate };
}

/* ---------- Validación del formulario ---------- */
function parseDecimal(str){
  if (str == null) return NaN;
  var v = String(str).trim().replace(/\s/g, "").replace(",", ".");
  var n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
function readForm(){
  var dateEl = document.getElementById("woDate");
  var typeEl = document.getElementById("woType");
  var durationEl = document.getElementById("woDuration");
  var exercisesEl = document.getElementById("woExercises");
  var weightEl = document.getElementById("woWeight");
  if (!dateEl || !typeEl || !durationEl || !exercisesEl || !weightEl){
    return { error: "No se ha podido leer el formulario. Cierra y vuelve a abrir el módulo." };
  }
  var date = String(dateEl.value || "").slice(0, 10);
  if (!parseDay(date)) return { error: "Elige una fecha válida para el entrenamiento." };
  if (date > todayIso()) return { error: "La fecha no puede ser futura." };
  var type = String(typeEl.value || "").trim().slice(0, 60);
  if (!type) return { error: "Escribe o elige el tipo de entrenamiento (por ejemplo, Fuerza)." };
  var duration = parseDecimal(durationEl.value);
  if (!Number.isFinite(duration) || Math.round(duration) < 1 || Math.round(duration) > 1440){
    return { error: "La duración debe ser de entre 1 y 1440 minutos." };
  }
  var exercises = String(exercisesEl.value || "").trim();
  if (exercises.length > MAX_EXERCISES_LENGTH){
    return { error: "El detalle de ejercicios no puede superar los " + MAX_EXERCISES_LENGTH + " caracteres." };
  }
  var weight = null;
  var weightRaw = String(weightEl.value || "").trim();
  if (weightRaw !== ""){
    weight = parseDecimal(weightRaw);
    if (!Number.isFinite(weight) || weight < 20 || weight > 400){
      return { error: "El peso debe estar entre 20 y 400 kg, o déjalo vacío." };
    }
    weight = Math.round(weight * 10) / 10;
  }
  return { date: date, type: type, durationMin: Math.round(duration),
    exercises: exercises, weight: weight };
}

function newId(){
  if (window.crypto && crypto.randomUUID) return "wo-" + crypto.randomUUID();
  return "wo" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function saveItems(next){
  state.items = next.slice(0, MAX_ITEMS);
  if (typeof deps.onItems === "function") return deps.onItems(state.items.slice());
  return undefined;
}

/* ---------- Presentación ---------- */
function summaryHtml(stats){
  var byType = Object.keys(stats.byType || {}).sort(function(a, b){
    return stats.byType[b] - stats.byType[a];
  });
  var byTypeHtml = byType.length
    ? "<p><b>Minutos por tipo (30 días):</b> " + byType.map(function(t){
        return "<span class=\"pill\">" + esc(t) + " · " + fmtNumber(stats.byType[t]) + " min</span>";
      }).join(" ") + "</p>"
    : "<p class=\"muted\">Aún no hay entrenamientos en los últimos 30 días para repartir por tipo.</p>";
  return "<section class=\"card\"><h3>Tu resumen</h3>" +
    "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><small>Sesiones · 7 días</small><strong>" + fmtNumber(stats.week.sessions) + "</strong></div>" +
    "<div class=\"stat-card\"><small>Minutos · 7 días</small><strong>" + fmtNumber(stats.week.minutes) + "</strong></div>" +
    "<div class=\"stat-card\"><small>Sesiones · 30 días</small><strong>" + fmtNumber(stats.month.sessions) + "</strong></div>" +
    "<div class=\"stat-card\"><small>Minutos · 30 días</small><strong>" + fmtNumber(stats.month.minutes) + "</strong></div>" +
    "</div>" + byTypeHtml + "</section>";
}

function healthHtml(){
  var summary;
  try { summary = healthExerciseSummary(deps.healthMetrics); }
  catch (e) { return "<p class=\"muted\">No se ha podido leer el resumen de Apple Salud (" + esc((e && e.message) || "error desconocido") + "). Tus entrenamientos no se ven afectados.</p>"; }
  if (!summary) return "";
  var weightLine = summary.latestWeight != null
    ? "<br>Último peso importado: " + esc(fmtWeight(summary.latestWeight)) + " (" + esc(fmtDate(summary.latestWeightDate)) + ")."
    : "";
  return "<section class=\"card\"><h3>Según tus datos importados de Apple Salud</h3>" +
    "<p>" + fmtNumber(summary.weekMinutes) + " min de ejercicio en los últimos 7 días · " +
    fmtNumber(summary.monthMinutes) + " min en los últimos 30 días (" +
    fmtNumber(summary.daysWithData) + (summary.daysWithData === 1 ? " día con datos" : " días con datos") + ")." + weightLine + "</p>" +
    "<p class=\"muted\">Este resumen es solo informativo: son tus minutos de Apple Salud y no se suman a los entrenamientos que registras aquí, para no contar nada dos veces.</p></section>";
}

function listHtml(){
  var items = state.items.slice().sort(function(a, b){
    var byDate = String(b.date || "").localeCompare(String(a.date || ""));
    return byDate || String(b.id || "").localeCompare(String(a.id || ""));
  });
  var rows = items.map(function(item){
    var detail = [];
    if (item.exercises) detail.push(String(item.exercises));
    if (item.weight != null) detail.push("Peso: " + fmtWeight(item.weight));
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(item.type) + " · " + fmtNumber(item.durationMin) + " min</b>" +
      "<small>" + esc(fmtDate(item.date)) + "</small>" +
      (detail.length ? "<p class=\"item-detail\">" + esc(detail.join(" · ")) + "</p>" : "") +
      "</div><div class=\"item-controls\"><button type=\"button\" class=\"btn secondary\" data-wo-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar este entrenamiento\">Eliminar</button></div></div>";
  }).join("");
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis entrenamientos</h3>" +
    "<p>" + fmtNumber(items.length) + (items.length === 1 ? " entrenamiento guardado" : " entrenamientos guardados") + " · solo en este dispositivo</p></div>" +
    (items.length ? "<button type=\"button\" class=\"btn secondary\" data-wo-clear>Borrar todos</button>" : "") + "</div>" +
    (rows || "<div class=\"empty\"><b>Sin entrenamientos todavía</b>Registra el primero con el formulario de arriba.</div>") + "</section>";
}

function render(){
  if (!rootEl) return;
  var stats;
  try { stats = workoutStats(state.items, todayIso()); }
  catch (e) {
    rootEl.innerHTML = "<section class=\"card\"><h3>Mis entrenamientos</h3><p>No se ha podido mostrar el resumen (" + esc((e && e.message) || "error desconocido") + "). Tus entrenamientos guardados no se han tocado.</p></section>";
    return;
  }
  var options = TYPE_SUGGESTIONS.map(function(t){
    return "<option value=\"" + esc(t) + "\">";
  }).join("");
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Mis entrenamientos</h2><p>Registra tus sesiones y sigue tu constancia, semana a semana</p></div></div>" +
    summaryHtml(stats) +
    healthHtml() +
    "<section class=\"card\"><h3>Registrar entrenamiento</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"woDate\">Fecha</label><input id=\"woDate\" type=\"date\" value=\"" + esc(todayIso()) + "\"></div>" +
    "<div class=\"field\"><label for=\"woType\">Tipo</label><input id=\"woType\" type=\"text\" list=\"woTypeList\" maxlength=\"60\" autocomplete=\"off\" placeholder=\"Fuerza, Cardio, Yoga…\"><datalist id=\"woTypeList\">" + options + "</datalist></div>" +
    "<div class=\"field\"><label for=\"woDuration\">Duración (minutos)</label><input id=\"woDuration\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"Ejemplo: 45\"></div>" +
    "<div class=\"field\"><label for=\"woWeight\">Peso (kg, opcional)</label><input id=\"woWeight\" type=\"text\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"Ejemplo: 78,5\"></div>" +
    "<div class=\"field full\"><label for=\"woExercises\">Ejercicios y series (opcional)</label><textarea id=\"woExercises\" maxlength=\"" + MAX_EXERCISES_LENGTH + "\" placeholder=\"Ejemplo: Sentadilla 4×8 · Press banca 3×10 · Remo 3×12\"></textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-wo-save>Guardar entrenamiento</button></div>" +
    "<p class=\"muted\">Todo queda guardado solo en este dispositivo. Nada se envía a ningún servidor.</p></section>" +
    listHtml();
}

/* ---------- Acciones ---------- */
async function onSave(){
  var parsed;
  try { parsed = readForm(); }
  catch (e) {
    toast("No se ha podido leer el formulario: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (parsed.error){ toast(parsed.error); return; }
  var item = { id: newId(), date: parsed.date, type: parsed.type,
    durationMin: parsed.durationMin, exercises: parsed.exercises, weight: parsed.weight };
  try {
    var next = [item].concat(state.items);
    var saved = saveItems(next);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Entrenamiento guardado: " + item.type + " · " + fmtNumber(item.durationMin) + " min.");
  } catch (e) {
    toast("No se ha podido guardar el entrenamiento: " + ((e && e.message) || "error desconocido"));
  }
}

async function onDelete(id){
  var item = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ item = state.items[i]; break; }
  }
  if (!item){ toast("Ese entrenamiento ya no está en la lista."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Eliminar el entrenamiento de " + item.type + " del " + fmtDate(item.date) + " (" + fmtNumber(item.durationMin) + " min)? Esta acción no se puede deshacer.", "Eliminar entrenamiento")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    var next = state.items.filter(function(x){ return x.id !== id; });
    var saved = saveItems(next);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Entrenamiento eliminado.");
  } catch (e) {
    toast("No se ha podido eliminar el entrenamiento: " + ((e && e.message) || "error desconocido"));
  }
}

async function onClearAll(){
  if (!state.items.length){ toast("No hay entrenamientos para borrar."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Borrar todos tus entrenamientos (" + state.items.length + ")? Esta acción no se puede deshacer.", "Borrar todos los entrenamientos")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    var saved = saveItems([]);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Se han borrado todos los entrenamientos.");
  } catch (e) {
    toast("No se han podido borrar los entrenamientos: " + ((e && e.message) || "error desconocido"));
  }
}

function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-wo-save],[data-wo-delete],[data-wo-clear]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-wo-save")){ onSave(); return; }
  if (t.hasAttribute("data-wo-clear")){ onClearAll(); return; }
  if (t.hasAttribute("data-wo-delete")){ onDelete(t.getAttribute("data-wo-delete")); }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ---------- */
function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  state.items = Array.isArray(deps.items) ? deps.items.slice() : [];
  if (!rootEl._woBound){
    rootEl.addEventListener("click", onClick);
    rootEl._woBound = true;
  }
  try { render(); }
  catch (e) {
    try {
      rootEl.innerHTML = "<section class=\"card\"><h3>Mis entrenamientos</h3><p>No se ha podido mostrar el módulo (" + esc((e && e.message) || "error desconocido") + "). Tus entrenamientos guardados no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar Mis entrenamientos: " + ((e && e.message) || "error desconocido"));
  }
}

window.MiDiaWorkouts = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  workoutStats: workoutStats
});

})();
