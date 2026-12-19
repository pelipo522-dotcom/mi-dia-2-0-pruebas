/* Mi Todo — Módulo Intercambio de turnos.
   Registra los cambios de turno acordados con un compañero: DOS
   fechas (la de mi turno nuevo y la del turno de mi compañero/a,
   punto 13), con quién, tu turno y el turno de la otra persona,
   más notas.
   Almacenamiento: colección propia `shiftSwaps` con
   {id, date, myDate, theirDate, withWhom, myShift, theirShift,
   proposedBy, notes}. `proposedBy` dice quién propuso el cambio:
   "me" (yo), "them" (mi compañero/a) o "" (sin especificar). Los
   registros anteriores a este campo no lo traen: se interpretan
   como "" y en la lista no se muestra línea de proponente (no se
   inventa quién lo propuso); al editarlos se puede completar.
   `myDate` = fecha de mi turno nuevo; `theirDate` = fecha del turno
   de mi compañero/a. `date` se conserva como alias de `myDate` para
   no romper lo que ya lo leía (contador del mes en Módulos).
   Migración suave: los registros antiguos solo traen `date`; se
   interpretan como que ambos turnos eran ese mismo día
   (myDate = theirDate = date) sin perder ningún dato, y al editarlos
   el formulario ya muestra las dos fechas para ajustarlas.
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

/* cleanProposedBy(value): solo valen "me" (lo propuse yo) y "them"
   (lo propuso mi compañero/a); cualquier otro valor —incluido que el
   campo no exista en registros antiguos— es "" (sin especificar).
   Nunca se inventa un proponente. */
function cleanProposedBy(value){
  return value === "me" || value === "them" ? value : "";
}

/* proposerText(item): línea de proponente para la lista, o "" si no
   se especificó (entonces no se pinta nada). Si lo propuso la otra
   persona se usa su nombre actual (withWhom), así que al cambiar el
   nombre el texto sigue al nombre nuevo. */
function proposerText(item){
  var it = item || {};
  var who = cleanProposedBy(it.proposedBy);
  if (who === "me") return "Propuesto por mí";
  if (who === "them"){
    var name = String(it.withWhom || "").trim();
    return name ? "Propuesto por " + name : "Propuesto por mi compañero/a";
  }
  return "";
}

/* normalizeSwap(item): migración suave de un registro guardado.
   - Registro nuevo: trae myDate y theirDate; `date` se sincroniza
     como alias de myDate.
   - Registro antiguo: solo trae `date`; se interpreta que los dos
     turnos caían ese día (myDate = theirDate = date).
   - Si falta una de las dos fechas pero existe la otra (o `date`),
     se completa con la conocida: nunca se pierde la fecha que había.
   Devuelve una copia nueva con el resto de campos intactos; no
   modifica el registro recibido. */
function normalizeSwap(item){
  var src = item && typeof item === "object" ? item : {};
  var out = {};
  Object.keys(src).forEach(function(k){ out[k] = src[k]; });
  var legacy = parseDay(String(src.date || "").slice(0, 10)) ? String(src.date).slice(0, 10) : "";
  var myDate = parseDay(String(src.myDate || "").slice(0, 10)) ? String(src.myDate).slice(0, 10) : "";
  var theirDate = parseDay(String(src.theirDate || "").slice(0, 10)) ? String(src.theirDate).slice(0, 10) : "";
  if (!myDate) myDate = legacy || theirDate;
  if (!theirDate) theirDate = legacy || myDate;
  out.myDate = myDate;
  out.theirDate = theirDate;
  /* Registro antiguo sin proposedBy: queda "" (sin especificar). */
  out.proposedBy = cleanProposedBy(src.proposedBy);
  /* Alias de compatibilidad: la fecha «principal» es la de mi turno. */
  out.date = myDate || legacy || String(src.date || "").slice(0, 10);
  return out;
}

/* sortSwaps(items): por la fecha de mi turno nuevo ascendente (el
   próximo intercambio primero); a igualdad, por la fecha del turno
   del compañero/a; sin fecha válida, al final, por id. Los registros
   antiguos se ordenan por su única fecha. No modifica la lista. */
