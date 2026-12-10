/* Mi Día 2.0 — Módulo Asistencia en clases.
   Pasar lista por alumno en cada clase registrada (Presente/Ausente),
   con un resumen de asistencias por alumno.
   Almacenamiento: colección propia `attendance` con
   {id, lessonId, studentId, studentName, status, date}.
   Se eligió una colección nueva en lugar de un campo en el registro de
   la clase porque: (1) no infla los registros de lessons ni exige
   migrar los existentes; (2) una clase puede tener varios alumnos y
   cada alumno necesita su propio estado, algo que un único campo en
   la clase no puede representar; (3) cada registro se puede borrar
   por separado con el diálogo de confirmación propio de la app; y
   (4) el estado propio de la clase (status "Asistió", "Programada"…)
   sigue intacto y no se sobrescribe. La fecha del registro es la
   fecha de la clase; si la clase se borra, sus registros quedan
   visibles en "Registros sin clase" hasta que se borren.
   Privacidad (LOPD): todo se hace en este dispositivo; la asistencia
   se guarda cifrada en IndexedDB, como el resto de módulos, y se
   borra con el diálogo de confirmación propio de la app. No se envía
   ningún dato a ningún servidor. Funciona sin conexión. */
(function(){
"use strict";

var VERSION = 1;

var MAX_ITEMS = 2000;
var MAX_NAME_LENGTH = 120;

/* ---------- Estado y dependencias ---------- */
var deps = {};
var rootEl = null;
var state = { items: [], lessons: [], students: [] };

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
/* lessonStudents(lesson, students): alumnos de una clase.
   Una clase (lessons.title, "Alumno / clase") normalmente es de un
   solo alumno; si el título coincide exactamente con el nombre de un
   alumno registrado, se devuelve ese alumno. Si la clase trae
   studentIds (lista de identificadores), se devuelven esos alumnos.
   En cualquier otro caso se devuelve una única entrada con el título
   de la clase como nombre, para poder pasar lista aunque el alumno
   no esté en la ficha de alumnos. No modifica los datos recibidos. */
function lessonStudents(lesson, students){
  var l = lesson || {};
  var list = Array.isArray(students) ? students : [];
  if (Array.isArray(l.studentIds) && l.studentIds.length){
    var byId = {};
    for (var i = 0; i < list.length; i++){
      if (list[i] && list[i].id != null) byId[String(list[i].id)] = list[i];
    }
    var found = [];
    for (var j = 0; j < l.studentIds.length; j++){
      var s = byId[String(l.studentIds[j])];
      if (s) found.push({ id: s.id, name: String(s.title || "").trim() || "Alumno" });
    }
    if (found.length) return found;
  }
  if (l.studentId != null && String(l.studentId) !== ""){
    for (var k = 0; k < list.length; k++){
      if (String(list[k].id) === String(l.studentId)){
        return [{ id: list[k].id, name: String(list[k].title || "").trim() || "Alumno" }];
      }
    }
  }
  var title = String(l.title || "").trim();
  if (title){
    var lower = title.toLowerCase();
    for (var m = 0; m < list.length; m++){
      if (String(list[m].title || "").trim().toLowerCase() === lower){
        return [{ id: list[m].id, name: String(list[m].title || "").trim() }];
      }
    }
  }
  return [{ id: "", name: title || "Clase sin nombre" }];
}

function recordKey(record){
  return String(record.lessonId || "") + "||" + String(record.studentId || "") + "||" + String(record.studentName || "").toLowerCase();
}

/* upsertAttendance(records, record): crea el registro de asistencia o
   sustituye el existente para esa misma clase y alumno (mismo
   lessonId + studentId, o mismo lessonId + studentName si no hay id
   de alumno). Devuelve una lista nueva; no modifica la recibida. */
function upsertAttendance(records, record){
  var list = Array.isArray(records) ? records.slice() : [];
  var clean = {
    id: String(record.id || ""),
    lessonId: String(record.lessonId || ""),
    studentId: record.studentId == null ? "" : String(record.studentId),
    studentName: String(record.studentName || "").trim().slice(0, MAX_NAME_LENGTH),
    status: record.status === "Ausente" ? "Ausente" : "Presente",
    date: String(record.date || "").slice(0, 10)
  };
  if (!clean.id || !clean.lessonId || !clean.studentName || !clean.date) return list;
  var key = recordKey(clean);
  for (var i = 0; i < list.length; i++){
    if (recordKey(list[i] || {}) === key){
      list[i] = clean;
      return list;
    }
  }
  list.push(clean);
  return list.slice(0, MAX_ITEMS);
}

/* removeAttendance(records, id): devuelve una lista nueva sin el
   registro indicado; no modifica la recibida. */
function removeAttendance(records, id){
  var list = Array.isArray(records) ? records : [];
  return list.filter(function(x){ return String((x || {}).id) !== String(id); });
}

/* sortAttendance(records): por fecha descendente y luego por alumno.
   No modifica la lista recibida. */
function sortAttendance(records){
  var list = Array.isArray(records) ? records.slice() : [];
  list.sort(function(a, b){
    var byDate = String((b || {}).date || "").localeCompare(String((a || {}).date || ""));
    if (byDate) return byDate;
    return String((a || {}).studentName || "").localeCompare(String((b || {}).studentName || ""));
  });
  return list;
}

/* attendanceSummary(records): asistencias por alumno, ordenadas por
   nombre: [{studentId, studentName, present, absent, total, percent}].
   Solo cuentan los registros con estado Presente o Ausente.
   No modifica los datos recibidos. */
function attendanceSummary(records){
  var list = Array.isArray(records) ? records : [];
  var byKey = {};
  for (var i = 0; i < list.length; i++){
    var r = list[i] || {};
    if (r.status !== "Presente" && r.status !== "Ausente") continue;
    var key = String(r.studentId || "") !== ""
      ? "id:" + String(r.studentId)
      : "name:" + String(r.studentName || "").trim().toLowerCase();
    var name = String(r.studentName || "").trim() || "Alumno";
    if (!byKey[key]) byKey[key] = { studentId: r.studentId || "", studentName: name, present: 0, absent: 0, total: 0, percent: 0 };
    if (r.status === "Presente") byKey[key].present++;
    else byKey[key].absent++;
    byKey[key].total++;
  }
  var out = Object.keys(byKey).map(function(k){ return byKey[k]; });
  for (var j = 0; j < out.length; j++){
    out[j].percent = out[j].total ? Math.round(out[j].present * 100 / out[j].total) : 0;
  }
  out.sort(function(a, b){ return a.studentName.localeCompare(b.studentName); });
  return out;
}

/* ---------- Presentación ---------- */
function findRecord(lessonId, student){
  for (var i = 0; i < state.items.length; i++){
    var r = state.items[i] || {};
    if (String(r.lessonId) !== String(lessonId)) continue;
    if (student.id !== "" && String(r.studentId) === String(student.id)) return r;
    if (student.id === "" && String(r.studentName || "").toLowerCase() === String(student.name || "").toLowerCase()) return r;
  }
  return null;
}

function statusPill(record){
  if (!record) return "<span class=\"pill\">Sin pasar lista</span>";
  return record.status === "Presente"
    ? "<span class=\"pill\">✓ Presente</span>"
    : "<span class=\"pill\">✕ Ausente</span>";
}

function lessonCardHtml(lesson){
  var students = lessonStudents(lesson, state.students);
  var recordedIds = {};
  for (var i = 0; i < state.items.length; i++){
    if (String(state.items[i].lessonId) === String(lesson.id)) recordedIds[String(state.items[i].studentId || "") + "||" + String(state.items[i].studentName || "").toLowerCase()] = true;
  }
  var rows = students.map(function(student){
    var record = findRecord(lesson.id, student);
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(student.name) + "</b>" +
      "<small>" + statusPill(record) + "</small></div>" +
      "<div class=\"item-controls\">" +
      "<button type=\"button\" class=\"btn secondary\" data-at-mark=\"" + esc(lesson.id) + "\" data-at-student=\"" + esc(student.id) + "\" data-at-name=\"" + esc(student.name) + "\" data-at-status=\"Presente\">Presente</button> " +
      "<button type=\"button\" class=\"btn secondary\" data-at-mark=\"" + esc(lesson.id) + "\" data-at-student=\"" + esc(student.id) + "\" data-at-name=\"" + esc(student.name) + "\" data-at-status=\"Ausente\">Ausente</button>" +
      (record ? " <button type=\"button\" class=\"btn secondary\" data-at-delete=\"" + esc(record.id) + "\" aria-label=\"Borrar este registro de asistencia\">Eliminar</button>" : "") +
      "</div></div>";
  }).join("");
  var extraStudents = state.students.filter(function(s){
    var name = String(s.title || "").trim();
    if (!name) return false;
    for (var k = 0; k < students.length; k++){
      if (String(students[k].id) === String(s.id)) return false;
    }
    return !recordedIds[String(s.id) + "||" + name.toLowerCase()];
  });
  var addRow = "";
  if (extraStudents.length){
    addRow = "<div class=\"item\"><div class=\"item-main\"><b>Añadir alumno a esta clase</b>" +
      "<small>Si la clase tuvo más de un alumno, añádelo aquí</small></div>" +
      "<div class=\"item-controls\"><select data-at-add-select=\"" + esc(lesson.id) + "\" aria-label=\"Alumno\">" +
      extraStudents.map(function(s){ return "<option value=\"" + esc(s.id) + "\">" + esc(String(s.title || "").trim()) + "</option>"; }).join("") +
      "</select> <button type=\"button\" class=\"btn secondary\" data-at-add=\"" + esc(lesson.id) + "\" data-at-status=\"Presente\">Presente</button> " +
      "<button type=\"button\" class=\"btn secondary\" data-at-add=\"" + esc(lesson.id) + "\" data-at-status=\"Ausente\">Ausente</button></div></div>";
  }
  var head = "<b>" + esc(lesson.title || "Clase") + "</b><small>" + esc(fmtDate(lesson.date)) +
    (lesson.time ? " · " + esc(String(lesson.time).slice(0, 5)) : "") +
    (lesson.subject ? " · " + esc(lesson.subject) : "") +
    (lesson.status ? " · " + esc(lesson.status) : "") + "</small>";
  return "<section class=\"card\"><div class=\"section-head\"><div><h3>" + head + "</h3></div></div>" + rows + addRow + "</section>";
}

function summaryHtml(){
  var summary = attendanceSummary(state.items);
  if (!summary.length){
    return "<section class=\"card\"><h3>Resumen por alumno</h3><p class=\"muted\">Aún no hay asistencias registradas. Pasa lista en una clase y el resumen aparecerá aquí.</p></section>";
  }
  var cards = summary.map(function(s){
    return "<div class=\"stat-card\"><small>" + esc(s.studentName) + "</small><strong>" + fmtNumber(s.percent) + " %</strong><small>" +
      fmtNumber(s.present) + " " + (s.present === 1 ? "presente" : "presentes") + " · " +
      fmtNumber(s.absent) + " " + (s.absent === 1 ? "ausencia" : "ausencias") + " · " +
      fmtNumber(s.total) + " " + (s.total === 1 ? "clase" : "clases") + "</small></div>";
  }).join("");
  return "<section class=\"card\"><h3>Resumen por alumno</h3><div class=\"stats-grid\">" + cards + "</div></section>";
}

function orphansHtml(){
  var lessonIds = {};
  for (var i = 0; i < state.lessons.length; i++) lessonIds[String(state.lessons[i].id)] = true;
  var orphans = state.items.filter(function(r){ return !lessonIds[String((r || {}).lessonId)]; });
  if (!orphans.length) return "";
  var rows = sortAttendance(orphans).map(function(r){
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(r.studentName) + " · " + (r.status === "Presente" ? "✓ Presente" : "✕ Ausente") + "</b>" +
      "<small>" + esc(fmtDate(r.date)) + " · la clase ya no existe</small></div>" +
      "<div class=\"item-controls\"><button type=\"button\" class=\"btn secondary\" data-at-delete=\"" + esc(r.id) + "\" aria-label=\"Borrar este registro de asistencia\">Eliminar</button></div></div>";
  }).join("");
  return "<section class=\"card\"><h3>Registros sin clase</h3><p class=\"muted\">Estas asistencias pertenecen a clases que ya se borraron. Puedes borrarlas aquí.</p>" + rows + "</section>";
}

function render(){
  if (!rootEl) return;
  var lessons = state.lessons.slice().sort(function(a, b){
    var byDate = String((b || {}).date || "").localeCompare(String((a || {}).date || ""));
    if (byDate) return byDate;
    return String((b || {}).id || "").localeCompare(String((a || {}).id || ""));
  });
  var lessonsHtml = lessons.length
    ? lessons.map(lessonCardHtml).join("")
    : "<div class=\"empty\"><b>Sin clases registradas</b>Registra primero una clase en Clases particulares y podrás pasar lista aquí.</div>";
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Asistencia en clases</h2><p>Pasa lista por alumno en cada clase y consulta el resumen</p></div>" +
    (state.items.length ? "<button type=\"button\" class=\"btn secondary\" data-at-clear>Borrar toda la asistencia</button>" : "") + "</div>" +
    summaryHtml() +
    lessonsHtml +
    orphansHtml() +
    "<p class=\"muted\">La asistencia queda guardada solo en este dispositivo. Nada se envía a ningún servidor.</p>";
}

function newId(){
  if (window.crypto && crypto.randomUUID) return "at-" + crypto.randomUUID();
  return "at" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function saveItems(next){
  state.items = next.slice(0, MAX_ITEMS);
  if (typeof deps.onItems === "function") return deps.onItems(state.items.slice());
  return undefined;
}

/* ---------- Acciones ---------- */
async function onMark(lessonId, studentId, studentName, status){
  var lesson = null;
  for (var i = 0; i < state.lessons.length; i++){
    if (String(state.lessons[i].id) === String(lessonId)){ lesson = state.lessons[i]; break; }
  }
  if (!lesson){ toast("Esa clase ya no está en la lista."); return; }
  var existing = findRecord(lessonId, { id: studentId || "", name: studentName });
  var record = {
    id: existing ? existing.id : newId(),
    lessonId: String(lessonId),
    studentId: studentId || "",
    studentName: String(studentName || "").trim().slice(0, MAX_NAME_LENGTH),
    status: status === "Ausente" ? "Ausente" : "Presente",
    date: String(lesson.date || "").slice(0, 10) || todayIso()
  };
  try {
    var saved = saveItems(upsertAttendance(state.items, record));
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast(record.studentName + ": " + (record.status === "Presente" ? "presente" : "ausente") + " el " + fmtDate(record.date) + ".");
  } catch (e) {
    toast("No se ha podido guardar la asistencia: " + ((e && e.message) || "error desconocido"));
  }
}

async function onDelete(id){
  var record = null;
  for (var i = 0; i < state.items.length; i++){
    if (state.items[i].id === id){ record = state.items[i]; break; }
  }
  if (!record){ toast("Ese registro de asistencia ya no está en la lista."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Eliminar la asistencia de " + record.studentName + " (" + (record.status === "Presente" ? "presente" : "ausente") + ", " + fmtDate(record.date) + ")? Esta acción no se puede deshacer.", "Eliminar asistencia")
      : true;
  } catch (e) {
    toast("No se ha podido pedir la confirmación: " + ((e && e.message) || "error desconocido"));
    return;
  }
  if (!ok) return;
  try {
    var saved = saveItems(removeAttendance(state.items, id));
    if (saved && typeof saved.then === "function") await saved;
    render();
    toast("Asistencia eliminada.");
  } catch (e) {
    toast("No se ha podido eliminar la asistencia: " + ((e && e.message) || "error desconocido"));
  }
}

async function onClearAll(){
  if (!state.items.length){ toast("No hay asistencias para borrar."); return; }
  var ok;
  try {
    ok = deps.confirm
      ? await deps.confirm("¿Borrar todos los registros de asistencia (" + state.items.length + ")? Esta acción no se puede deshacer.", "Borrar toda la asistencia")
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
    toast("Se han borrado todos los registros de asistencia.");
  } catch (e) {
    toast("No se han podido borrar los registros de asistencia: " + ((e && e.message) || "error desconocido"));
  }
}

function onClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-at-mark],[data-at-add],[data-at-delete],[data-at-clear]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-at-clear")){ onClearAll(); return; }
  if (t.hasAttribute("data-at-delete")){ onDelete(t.getAttribute("data-at-delete")); return; }
  if (t.hasAttribute("data-at-mark")){
    onMark(t.getAttribute("data-at-mark"), t.getAttribute("data-at-student") || "", t.getAttribute("data-at-name") || "", t.getAttribute("data-at-status"));
    return;
  }
  if (t.hasAttribute("data-at-add")){
    var lessonId = t.getAttribute("data-at-add");
    var select = rootEl.querySelector("[data-at-add-select=\"" + lessonId + "\"]");
    if (!select || !select.value){ toast("Elige primero el alumno."); return; }
    var option = select.options[select.selectedIndex];
    var name = option ? String(option.textContent || "").trim() : "";
    onMark(lessonId, select.value, name, t.getAttribute("data-at-status"));
  }
}

/* ---------- Montaje (lo llama app.js, como con Mis entrenamientos) ---------- */
function mount(root, opts){
  deps = opts || {};
  rootEl = root;
  state.items = Array.isArray(deps.items) ? deps.items.slice() : [];
  state.lessons = Array.isArray(deps.lessons) ? deps.lessons.slice() : [];
  state.students = Array.isArray(deps.students) ? deps.students.slice() : [];
  if (!rootEl._atBound){
    rootEl.addEventListener("click", onClick);
    rootEl._atBound = true;
  }
  try { render(); }
  catch (e) {
    try {
      rootEl.innerHTML = "<section class=\"card\"><h3>Asistencia en clases</h3><p>No se ha podido mostrar el módulo (" + esc((e && e.message) || "error desconocido") + "). Tus registros de asistencia no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar Asistencia en clases: " + ((e && e.message) || "error desconocido"));
  }
}

window.MiDiaAttendance = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  lessonStudents: lessonStudents,
  upsertAttendance: upsertAttendance,
  removeAttendance: removeAttendance,
  sortAttendance: sortAttendance,
  attendanceSummary: attendanceSummary
});

})();
