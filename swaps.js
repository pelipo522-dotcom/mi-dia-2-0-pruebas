/* Mi Día 2.0 — Módulo Intercambio de turnos.
   Registra los cambios de turno acordados con un compañero: fecha,
   con quién, tu turno y el turno de la otra persona, más notas.
   Almacenamiento: colección propia `shiftSwaps` con
   {id, date, withWhom, myShift, theirShift, notes}.
   Es un módulo propio (no una sección dentro de Turnos) porque el
   intercambio es un flujo distinto al calendario de turnos: implica
   a otra persona, dos turnos y un acuerdo, y merece su propia lista
   ordenada por fecha; Turnos sigue centrado en planificar jornadas
   y descansos. La lista se ordena por fecha ascendente, para ver
   primero el próximo intercambio.
   Privacidad (LOPD): todo se hace en este dispositivo; los
   intercambios se guardan cifrados en IndexedDB, como el resto de
   módulos, y se borran con el diálogo de confirmación propio de la
   app. No se envía ningún dato a ningún servidor. Funciona sin
   conexión. */
(function(){
"use strict";

var VERSION = 1;

var MAX_ITEMS = 1000;
var MAX_TEXT_LENGTH = 80;
var MAX_NOTES_LENGTH = 500;

/* ---------- Estado y dependencias ---------- */
var deps = {};
var rootEl = null;
var state = { items: [], editingId: null };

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

/* ---------- Funciones puras ---------- */
function parseDay(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return day;
}

/* sortSwaps(items): por fecha ascendente (el próximo intercambio
   primero); sin fecha válida, al final, por id. No modifica la
   lista recibida. */
function sortSwaps(items){
  var list = Array.isArray(items) ? items.slice() : [];
  list.sort(function(a, b){
    var da = parseDay((a || {}).date);
    var db = parseDay((b || {}).date);
    if (da === null && db === null) return String((a || {}).id || "").localeCompare(String((b || {}).id || ""));
    if (da === null) return 1;
    if (db === null) return -1;
    if (da !== db) return da - db;
    return String((a || {}).id || "").localeCompare(String((b || {}).id || ""));
  });
  return list;
}

/* validateSwap(input): valida los datos del formulario. Devuelve
   {error} con el mensaje en español, o los datos limpios
   {date, withWhom, myShift, theirShift, notes}. La fecha, la persona
   y los dos turnos son obligatorios; las notas son opcionales. */
function validateSwap(input){
  var v = input || {};
  var date = String(v.date || "").slice(0, 10);
  if (!parseDay(date)) return { error: "Elige una fecha válida para el intercambio." };
  var withWhom = String(v.withWhom || "").trim().slice(0, MAX_TEXT_LENGTH);
  if (!withWhom) return { error: "Escribe con quién haces el intercambio." };
  var myShift = String(v.myShift || "").trim().slice(0, MAX_TEXT_LENGTH);
  if (!myShift) return { error: "Escribe tu turno (por ejemplo, Noche 22:00–08:00)." };
  var theirShift = String(v.theirShift || "").trim().slice(0, MAX_TEXT_LENGTH);
  if (!theirShift) return { error: "Escribe el turno de la otra persona." };
  var notes = String(v.notes || "").trim();
  if (notes.length > MAX_NOTES_LENGTH){
    return { error: "Las notas no pueden superar los " + MAX_NOTES_LENGTH + " caracteres." };
  }
  return { date: date, withWhom: withWhom, myShift: myShift, theirShift: theirShift, notes: notes };
}

/* upsertSwap(items, swap): crea el intercambio o sustituye el
   existente con el mismo id. Devuelve una lista nueva; no modifica
   la recibida. */
function upsertSwap(items, swap){
  var list = Array.isArray(items) ? items.slice() : [];
  var clean = {
    id: String((swap || {}).id || ""),
    date: String((swap || {}).date || "").slice(0, 10),
    withWhom: String((swap || {}).withWhom || "").trim().slice(0, MAX_TEXT_LENGTH),
    myShift: String((swap || {}).myShift || "").trim().slice(0, MAX_TEXT_LENGTH),
    theirShift: String((swap || {}).theirShift || "").trim().slice(0, MAX_TEXT_LENGTH),
    notes: String((swap || {}).notes || "").trim().slice(0, MAX_NOTES_LENGTH)
  };
  if (!clean.id || !parseDay(clean.date) || !clean.withWhom || !clean.myShift || !clean.theirShift) return list;
  for (var i = 0; i < list.length; i++){
    if (String((list[i] || {}).id) === clean.id){
      list[i] = clean;
      return list;
    }
  }
  list.push(clean);
  return list.slice(0, MAX_ITEMS);
}

/* removeSwap(items, id): devuelve una lista nueva sin el intercambio
   indicado; no modifica la recibida. */
function removeSwap(items, id){
  var list = Array.isArray(items) ? items : [];
  return list.filter(function(x){ return String((x || {}).id) !== String(id); });
}

/* ---------- Presentación ---------- */
function readForm(){
  var dateEl = document.getElementById("swDate");
  var withEl = document.getElementById("swWith");
  var myEl = document.getElementById("swMine");
  var theirEl = document.getElementById("swTheirs");
  var notesEl = document.getElementById("swNotes");
  if (!dateEl || !withEl || !myEl || !theirEl || !notesEl){
    return { error: "No se ha podido leer el formulario. Cierra y vuelve a abrir el módulo." };
  }
  return validateSwap({
    date: dateEl.value,
    withWhom: withEl.value,
    myShift: myEl.value,
    theirShift: theirEl.value,
    notes: notesEl.value
  });
}

function formHtml(){
  var editing = null;
  if (state.editingId){
    for (var i = 0; i < state.items.length; i++){
      if (state.items[i].id === state.editingId){ editing = state.items[i]; break; }
    }
  }
  var v = editing || { date: todayIso(), withWhom: "", myShift: "", theirShift: "", notes: "" };
  return "<section class=\"card\"><h3>" + (editing ? "Editar intercambio" : "Registrar intercambio") + "</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"swDate\">Fecha del intercambio</label><input id=\"swDate\" type=\"date\" value=\"" + esc(String(v.date || "").slice(0, 10)) + "\"></div>" +
    "<div class=\"field\"><label for=\"swWith\">Con quién</label><input id=\"swWith\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Nombre del compañero\" value=\"" + esc(v.withWhom || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swMine\">Mi turno</label><input id=\"swMine\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Noche 22:00–08:00\" value=\"" + esc(v.myShift || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swTheirs\">Su turno</label><input id=\"swTheirs\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Mañana 08:00–15:00\" value=\"" + esc(v.theirShift || "") + "\"></div>" +
    "<div class=\"field full\"><label for=\"swNotes\">Notas (opcional)</label><textarea id=\"swNotes\" maxlength=\"" + MAX_NOTES_LENGTH + "\" placeholder=\"Ejemplo: Me lo devuelve el viernes que viene\">" + esc(v.notes || "") + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-sw-save>" + (editing ? "Guardar cambios" : "Guardar intercambio") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-sw-cancel>Cancelar edición</button>" : "") + "</div>" +
    "<p class=\"muted\">Todo queda guardado solo en este dispositivo. Nada se envía a ningún servidor.</p></section>";
}

function listHtml(){
  var items = sortSwaps(state.items);
  var rows = items.map(function(item){
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(fmtDate(item.date)) + " · con " + esc(item.withWhom) + "</b>" +
      "<small>Yo: " + esc(item.myShift) + " → " + esc(item.theirShift) + "</small>" +
      (item.notes ? "<p class=\"item-detail\">" + esc(item.notes) + "</p>" : "") +
      "</div><div class=\"item-controls\"><button type=\"button\" class=\"btn secondary\" data-sw-edit=\"" + esc(item.id) + "\">Editar</button> <button type=\"button\" class=\"btn secondary\" data-sw-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar este intercambio\">Eliminar</button></div></div>";
  }).join("");
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis intercambios</h3>" +
    "<p>" + fmtNumber(items.length) + (items.length === 1 ? " intercambio guardado" : " intercambios guardados") + " · ordenados por fecha, el próximo primero</p></div>" +
    (items.length ? "<button type=\"button\" class=\"btn secondary\" data-sw-clear>Borrar todos</button>" : "") + "</div>" +
    (rows || "<div class=\"empty\"><b>Sin intercambios todavía</b>Registra el primero con el formulario de arriba.</div>") + "</section>";
}

function render(){
  if (!rootEl) return;
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Intercambio de turnos</h2><p>Registra los cambios de turno acordados con tus compañeros</p></div></div>" +
    formHtml() +
    listHtml();
}

function newId(){
  if (window.crypto && crypto.randomUUID) return "sw-" + crypto.randomUUID();
  return "sw" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function saveItems(next){
  state.items = next.slice(0, MAX_ITEMS);
  if (typeof deps.onItems === "function") return deps.onItems(state.items.slice());
  return undefined;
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
  var editing = !!state.editingId;
  var item = {
    id: editing ? state.editingId : newId(),
    date: parsed.date, withWhom: parsed.withWhom,
    myShift: parsed.myShift, theirShift: parsed.theirShift, notes: parsed.notes
  };
  try {
    var saved = saveItems(upsertSwap(state.items, item));
    if (saved && typeof saved.then === "function") await saved;
    state.editingId = null;
    render();
    toast(editing ? "Intercambio actualizado." : "Intercambio guardado: " + fmtDate(item.date) + " con " + item.withWhom + ".");
  } catch (e) {
    toast("No se ha podido guardar el intercambio: " + ((e && e.message) || "error desconocido"));
  }
}

function onEdit(id){
  var found = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ found = state.items[i]; break; }
  }
  if (!found){ toast("Ese intercambio ya no está en la lista."); return; }
  /* La edición solo rellena el formulario; nada se guarda hasta que
     se pulse "Guardar cambios". */
  state.editingId = id;
  render();
  var dateEl = document.getElementById("swDate");
  if (dateEl) dateEl.focus();
  toast("Editando el intercambio del " + fmtDate(found.date) + ". Revisa los datos y pulsa «Guardar cambios».");
}

function onCancelEdit(){
  state.editingId = null;
  render();
  toast("Edición cancelada. No se ha cambiado nada.");
}

async function onDelete(id){
  var item = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ item = state.items[i]; break; }
  }
  if (!item){ toast("Ese intercambio ya no está en la lista."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Eliminar el intercambio del " + fmtDate(item.date) + " con " + item.withWhom + " (" + item.myShift + " por " + item.theirShift + ")? Esta acción no se puede deshacer.", "Eliminar intercambio")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    if (state.editingId === id) state.editingId = null;
    var saved = saveItems(removeSwap(state.items, id));
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Intercambio eliminado.");
  } catch (e) {
    toast("No se ha podido eliminar el intercambio: " + ((e && e.message) || "error desconocido"));
  }
}

async function onClearAll(){
  if (!state.items.length){ toast("No hay intercambios para borrar."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Borrar todos tus intercambios de turno (" + state.items.length + ")? Esta acción no se puede deshacer.", "Borrar todos los intercambios")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    state.editingId = null;
    var saved = saveItems([]);
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Se han borrado todos los intercambios.");
  } catch (e) {
    toast("No se han podido borrar los intercambios: " + ((e && e.message) || "error desconocido"));
  }
}

function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-sw-save],[data-sw-cancel],[data-sw-edit],[data-sw-delete],[data-sw-clear]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-sw-save")){ onSave(); return; }
  if (t.hasAttribute("data-sw-cancel")){ onCancelEdit(); return; }
  if (t.hasAttribute("data-sw-edit")){ onEdit(t.getAttribute("data-sw-edit")); return; }
  if (t.hasAttribute("data-sw-delete")){ onDelete(t.getAttribute("data-sw-delete")); return; }
  if (t.hasAttribute("data-sw-clear")){ onClearAll(); }
}

/* ---------- Montaje (lo llama app.js, como con Mis entrenamientos) ---------- */
function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  state.items = Array.isArray(deps.items) ? deps.items.slice() : [];
  state.editingId = null;
  if (!rootEl._swBound){
    rootEl.addEventListener("click", onClick);
    rootEl._swBound = true;
  }
  try { render(); }
  catch (e) {
    try {
      rootEl.innerHTML = "<section class=\"card\"><h3>Intercambio de turnos</h3><p>No se ha podido mostrar el módulo (" + esc((e && e.message) || "error desconocido") + "). Tus intercambios guardados no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar Intercambio de turnos: " + ((e && e.message) || "error desconocido"));
  }
}

window.MiDiaShiftSwaps = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  sortSwaps: sortSwaps,
  validateSwap: validateSwap,
  upsertSwap: upsertSwap,
  removeSwap: removeSwap
});

})();