function sortSwaps(items){
  var list = (Array.isArray(items) ? items : []).map(normalizeSwap);
  list.sort(function(a, b){
    var da = parseDay(a.myDate);
    var db = parseDay(b.myDate);
    if (da === null && db === null) return String(a.id || "").localeCompare(String(b.id || ""));
    if (da === null) return 1;
    if (db === null) return -1;
    if (da !== db) return da - db;
    var ta = parseDay(a.theirDate);
    var tb = parseDay(b.theirDate);
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
  return list;
}

/* validateSwap(input): valida los datos del formulario. Devuelve
   {error} con el mensaje en español, o los datos limpios
   {date, myDate, theirDate, withWhom, myShift, theirShift,
   proposedBy, notes}.
   Las DOS fechas, la persona y los dos turnos son obligatorios; las
   notas y quién propuso el cambio (proposedBy: "me"/"them"/"") son
   opcionales. Si la entrada no trae proposedBy (llamadas antiguas)
   el resultado tampoco lo trae, para no cambiar su forma; el
   formulario siempre lo envía, aunque sea "" (sin especificar). Si la entrada es antigua (solo `date`, sin
   myDate/theirDate) se acepta y esa fecha vale para los dos turnos;
   pero si el formulario envía los dos campos, cada uno debe venir
   relleno: vaciar uno es un error visible, no un silencio. */
function validateSwap(input){
  var v = input || {};
  var myRaw = v.myDate !== undefined ? v.myDate : v.date;
  var theirRaw = v.theirDate !== undefined ? v.theirDate : v.date;
  var myDate = String(myRaw || "").slice(0, 10);
  if (!parseDay(myDate)) return { error: "Elige la fecha de tu turno nuevo." };
  var theirDate = String(theirRaw || "").slice(0, 10);
  if (!parseDay(theirDate)) return { error: "Elige la fecha del turno de tu compañero/a." };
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
  var clean = { date: myDate, myDate: myDate, theirDate: theirDate, withWhom: withWhom, myShift: myShift, theirShift: theirShift, notes: notes };
  if (Object.prototype.hasOwnProperty.call(v, "proposedBy")) clean.proposedBy = cleanProposedBy(v.proposedBy);
  return clean;
}

/* upsertSwap(items, swap): crea el intercambio o sustituye el
   existente con el mismo id. Normaliza antes de guardar (un registro
   antiguo editado queda ya con las dos fechas) y normaliza también
   el resto de la lista, así la migración se persiste en el primer
   guardado sin tocar nada más. Devuelve una lista nueva; no
   modifica la recibida. */
function upsertSwap(items, swap){
  var list = (Array.isArray(items) ? items : []).map(normalizeSwap);
  var n = normalizeSwap(swap || {});
  var clean = {
    id: String(n.id || ""),
    date: n.myDate,
    myDate: n.myDate,
    theirDate: n.theirDate,
    withWhom: String(n.withWhom || "").trim().slice(0, MAX_TEXT_LENGTH),
    myShift: String(n.myShift || "").trim().slice(0, MAX_TEXT_LENGTH),
    theirShift: String(n.theirShift || "").trim().slice(0, MAX_TEXT_LENGTH),
    proposedBy: cleanProposedBy(n.proposedBy),
    notes: String(n.notes || "").trim().slice(0, MAX_NOTES_LENGTH)
  };
  if (!clean.id || !parseDay(clean.myDate) || !parseDay(clean.theirDate) || !clean.withWhom || !clean.myShift || !clean.theirShift) return list;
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
  var myDateEl = document.getElementById("swMyDate");
  var theirDateEl = document.getElementById("swTheirDate");
  var withEl = document.getElementById("swWith");
  var myEl = document.getElementById("swMine");
  var theirEl = document.getElementById("swTheirs");
  var proposedEl = document.getElementById("swProposedBy");
  var notesEl = document.getElementById("swNotes");
  if (!myDateEl || !theirDateEl || !withEl || !myEl || !theirEl || !proposedEl || !notesEl){
    return { error: "No se ha podido leer el formulario. Cierra y vuelve a abrir el módulo." };
  }
  return validateSwap({
    myDate: myDateEl.value,
    theirDate: theirDateEl.value,
    withWhom: withEl.value,
    myShift: myEl.value,
    theirShift: theirEl.value,
    proposedBy: proposedEl.value,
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
  /* Un registro antiguo se edita ya con las dos fechas rellenas
     (ambas con su fecha de siempre) para que se puedan separar. */
  var v = editing ? normalizeSwap(editing)
    : { myDate: todayIso(), theirDate: todayIso(), withWhom: "", myShift: "", theirShift: "", proposedBy: "", notes: "" };
  var proposedBy = cleanProposedBy(v.proposedBy);
  var partnerName = String(v.withWhom || "").trim();
  /* La opción de la otra persona lleva su nombre si ya se conoce
     («Lo propuso <nombre>»); al escribir/cambiar el nombre en «Con
     quién» la etiqueta se actualiza (ver onInput). */
  var themLabel = partnerName ? "Lo propuso " + partnerName : "Mi compañero/a";
  return "<section class=\"card\"><h3>" + (editing ? "Editar intercambio" : "Registrar intercambio") + "</h3>" +
    "<p class=\"muted\">Un cambio de turno tiene dos fechas: el día de tu turno nuevo y el día del turno de tu compañero/a. Pueden ser el mismo día o días distintos.</p>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field\"><label for=\"swWith\">Con quién</label><input id=\"swWith\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Nombre del compañero/a\" value=\"" + esc(v.withWhom || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swProposedBy\">¿Quién propuso el cambio?</label><select id=\"swProposedBy\">" +
    "<option value=\"\"" + (proposedBy === "" ? " selected" : "") + ">Sin especificar</option>" +
    "<option value=\"me\"" + (proposedBy === "me" ? " selected" : "") + ">Yo</option>" +
    "<option id=\"swProposedByThem\" value=\"them\"" + (proposedBy === "them" ? " selected" : "") + ">" + esc(themLabel) + "</option>" +
    "</select></div>" +
    "<div class=\"field\"><label for=\"swMyDate\">Fecha de mi turno nuevo</label><input id=\"swMyDate\" type=\"date\" required value=\"" + esc(v.myDate || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swMine\">Mi turno nuevo</label><input id=\"swMine\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Noche 22:00–08:00\" value=\"" + esc(v.myShift || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swTheirDate\">Fecha del turno de mi compañero/a</label><input id=\"swTheirDate\" type=\"date\" required value=\"" + esc(v.theirDate || "") + "\"></div>" +
    "<div class=\"field\"><label for=\"swTheirs\">Turno de mi compañero/a</label><input id=\"swTheirs\" type=\"text\" maxlength=\"" + MAX_TEXT_LENGTH + "\" autocomplete=\"off\" placeholder=\"Ejemplo: Mañana 08:00–15:00\" value=\"" + esc(v.theirShift || "") + "\"></div>" +
    "<div class=\"field full\"><label for=\"swNotes\">Notas (opcional)</label><textarea id=\"swNotes\" maxlength=\"" + MAX_NOTES_LENGTH + "\" placeholder=\"Ejemplo: Me lo devuelve el viernes que viene\">" + esc(v.notes || "") + "</textarea></div>" +
    "</div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-sw-save>" + (editing ? "Guardar cambios" : "Guardar intercambio") + "</button>" +
    (editing ? "<button type=\"button\" class=\"btn secondary\" data-sw-cancel>Cancelar edición</button>" : "") + "</div>" +
    "<p class=\"muted\">Todo queda guardado solo en este dispositivo. Nada se envía a ningún servidor.</p></section>";
}

function listHtml(){
  var items = sortSwaps(state.items);
  var rows = items.map(function(item){
    return "<div class=\"item\"><div class=\"item-main\"><b>Con " + esc(item.withWhom) + "</b>" +
      "<small>Mi turno nuevo: " + esc(fmtDate(item.myDate)) + " · " + esc(item.myShift) + "</small>" +
      "<small>Turno de " + esc(item.withWhom) + ": " + esc(fmtDate(item.theirDate)) + " · " + esc(item.theirShift) + "</small>" +
      /* Sin especificar (o registro antiguo): no se pinta línea. */
      (proposerText(item) ? "<small>" + esc(proposerText(item)) + "</small>" : "") +
      (item.notes ? "<p class=\"item-detail\">" + esc(item.notes) + "</p>" : "") +
      "</div><div class=\"item-controls\"><button type=\"button\" class=\"btn secondary\" data-sw-edit=\"" + esc(item.id) + "\">Editar</button> <button type=\"button\" class=\"btn secondary\" data-sw-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar este intercambio\">Eliminar</button></div></div>";
  }).join("");
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>Mis intercambios</h3>" +
    "<p>" + fmtNumber(items.length) + (items.length === 1 ? " intercambio guardado" : " intercambios guardados") + " · ordenados por la fecha de tu turno nuevo, el próximo primero</p></div>" +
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
    date: parsed.myDate, myDate: parsed.myDate, theirDate: parsed.theirDate,
    withWhom: parsed.withWhom,
    myShift: parsed.myShift, theirShift: parsed.theirShift,
    proposedBy: cleanProposedBy(parsed.proposedBy), notes: parsed.notes
  };
  try {
    var saved = saveItems(upsertSwap(state.items, item));
    if (saved && typeof saved.then === "function") await saved;
    state.editingId = null;
    render();
    toast(editing ? "Intercambio actualizado." : "Intercambio guardado con " + item.withWhom + ": tu turno el " + fmtDate(item.myDate) + " y el suyo el " + fmtDate(item.theirDate) + ".");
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
  var dateEl = document.getElementById("swMyDate");
  if (dateEl) dateEl.focus();
  var norm = normalizeSwap(found);
  toast("Editando el intercambio con " + norm.withWhom + " (tu turno el " + fmtDate(norm.myDate) + ", el suyo el " + fmtDate(norm.theirDate) + "). Revisa los datos y pulsa «Guardar cambios».");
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
    var normDel = normalizeSwap(item);
    ok = deps.confirm
      ? await deps.confirm("¿Eliminar el intercambio con " + normDel.withWhom + " (tu turno el " + fmtDate(normDel.myDate) + ", " + normDel.myShift + "; el suyo el " + fmtDate(normDel.theirDate) + ", " + normDel.theirShift + ")? Esta acción no se puede deshacer.", "Eliminar intercambio")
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

/* Al escribir o cambiar el nombre en «Con quién», la opción «Lo
   propuso <nombre>» del desplegable sigue al nombre nuevo; sin
   nombre vuelve a «Mi compañero/a». */
function onInput(e){
  var t = e && e.target;
  if (!t || t.id !== "swWith") return;
  var opt = document.getElementById("swProposedByThem");
  if (!opt) return;
  var name = String(t.value || "").trim();
  opt.textContent = name ? "Lo propuso " + name : "Mi compañero/a";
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
function injectStyles(){
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById && document.getElementById("swapsStyles")) return;
  var st = document.createElement("style");
  st.id = "swapsStyles";
  st.textContent = ".swaps-root input,.swaps-root textarea,.swaps-root select{font-size:16px;min-height:44px}" +
    ".swaps-root .btn{min-height:44px}";
  document.head.appendChild(st);
}

function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  if (rootEl.classList && rootEl.classList.add) rootEl.classList.add("swaps-root");
  injectStyles();
  /* Migración suave en memoria: los registros antiguos (una sola
     fecha) se muestran ya con las dos fechas; se persisten así en
     el primer guardado, sin escribir nada solo por abrir el módulo. */
  state.items = (Array.isArray(deps.items) ? deps.items : []).map(normalizeSwap);
  state.editingId = null;
  if (!rootEl._swBound){
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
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
  normalizeSwap: normalizeSwap,
  validateSwap: validateSwap,
  proposerText: proposerText,
  upsertSwap: upsertSwap,
  removeSwap: removeSwap
});

})();
