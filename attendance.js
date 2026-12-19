/* Mi Todo — Módulo Asistencia en clases.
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
function studentIndex(students){
  var list = Array.isArray(students) ? students : [];
  var byId = {}, byName = {};
  for (var i = 0; i < list.length; i++){
    var st = list[i];
    if (!st) continue;
    if (st.id != null) byId[String(st.id)] = st;
    var name = String(st.title || "").trim().toLowerCase();
    if (name && !byName[name]) byName[name] = st;
  }
  return { byId: byId, byName: byName };
}
function lessonStudentsWithIndex(lesson, index){
  var l = lesson || {};
  if (Array.isArray(l.studentIds) && l.studentIds.length){
    var found = [];
    for (var j = 0; j < l.studentIds.length; j++){
      var s = index.byId[String(l.studentIds[j])];
      if (s) found.push({ id: s.id, name: String(s.title || "").trim() || "Alumno" });
    }
    if (found.length) return found;
  }
  if (l.studentId != null && String(l.studentId) !== ""){
    var byId = index.byId[String(l.studentId)];
    if (byId) return [{ id: byId.id, name: String(byId.title || "").trim() || "Alumno" }];
  }
  var title = String(l.title || "").trim();
  if (title){
    var byName = index.byName[title.toLowerCase()];
    if (byName) return [{ id: byName.id, name: String(byName.title || "").trim() }];
  }
  return [{ id: "", name: title || "Clase sin nombre" }];
}
function lessonStudents(lesson, students){
  return lessonStudentsWithIndex(lesson, studentIndex(students));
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
  if (t.hasAttribute("data-at-clear")){ onClearAll().catch(function(e){ toast("No se han podido borrar los registros de asistencia: " + ((e && e.message) || "error desconocido")); }); return; }
  if (t.hasAttribute("data-at-delete")){ onDelete(t.getAttribute("data-at-delete")).catch(function(e){ toast("No se ha podido eliminar la asistencia: " + ((e && e.message) || "error desconocido")); }); return; }
  if (t.hasAttribute("data-at-mark")){
    onMark(t.getAttribute("data-at-mark"), t.getAttribute("data-at-student") || "", t.getAttribute("data-at-name") || "", t.getAttribute("data-at-status"))
      .catch(function(e){ toast("No se ha podido guardar la asistencia: " + ((e && e.message) || "error desconocido")); });
    return;
  }
  if (t.hasAttribute("data-at-add")){
    var lessonId = t.getAttribute("data-at-add");
    var select = null; rootEl.querySelectorAll("[data-at-add-select]").forEach(function(el){ if (el.getAttribute("data-at-add-select") === lessonId) select = el; });
    if (!select || !select.value){ toast("Elige primero el alumno."); return; }
    var option = select.options[select.selectedIndex];
    var name = option ? String(option.textContent || "").trim() : "";
    onMark(lessonId, select.value, name, t.getAttribute("data-at-status"))
      .catch(function(e){ toast("No se ha podido guardar la asistencia: " + ((e && e.message) || "error desconocido")); });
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


/* =====================================================================
   Informe completo de clases (punto 10 de Josemi).
   Modelo puro y testeable (classReport) + vista montable desde la
   página de Clases (mountReport). Solo lee las clases ya guardadas;
   no guarda nada nuevo y todo se calcula en este dispositivo (LOPD).

   Criterios de cálculo (declarados también en la propia vista):
   - Clase impartida: estado «Asistió» o «Pendiente de pago».
     «Programada» aún no se ha dado y «Cancelada» no cuenta como
     impartida ni suma horas ni importe.
   - Cobrado: estado «Asistió» y Cobrado «Sí» (mismo criterio que las
     tarjetas de la página de Clases). Pendiente de cobro: impartida
     con Cobrado distinto de «Sí».
   - Campo nuevo prevCancelled («Sí»/«No» en el formulario de la
     clase): significa que la clase anterior de ese alumno fue
     cancelada. Se cuenta como una cancelación atribuida al alumno y
     a la asignatura de la clase actual, con la fecha de la clase
     actual (la fecha de la cancelada no se conoce). Para no duplicar:
     si esa cancelación ya está registrada como una clase con estado
     «Cancelada» del mismo alumno, anterior a esta clase y sin ninguna
     clase impartida entre medias, la marca se da por ya registrada y
     no suma otra cancelación. Cada clase cancelada registrada puede
     absorber como máximo una marca, y viceversa.
   - Asistencia % = impartidas / (impartidas + cancelaciones sin
     duplicar). Las programadas no entran.
   - Medias por semana/mes/trimestre/cuatrimestre/semestre/año: total
     del periodo elegido dividido entre cuántas unidades de ese tamaño
     caben en los días del periodo (semana = 7 días; mes = 365,25/12;
     trimestre = 365,25/4; cuatrimestre = 365,25/3; semestre =
     365,25/2; año = 365,25). Si el periodo elegido es más corto que
     la unidad, la media es una extrapolación y la vista lo dice.
   - Si una clase tiene varios alumnos, cuenta entera para cada uno
     en la comparativa por alumno (es la clase de cada uno); los
     totales generales salen de las clases, sin duplicar.
   - Clases sin fecha válida: no entran en ningún periodo y se avisa
     de cuántas hay. Duración no válida o vacía: suma 0 horas y se
     avisa. Importe no válido: suma 0 €.
   ===================================================================== */

var REPORT_PERIODS = [
  { id: "4s", label: "Últimas 4 semanas" },
  { id: "mes", label: "Este mes" },
  { id: "trimestre", label: "Este trimestre" },
  { id: "cuatrimestre", label: "Este cuatrimestre" },
  { id: "semestre", label: "Este semestre" },
  { id: "ano", label: "Este año" },
  { id: "todo", label: "Todo" }
];

var MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
var STATUS_ORDER = ["Asistió", "Pendiente de pago", "Programada", "Cancelada"];

function pad2(n){ return String(n).padStart(2, "0"); }
function isoOf(d){ return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function parseDateIso(s){
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").slice(0, 10));
  if (!m) return null;
  var d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
  return d;
}
var validDateCache = {}, validDateCacheSize = 0;
function validDateIso(s){
  var key = String(s || "").slice(0, 10);
  if (Object.prototype.hasOwnProperty.call(validDateCache, key)) return validDateCache[key];
  var value = parseDateIso(key) ? key : "";
  /* Caché acotada: las fechas se repiten mucho entre clases y
     registros de asistencia; sin tope crecería con datos importados. */
  if (validDateCacheSize > 5000){ validDateCache = {}; validDateCacheSize = 0; }
  validDateCache[key] = value; validDateCacheSize++;
  return value;
}
function addDaysIso(iso, n){
  var d = parseDateIso(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + n);
  return isoOf(d);
}
function diffDaysIso(a, b){
  var da = parseDateIso(a), db = parseDateIso(b);
  if (!da || !db) return 0;
  return Math.round((db - da) / 86400000);
}
function mondayOfIso(iso){
  var d = parseDateIso(iso);
  if (!d) return iso;
  var shift = (d.getDay() + 6) % 7; /* lunes = 0 */
  d.setDate(d.getDate() - shift);
  return isoOf(d);
}
function shortDayLabel(iso){
  var d = parseDateIso(iso);
  return d ? d.getDate() + " " + MONTHS_SHORT[d.getMonth()] : String(iso || "");
}
function round2(n){ return Math.round((Number(n) || 0) * 100) / 100; }
function round1(n){ return Math.round((Number(n) || 0) * 10) / 10; }
function parseAmount(v){
  if (typeof v === "number") return isFinite(v) ? v : 0;
  var n = Number(String(v == null ? "" : v).replace(/\s/g, "").replace(",", "."));
  return isFinite(n) ? n : 0;
}
function parseMinutes(v){
  var n = parseAmount(v);
  return n > 0 ? n : 0;
}
function isImpartida(status){ return status === "Asistió" || status === "Pendiente de pago"; }

/* reportRange(periodId, today, lessons): rango [start, end] inclusivo
   del periodo elegido. Los periodos naturales (mes, trimestre,
   cuatrimestre, semestre, año) van desde su inicio hasta hoy. */
function reportRange(periodId, today, lessons){
  var end = validDateIso(today) || todayIso();
  var start = end, label = "Este mes", id = periodId;
  var year = end.slice(0, 4), month = +end.slice(5, 7);
  if (id === "4s"){ start = addDaysIso(end, -27); label = "Últimas 4 semanas"; }
  else if (id === "mes"){ start = end.slice(0, 8) + "01"; label = "Este mes"; }
  else if (id === "trimestre"){ start = year + "-" + pad2(Math.floor((month - 1) / 3) * 3 + 1) + "-01"; label = "Este trimestre"; }
  else if (id === "cuatrimestre"){ start = year + "-" + pad2(Math.floor((month - 1) / 4) * 4 + 1) + "-01"; label = "Este cuatrimestre"; }
  else if (id === "semestre"){ start = year + "-" + (month <= 6 ? "01" : "07") + "-01"; label = "Este semestre"; }
  else if (id === "ano"){ start = year + "-01-01"; label = "Este año"; }
  else if (id === "todo"){
    label = "Todo";
    var dates = (Array.isArray(lessons) ? lessons : [])
      .map(function(l){ return validDateIso((l || {}).date); })
      .filter(Boolean)
      .sort();
    start = dates.length ? dates[0] : end;
    if (dates.length && dates[dates.length - 1] > end) end = dates[dates.length - 1];
  }
  else { id = "mes"; start = end.slice(0, 8) + "01"; label = "Este mes"; }
  if (start > end) start = end;
  return { id: id, label: label, start: start, end: end, days: diffDaysIso(start, end) + 1 };
}

function normalizeLesson(lesson, students, index){
  var l = lesson || {};
  var subject = String(l.subject || "").trim();
  return {
    id: String(l.id == null ? "" : l.id),
    date: validDateIso(l.date),
    time: /^\d{2}:\d{2}/.test(String(l.time || "")) ? String(l.time).slice(0, 5) : "00:00",
    status: String(l.status || "").trim(),
    paid: String(l.paid || "").trim(),
    minutes: parseMinutes(l.duration),
    amount: parseAmount(l.amount),
    subject: subject || "Sin asignatura",
    alumnos: index ? lessonStudentsWithIndex(l, index) : lessonStudents(l, students),
    prevCancelled: String(l.prevCancelled || "").trim() === "Sí"
  };
}
function alumnoKey(alumno){
  return alumno && String(alumno.id || "") !== ""
    ? "id:" + String(alumno.id)
    : "name:" + String((alumno && alumno.name) || "").trim().toLowerCase();
}

/* cancellationEvents(lessons, students): cancelaciones sin duplicar.
   Devuelve {events, registradas, marcasPrevias, previas,
   yaRegistradas}. Cada evento: {date, alumno, alumnoKey, materia,
   origen: "estado"|"previa", lessonId}. Ver criterios arriba. */
function cancellationEvents(lessons, students, preNormalized){
  var index = preNormalized ? null : studentIndex(students);
  var norm = (preNormalized || (Array.isArray(lessons) ? lessons : [])
    .map(function(l){ return normalizeLesson(l, students, index); }))
    .filter(function(l){ return !!l.date; })
    .sort(function(a, b){
      var ka = a.date + "T" + a.time, kb = b.date + "T" + b.time;
      if (ka !== kb) return ka < kb ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  var events = [], registradas = 0, marcasPrevias = 0, previas = 0, yaRegistradas = 0;
  var poolByAlumno = {}; /* canceladas registradas aún no absorbidas */
  norm.forEach(function(l){
    l.alumnos.forEach(function(alumno){
      var key = alumnoKey(alumno);
      if (l.prevCancelled){
        marcasPrevias++;
        var pool = poolByAlumno[key] || [];
        if (pool.length){
          pool.pop();
          yaRegistradas++;
        } else {
          previas++;
          events.push({ date: l.date, alumno: alumno.name, alumnoKey: key, materia: l.subject, origen: "previa", lessonId: l.id });
        }
        poolByAlumno[key] = pool;
      }
      if (l.status === "Cancelada"){
        registradas++;
        events.push({ date: l.date, alumno: alumno.name, alumnoKey: key, materia: l.subject, origen: "estado", lessonId: l.id });
        (poolByAlumno[key] = poolByAlumno[key] || []).push(l.id);
      } else if (isImpartida(l.status)){
        /* Una clase impartida rompe la cadena: una marca posterior ya
           no puede referirse a una cancelada anterior a ella. */
        poolByAlumno[key] = [];
      }
    });
  });
  events.sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  return { events: events, registradas: registradas, marcasPrevias: marcasPrevias, previas: previas, yaRegistradas: yaRegistradas };
}

function newAcc(name){
  return {
    name: name, clases: 0, asistidas: 0, pendientesPago: 0, programadas: 0,
    canceladasRegistradas: 0, previas: 0, cancelaciones: 0,
    minutos: 0, importe: 0, cobrado: 0, pendiente: 0, pendienteClases: 0,
    conDuracion: 0, primeraClase: "", ultimaClase: "",
    alumnosSet: {}, materiasCount: {}, horario: "", listaPresentes: 0, listaAusentes: 0
  };
}
function accAddLesson(acc, l){
  if (l.status === "Programada") acc.programadas++;
  if (!isImpartida(l.status)) return;
  acc.clases++;
  if (l.status === "Asistió") acc.asistidas++; else acc.pendientesPago++;
  acc.minutos += l.minutes;
  if (l.minutes > 0) acc.conDuracion++;
  acc.importe += l.amount;
  if (l.status === "Asistió" && l.paid === "Sí") acc.cobrado += l.amount;
  if (l.paid !== "Sí"){ acc.pendiente += l.amount; acc.pendienteClases++; }
  if (!acc.primeraClase || l.date < acc.primeraClase) acc.primeraClase = l.date;
  if (!acc.ultimaClase || l.date > acc.ultimaClase) acc.ultimaClase = l.date;
}
function accFinish(acc, days){
  var semanas = days / 7, meses = days / (365.25 / 12);
  var denom = acc.clases + acc.cancelaciones;
  var materias = Object.keys(acc.materiasCount).sort(function(a, b){
    return acc.materiasCount[b] - acc.materiasCount[a] || a.localeCompare(b);
  });
  var listaTotal = acc.listaPresentes + acc.listaAusentes;
  return {
    name: acc.name,
    clases: acc.clases,
    asistidas: acc.asistidas,
    pendientesPago: acc.pendientesPago,
    programadas: acc.programadas,
    canceladasRegistradas: acc.canceladasRegistradas,
    previas: acc.previas,
    cancelaciones: acc.cancelaciones,
    horas: round2(acc.minutos / 60),
    minutos: acc.minutos,
    importe: round2(acc.importe),
    cobrado: round2(acc.cobrado),
    pendiente: round2(acc.pendiente),
    pendienteClases: acc.pendienteClases,
    asistenciaPct: denom ? round1(acc.clases * 100 / denom) : null,
    clasesSemana: semanas ? round2(acc.clases / semanas) : 0,
    clasesMes: meses ? round2(acc.clases / meses) : 0,
    horasSemana: semanas ? round2(acc.minutos / 60 / semanas) : 0,
    importeMes: meses ? round2(acc.importe / meses) : 0,
    duracionMediaMin: acc.conDuracion ? Math.round(acc.minutos / acc.conDuracion) : null,
    importeMedio: acc.clases ? round2(acc.importe / acc.clases) : null,
    precioHora: acc.minutos > 0 ? round2(acc.importe / (acc.minutos / 60)) : null,
    materiaPrincipal: materias.length ? materias[0] : "",
    alumnos: Object.keys(acc.alumnosSet).length,
    primeraClase: acc.primeraClase,
    ultimaClase: acc.ultimaClase,
    horario: acc.horario || "",
    listaPresentes: acc.listaPresentes,
    listaAusentes: acc.listaAusentes,
    listaTotal: listaTotal,
    listaPct: listaTotal ? round1(acc.listaPresentes * 100 / listaTotal) : null
  };
}
function sortRows(rows){
  return rows.sort(function(a, b){
    return b.clases - a.clases || b.importe - a.importe || a.name.localeCompare(b.name);
  });
}

/* classReport(lessons, opts): informe completo del periodo.
   opts: {period, today, students, attendance, start, end}.
   Si vienen start y end válidos, mandan sobre period. No modifica
   los datos recibidos. */
function classReport(lessons, opts){
  var o = opts || {};
  var students = Array.isArray(o.students) ? o.students : [];
  var all = Array.isArray(lessons) ? lessons : [];
  var range = reportRange(o.period || "mes", o.today, all);
  if (validDateIso(o.start) && validDateIso(o.end) && o.start <= o.end){
    range = { id: "libre", label: "Periodo elegido", start: String(o.start).slice(0, 10), end: String(o.end).slice(0, 10), days: diffDaysIso(o.start, o.end) + 1 };
  }
  var sIndex = studentIndex(students);
  var norm = all.map(function(l){ return normalizeLesson(l, students, sIndex); });
  var sinFecha = norm.filter(function(l){ return !l.date; }).length;
  var inPeriod = norm.filter(function(l){ return l.date && l.date >= range.start && l.date <= range.end; });

  var studentInfo = {};
  students.forEach(function(s){
    if (!s) return;
    var info = { horario: String(s.schedule || "").trim() };
    if (s.id != null && String(s.id) !== "") studentInfo["id:" + String(s.id)] = info;
    var name = String(s.title || "").trim().toLowerCase();
    if (name) studentInfo["name:" + name] = info;
  });

  var total = newAcc("Total");
  var byAlumno = {}, byMateria = {};
  var estadoCount = {};
  var sinDuracion = 0;
  inPeriod.forEach(function(l){
    estadoCount[l.status || "Sin estado"] = (estadoCount[l.status || "Sin estado"] || 0) + 1;
    if (isImpartida(l.status) && l.minutes <= 0) sinDuracion++;
    accAddLesson(total, l);
    var mKey = l.subject.toLowerCase();
    if (!byMateria[mKey]) byMateria[mKey] = newAcc(l.subject);
    accAddLesson(byMateria[mKey], l);
    l.alumnos.forEach(function(alumno){
      var key = alumnoKey(alumno);
      if (!byAlumno[key]){
        byAlumno[key] = newAcc(alumno.name);
        var info = studentInfo[key];
        if (info) byAlumno[key].horario = info.horario;
      }
      accAddLesson(byAlumno[key], l);
      if (isImpartida(l.status)) byAlumno[key].materiasCount[l.subject] = (byAlumno[key].materiasCount[l.subject] || 0) + 1;
      byMateria[mKey].alumnosSet[key] = true;
    });
  });

  /* Cancelaciones sin duplicar, calculadas sobre todo el historial
     (una marca puede referirse a una cancelada de antes del periodo)
     y filtradas después al periodo elegido. */
  var canc = cancellationEvents(all, students, norm);
  var cancInPeriod = canc.events.filter(function(e){ return e.date >= range.start && e.date <= range.end; });
  var yaRegistradasEnPeriodo = 0;
  /* Marcas ya registradas cuya clase actual cae en el periodo: se
     cuentan aparte para poder explicarlo en la vista. */
  var marcasEnPeriodo = inPeriod.reduce(function(sum, l){ return sum + (l.prevCancelled ? l.alumnos.length : 0); }, 0);
  var previasEnPeriodo = cancInPeriod.filter(function(e){ return e.origen === "previa"; }).length;
  yaRegistradasEnPeriodo = Math.max(0, marcasEnPeriodo - previasEnPeriodo);
  cancInPeriod.forEach(function(e){
    total.cancelaciones++;
    if (e.origen === "estado") total.canceladasRegistradas++; else total.previas++;
    var aAcc = byAlumno[e.alumnoKey];
    if (!aAcc){ aAcc = byAlumno[e.alumnoKey] = newAcc(e.alumno); }
    aAcc.cancelaciones++;
    if (e.origen === "estado") aAcc.canceladasRegistradas++; else aAcc.previas++;
    var mKey = e.materia.toLowerCase();
    if (!byMateria[mKey]) byMateria[mKey] = newAcc(e.materia);
    byMateria[mKey].cancelaciones++;
    if (e.origen === "estado") byMateria[mKey].canceladasRegistradas++; else byMateria[mKey].previas++;
  });

  /* Lista pasada (attendance) en el periodo, por alumno. */
  (Array.isArray(o.attendance) ? o.attendance : []).forEach(function(r){
    if (!r || (r.status !== "Presente" && r.status !== "Ausente")) return;
    var d = validDateIso(r.date);
    if (!d || d < range.start || d > range.end) return;
    var key = String(r.studentId || "") !== "" ? "id:" + String(r.studentId) : "name:" + String(r.studentName || "").trim().toLowerCase();
    var acc = byAlumno[key];
    if (!acc && String(r.studentId || "") !== ""){
      acc = byAlumno["name:" + String(r.studentName || "").trim().toLowerCase()];
    }
    if (!acc) return;
    if (r.status === "Presente") acc.listaPresentes++; else acc.listaAusentes++;
  });

  var porAlumno = sortRows(Object.keys(byAlumno).map(function(k){ return accFinish(byAlumno[k], range.days); }));
  var porMateria = sortRows(Object.keys(byMateria).map(function(k){ return accFinish(byMateria[k], range.days); }));
  var t = accFinish(total, range.days);

  var unidades = [
    { id: "semana", label: "Por semana", diasUnidad: 7 },
    { id: "mes", label: "Por mes", diasUnidad: 365.25 / 12 },
    { id: "trimestre", label: "Por trimestre", diasUnidad: 365.25 / 4 },
    { id: "cuatrimestre", label: "Por cuatrimestre", diasUnidad: 365.25 / 3 },
    { id: "semestre", label: "Por semestre", diasUnidad: 365.25 / 2 },
    { id: "ano", label: "Por año", diasUnidad: 365.25 }
  ];
  var medias = unidades.map(function(u){
    var n = range.days / u.diasUnidad;
    return {
      id: u.id, label: u.label, unidades: round2(n),
      extrapolada: range.days < u.diasUnidad,
      clases: n ? round2(t.clases / n) : 0,
      horas: n ? round2(t.horas / n) : 0,
      importe: n ? round2(t.importe / n) : 0,
      cobrado: n ? round2(t.cobrado / n) : 0,
      cancelaciones: n ? round2(t.cancelaciones / n) : 0
    };
  });

  /* Evolución: por semana (lunes a domingo) hasta ~4 meses de rango;
     por mes natural en rangos más largos. Incluye periodos a cero. */
  /* Rangos de más de 20 años (p. ej. una fecha con el año mal
     tecleado) se agrupan por año: por meses serían miles de
     cubetas y el gráfico/tabla crecerían sin aportar nada. */
  var gran = range.days <= 124 ? "semana" : (range.days > 365.25 * 20 ? "ano" : "mes");
  var buckets = [], bucketIndex = {};
  if (gran === "semana"){
    var cur = mondayOfIso(range.start), lastMonday = mondayOfIso(range.end);
    while (cur <= lastMonday){
      bucketIndex[cur] = buckets.length;
      buckets.push({ key: cur, label: shortDayLabel(cur), clases: 0, cancelaciones: 0, importe: 0, horas: 0 });
      cur = addDaysIso(cur, 7);
    }
  } else if (gran === "ano") {
    for (var yy = +range.start.slice(0, 4); yy <= +range.end.slice(0, 4); yy++){
      var yKey = String(yy);
      bucketIndex[yKey] = buckets.length;
      buckets.push({ key: yKey, label: yKey, clases: 0, cancelaciones: 0, importe: 0, horas: 0 });
    }
  } else {
    var y = +range.start.slice(0, 4), m = +range.start.slice(5, 7);
    var endY = +range.end.slice(0, 4), endM = +range.end.slice(5, 7);
    while (y < endY || (y === endY && m <= endM)){
      var key = y + "-" + pad2(m);
      bucketIndex[key] = buckets.length;
      buckets.push({ key: key, label: MONTHS_SHORT[m - 1] + " " + String(y).slice(2), clases: 0, cancelaciones: 0, importe: 0, horas: 0 });
      m++; if (m > 12){ m = 1; y++; }
    }
  }
  function bucketFor(date){
    var k = gran === "semana" ? mondayOfIso(date) : (gran === "ano" ? date.slice(0, 4) : date.slice(0, 7));
    return bucketIndex[k] == null ? null : buckets[bucketIndex[k]];
  }
  inPeriod.forEach(function(l){
    if (!isImpartida(l.status)) return;
    var b = bucketFor(l.date);
    if (!b) return;
    b.clases++; b.importe += l.amount; b.horas += l.minutes / 60;
  });
  cancInPeriod.forEach(function(e){
    var b = bucketFor(e.date);
    if (b) b.cancelaciones++;
  });
  buckets.forEach(function(b){ b.importe = round2(b.importe); b.horas = round2(b.horas); });

  var porEstado = STATUS_ORDER
    .filter(function(s){ return estadoCount[s]; })
    .map(function(s){ return { label: s, value: estadoCount[s] }; });
  Object.keys(estadoCount).sort().forEach(function(s){
    if (STATUS_ORDER.indexOf(s) === -1) porEstado.push({ label: s, value: estadoCount[s] });
  });

  return {
    period: range,
    empty: inPeriod.length === 0,
    hasLessons: norm.some(function(l){ return !!l.date; }),
    totals: {
      clasesRegistradas: inPeriod.length,
      clases: t.clases,
      asistidas: t.asistidas,
      pendientesPago: t.pendientesPago,
      programadas: t.programadas,
      horas: t.horas,
      minutos: t.minutos,
      importe: t.importe,
      cobrado: t.cobrado,
      pendiente: t.pendiente,
      pendienteClases: t.pendienteClases,
      asistenciaPct: t.asistenciaPct,
      alumnos: porAlumno.length,
      materias: porMateria.length,
      duracionMediaMin: t.duracionMediaMin,
      importeMedio: t.importeMedio,
      precioHora: t.precioHora,
      sinFecha: sinFecha,
      sinDuracion: sinDuracion,
      cancelaciones: {
        registradas: t.canceladasRegistradas,
        marcasPrevias: marcasEnPeriodo,
        previas: t.previas,
        yaRegistradas: yaRegistradasEnPeriodo,
        total: t.cancelaciones,
        tasaPct: (t.clases + t.cancelaciones) ? round1(t.cancelaciones * 100 / (t.clases + t.cancelaciones)) : null
      }
    },
    medias: medias,
    porAlumno: porAlumno,
    porMateria: porMateria,
    porEstado: porEstado,
    evolucion: {
      granularity: gran,
      labels: buckets.map(function(b){ return b.label; }),
      clases: buckets.map(function(b){ return b.clases; }),
      cancelaciones: buckets.map(function(b){ return b.cancelaciones; }),
      importe: buckets.map(function(b){ return b.importe; }),
      horas: buckets.map(function(b){ return b.horas; })
    }
  };
}


/* ---------- Vista «Informe de clases» ---------- */
var reportRootEl = null;
var reportDeps = {};
var reportData = { lessons: [], students: [], attendance: [] };
var reportState = {
  open: false,
  period: "mes",
  sortAlumno: { key: "clases", dir: -1 },
  sortMateria: { key: "clases", dir: -1 },
  /* Estado visible de la generación del PDF: se conserva entre
     remontajes de la vista para que nunca haya un fallo silencioso. */
  pdfBusy: false,
  pdfStatus: "",
  pdfError: false
};
var reportModel = null;

var FALLBACK_PALETTE = ["#c96f4a", "#7d9b76", "#d9a441", "#5b8a9e", "#d96c5f", "#9a8ab8", "#e8a87c", "#c98a9a", "#a3a35c", "#8a7a68"];
function chartsApi(){
  var r = (typeof window !== "undefined" && window.MiDiaReports) || null;
  return r && r.charts ? r.charts : null;
}
function palette(){
  var c = chartsApi();
  return c && Array.isArray(c.palette) && c.palette.length ? c.palette : FALLBACK_PALETTE;
}
function fmtMoney(n){
  if (reportDeps.money) return reportDeps.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function fmtNum(n, dec){
  return Number(n || 0).toLocaleString("es-ES", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec == null ? 2 : dec });
}
function fmtPct(n){ return n == null ? "—" : fmtNum(n, 1) + " %"; }
function fmtHoras(n){ return fmtNum(n, n % 1 ? 1 : 0) + " h"; }

var REPORT_STYLES_ID = "mi-dia-clases-inf-styles";
function injectReportStyles(){
  if (typeof document === "undefined" || document.getElementById(REPORT_STYLES_ID)) return;
  var style = document.createElement("style");
  style.id = REPORT_STYLES_ID;
  style.textContent = [
    ".clases-inf-root{margin-top:16px}",
    ".clases-inf-root .clases-inf-open-btn{width:100%;min-height:52px;font-size:16px;border-radius:14px}",
    ".clases-inf-root .clases-inf-chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}",
    ".clases-inf-root .clases-inf-chip{min-height:44px;padding:10px 14px;border:1px solid var(--line,#e4e9df);border-radius:999px;background:var(--surface,#fff);color:var(--text,#27352e);font-size:16px;cursor:pointer}",
    ".clases-inf-root .clases-inf-chip.active{background:var(--accent,#718b72);color:#fff;border-color:var(--accent,#718b72);font-weight:700}",
    ".clases-inf-root .clases-inf-back{min-height:44px;font-size:16px}",
    ".clases-inf-root .clases-inf-pdf{margin:4px 0 14px}",
    ".clases-inf-root .clases-inf-pdf-btn{width:100%;min-height:52px;font-size:16px;border-radius:14px}",
    ".clases-inf-root .clases-inf-pdf-btn[disabled]{opacity:.55}",
    ".clases-inf-root .clases-inf-pdf-status{font-size:14px;line-height:1.55;color:var(--muted,#7d8980);margin:8px 2px 0}",
    ".clases-inf-root .clases-inf-pdf-status.error{border-left:3px solid #b3543f;padding:10px 12px;background:var(--surface2,#eef1e8);border-radius:8px;color:var(--text,#27352e)}",
    ".clases-inf-root .clases-inf-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}",
    ".clases-inf-root .clases-inf-stat{background:var(--surface2,#eef1e8);border-radius:12px;padding:12px;min-width:0}",
    ".clases-inf-root .clases-inf-stat b{display:block;font-size:20px;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-stat span{display:block;font-size:14px;color:var(--muted,#7d8980)}",
    ".clases-inf-root .clases-inf-stat small{display:block;font-size:13px;color:var(--muted,#7d8980);margin-top:2px}",
    ".clases-inf-root .clases-inf-section{margin-top:16px}",
    ".clases-inf-root canvas.clases-inf-chart{width:100%;display:block}",
    ".clases-inf-root canvas.clases-inf-donut{max-width:320px;margin:0 auto}",
    ".clases-inf-root .clases-inf-legend{list-style:none;margin:10px 0 2px;padding:0;display:grid;gap:2px}",
    ".clases-inf-root .clases-inf-legend li{display:flex;align-items:center;gap:9px;min-height:32px;font-size:15px}",
    ".clases-inf-root .clases-inf-legend i{width:14px;height:14px;border-radius:4px;flex:0 0 auto}",
    ".clases-inf-root .clases-inf-legend .clases-inf-legend-label{flex:1;min-width:0;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-legend b{font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".clases-inf-root .clases-inf-legend .clases-inf-legend-pct{color:var(--muted,#7d8980);min-width:56px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".clases-inf-root .clases-inf-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}",
    ".clases-inf-root .clases-inf-table{width:100%;min-width:640px;border-collapse:collapse;font-size:15px}",
    ".clases-inf-root .clases-inf-table th,.clases-inf-root .clases-inf-table td{padding:8px 6px;border-bottom:1px solid var(--line,#e4e9df);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".clases-inf-root .clases-inf-table th:first-child,.clases-inf-root .clases-inf-table td:first-child{text-align:left;white-space:normal;overflow-wrap:anywhere;min-width:110px}",
    ".clases-inf-root .clases-inf-table .clases-inf-sort{min-height:44px;padding:6px 4px;border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;text-align:inherit}",
    ".clases-inf-root .clases-inf-medias{min-width:0}",
    ".clases-inf-root .clases-inf-note{font-size:14px;line-height:1.55;color:var(--muted,#7d8980)}",
    ".clases-inf-root .clases-inf-warn{border-left:3px solid #d9a441;padding:10px 12px;background:var(--surface2,#eef1e8);border-radius:8px;font-size:14px;line-height:1.55}",
    ".clases-inf-root details.clases-inf-alumno{border-bottom:1px solid var(--line,#e4e9df)}",
    ".clases-inf-root details.clases-inf-alumno summary{min-height:44px;display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;cursor:pointer;padding:6px 0}",
    ".clases-inf-root .clases-inf-alumno-body{font-size:15px;line-height:1.6;padding:0 0 12px;color:var(--text,#27352e)}",
    "@media(min-width:700px){.clases-inf-root .clases-inf-stats{grid-template-columns:repeat(4,1fr)}}"
  ].join("\n");
  document.head.appendChild(style);
}

function topItems(rows, valueKey, max){
  var items = rows.filter(function(r){ return r[valueKey] > 0; })
    .map(function(r){ return { label: r.name, value: r[valueKey] }; });
  if (items.length <= max) return items;
  var head = items.slice(0, max - 1);
  var rest = items.slice(max - 1);
  head.push({
    label: "Otros (" + rest.length + ")",
    value: round2(rest.reduce(function(s, x){ return s + x.value; }, 0))
  });
  return head;
}
function withColors(items){
  var pal = palette();
  return items.map(function(it, i){
    return { label: it.label, value: it.value, color: pal[i % pal.length] };
  });
}
function donutLegendHtml(items, fmtValue){
  var total = items.reduce(function(s, x){ return s + x.value; }, 0);
  if (!total) return "";
  return "<ul class=\"clases-inf-legend\">" + items.map(function(it){
    return "<li><i style=\"background:" + esc(it.color) + "\"></i>" +
      "<span class=\"clases-inf-legend-label\">" + esc(it.label) + "</span>" +
      "<b>" + esc(fmtValue(it.value)) + "</b>" +
      "<span class=\"clases-inf-legend-pct\">" + esc(fmtPct(round1(it.value * 100 / total))) + "</span></li>";
  }).join("") + "</ul>";
}
function chartSectionHtml(title, kind, aria, extraHtml){
  return "<section class=\"card clases-inf-section\"><h3>" + esc(title) + "</h3>" +
    "<canvas class=\"clases-inf-chart\" data-ci-chart=\"" + kind + "\" role=\"img\" aria-label=\"" + esc(aria) + "\"></canvas>" +
    (extraHtml || "") + "</section>";
}
function ariaItems(items, fmtValue){
  return items.map(function(it){ return it.label + ": " + fmtValue(it.value); }).join(", ");
}

var ALUMNO_COLS = [
  { key: "name", label: "Alumno" },
  { key: "clases", label: "Clases" },
  { key: "horas", label: "Horas" },
  { key: "importe", label: "Importe" },
  { key: "cobrado", label: "Cobrado" },
  { key: "pendiente", label: "Pendiente" },
  { key: "asistenciaPct", label: "Asistencia" },
  { key: "cancelaciones", label: "Cancel." },
  { key: "clasesSemana", label: "Clases/sem." },
  { key: "clasesMes", label: "Clases/mes" }
];
var MATERIA_COLS = [
  { key: "name", label: "Asignatura" },
  { key: "clases", label: "Clases" },
  { key: "horas", label: "Horas" },
  { key: "importe", label: "Importe" },
  { key: "alumnos", label: "Alumnos" },
  { key: "asistenciaPct", label: "Asistencia" },
  { key: "cancelaciones", label: "Cancel." },
  { key: "clasesSemana", label: "Clases/sem." },
  { key: "clasesMes", label: "Clases/mes" }
];
function cellText(row, key){
  var v = row[key];
  if (key === "name") return v;
  if (key === "importe" || key === "cobrado" || key === "pendiente") return fmtMoney(v);
  if (key === "asistenciaPct") return fmtPct(v);
  if (key === "horas" || key === "clasesSemana" || key === "clasesMes") return fmtNum(v, 2).replace(/,00$/, "");
  return fmtNum(v, 0);
}
function sortedForTable(rows, sort){
  var out = rows.slice();
  out.sort(function(a, b){
    var va = a[sort.key], vb = b[sort.key];
    var cmp;
    if (typeof va === "string" || typeof vb === "string"){
      cmp = String(va || "").localeCompare(String(vb || ""));
    } else {
      cmp = (va == null ? -Infinity : va) - (vb == null ? -Infinity : vb);
    }
    if (cmp === 0) cmp = a.name.localeCompare(b.name);
    return cmp * sort.dir;
  });
  return out;
}
function tableHtml(rows, cols, sort, tableId){
  var head = cols.map(function(c){
    var arrow = sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : "";
    return "<th><button type=\"button\" class=\"clases-inf-sort\" data-ci-sort=\"" + tableId + "\" data-ci-sort-key=\"" + c.key + "\" aria-label=\"Ordenar por " + esc(c.label) + "\">" + esc(c.label) + arrow + "</button></th>";
  }).join("");
  var body = sortedForTable(rows, sort).map(function(r){
    return "<tr>" + cols.map(function(c){ return "<td>" + esc(cellText(r, c.key)) + "</td>"; }).join("") + "</tr>";
  }).join("");
  return "<div class=\"clases-inf-table-wrap\"><table class=\"clases-inf-table\"><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>" +
    "<p class=\"clases-inf-note\">Toca un encabezado para ordenar la tabla. Desliza de lado si no cabe entera.</p>";
}
function alumnoDetailHtml(a){
  var parts = [];
  parts.push("<b>" + fmtNum(a.clases, 0) + "</b> " + (a.clases === 1 ? "clase impartida" : "clases impartidas") +
    " (" + fmtHoras(a.horas) + "), <b>" + esc(fmtMoney(a.importe)) + "</b> de importe, " +
    esc(fmtMoney(a.cobrado)) + " cobrado y " + esc(fmtMoney(a.pendiente)) + " pendiente" +
    (a.pendienteClases ? " (" + a.pendienteClases + " " + (a.pendienteClases === 1 ? "clase" : "clases") + " por cobrar)" : "") + ".");
  parts.push("Media: " + fmtNum(a.clasesSemana, 2) + " clases/semana y " + fmtNum(a.clasesMes, 2) + " clases/mes" +
    (a.duracionMediaMin ? "; duración media " + a.duracionMediaMin + " min" : "") +
    (a.importeMedio != null ? "; " + esc(fmtMoney(a.importeMedio)) + " por clase" : "") +
    (a.precioHora != null ? " (" + esc(fmtMoney(a.precioHora)) + "/h)" : "") + ".");
  if (a.materiaPrincipal) parts.push("Asignatura principal: " + esc(a.materiaPrincipal) + ".");
  if (a.horario) parts.push("Horario habitual: " + esc(a.horario) + ".");
  parts.push("Asistencia " + fmtPct(a.asistenciaPct) + " con " + a.cancelaciones + " " +
    (a.cancelaciones === 1 ? "cancelación" : "cancelaciones") +
    " (" + a.canceladasRegistradas + " registrada" + (a.canceladasRegistradas === 1 ? "" : "s") +
    " con estado Cancelada y " + a.previas + " de clase anterior señalada" + (a.previas === 1 ? "" : "s") + " al crear otra clase).");
  if (a.listaTotal) parts.push("Lista pasada: " + fmtPct(a.listaPct) + " de presencia (" + a.listaPresentes + " presente" + (a.listaPresentes === 1 ? "" : "s") + " y " + a.listaAusentes + " ausencia" + (a.listaAusentes === 1 ? "" : "s") + " en " + a.listaTotal + " registros).");
  if (a.programadas) parts.push("Tiene " + a.programadas + " " + (a.programadas === 1 ? "clase programada" : "clases programadas") + " en el periodo, aún sin impartir.");
  if (a.primeraClase) parts.push("Primera clase del periodo: " + esc(fmtDate(a.primeraClase)) + "; última: " + esc(fmtDate(a.ultimaClase)) + ".");
  return "<details class=\"clases-inf-alumno\"><summary>" + esc(a.name) +
    " <span class=\"pill\">" + fmtNum(a.clases, 0) + " clases · " + esc(fmtMoney(a.importe)) + "</span></summary>" +
    "<div class=\"clases-inf-alumno-body\">" + parts.join(" ") + "</div></details>";
}

/* Tarjetas y avisos del informe, compartidos por la vista y por el
   PDF para que ambos digan exactamente lo mismo. */
function summaryStats(model){
  var t = model.totals, canc = t.cancelaciones;
  return [
    { v: fmtNum(t.clases, 0), k: "Clases impartidas", sub: t.asistidas + " asistidas · " + t.pendientesPago + " pendientes de pago · " + t.programadas + " programadas" },
    { v: fmtHoras(t.horas), k: "Horas impartidas", sub: t.duracionMediaMin ? "Duración media " + t.duracionMediaMin + " min" : "Sin duración registrada" },
    { v: fmtMoney(t.cobrado), k: "Cobrado", sub: "Importe total " + fmtMoney(t.importe) },
    { v: fmtMoney(t.pendiente), k: "Pendiente de cobro", sub: t.pendienteClases + " " + (t.pendienteClases === 1 ? "clase" : "clases") + " por cobrar" },
    { v: fmtPct(t.asistenciaPct), k: "Asistencia", sub: canc.total + " " + (canc.total === 1 ? "cancelación" : "cancelaciones") + " sin duplicar" },
    { v: fmtNum(t.alumnos, 0), k: "Alumnos", sub: t.materias + " " + (t.materias === 1 ? "asignatura" : "asignaturas") + " en el periodo" },
    { v: t.importeMedio != null ? fmtMoney(t.importeMedio) : "—", k: "Importe medio por clase", sub: t.precioHora != null ? fmtMoney(t.precioHora) + " por hora" : "Sin horas para calcular €/h" },
    { v: fmtNum(model.medias[0].clases, 2), k: "Clases por semana (media)", sub: fmtNum(model.medias[1].clases, 2) + " por mes · " + fmtMoney(model.medias[1].importe) + "/mes" }
  ];
}
function cancStatsItems(model){
  var canc = model.totals.cancelaciones;
  return [
    { v: fmtNum(canc.total, 0), k: "Cancelaciones sin duplicar", sub: "Tasa de cancelación " + fmtPct(canc.tasaPct) },
    { v: fmtNum(canc.registradas, 0), k: "Registradas con estado «Cancelada»", sub: "Clases guardadas como canceladas" },
    { v: fmtNum(canc.previas, 0), k: "Clase anterior cancelada (señalada)", sub: "Marcadas al crear la clase siguiente y no registradas aparte" },
    { v: fmtNum(canc.yaRegistradas, 0), k: "Señaladas pero ya registradas", sub: "No se cuentan dos veces" }
  ];
}
function reportWarnings(model, chartsAvailable){
  var t = model.totals, out = [];
  if (t.sinFecha) out.push("Hay " + t.sinFecha + " " + (t.sinFecha === 1 ? "clase" : "clases") + " sin fecha válida fuera del informe: ponles fecha para que cuenten.");
  if (t.sinDuracion) out.push(t.sinDuracion + " " + (t.sinDuracion === 1 ? "clase impartida no tiene" : "clases impartidas no tienen") + " duración válida: suman 0 horas en este informe.");
  if (!chartsAvailable) out.push("Los gráficos no se han podido cargar en este dispositivo; las tablas y cifras siguen siendo correctas. Cierra y vuelve a abrir la app para intentarlo de nuevo.");
  return out;
}
var REPORT_HOW_TEXT = "Cómo se calcula: clase impartida = estado «Asistió» o «Pendiente de pago»; " +
  "cobrado = «Asistió» con Cobrado «Sí»; asistencia % = impartidas ÷ (impartidas + cancelaciones sin duplicar); " +
  "las programadas no cuentan como impartidas. Si una clase tiene varios alumnos, cuenta entera para cada uno en la comparativa por alumno. " +
  "Todo se calcula en este dispositivo con tus datos locales; nada se envía a ningún servidor.";
var REPORT_CANC_TEXT = "Al crear una clase puedes señalar si la clase anterior de ese alumno fue cancelada. " +
  "Esa marca cuenta como una cancelación de ese alumno y esa asignatura, con la fecha de la clase nueva (la fecha de la cancelada no se conoce). " +
  "Si la clase cancelada ya está registrada con estado «Cancelada» y no hubo ninguna clase impartida entre medias, la marca se da por ya registrada y no se cuenta dos veces. " +
  "En clases con varios alumnos, la cancelación cuenta para cada alumno.";

function renderReport(){
  if (!reportRootEl) return;
  injectReportStyles();
  reportRootEl.classList && reportRootEl.classList.add("clases-inf-root");
  if (!reportState.open){
    reportRootEl.innerHTML =
      "<section class=\"card\"><h3>📊 Informe de clases</h3>" +
      "<p class=\"clases-inf-note\">Comparativa por alumno y por asignatura, medias por semana, mes, trimestre, cuatrimestre, semestre y año, evolución y cancelaciones (incluida la clase anterior cancelada).</p>" +
      "<button type=\"button\" class=\"btn primary clases-inf-open-btn\" data-ci-open>Ver informe de clases</button></section>";
    return;
  }
  var model = classReport(reportData.lessons, {
    period: reportState.period,
    students: reportData.students,
    attendance: reportData.attendance
  });
  reportModel = model;
  var t = model.totals, canc = t.cancelaciones;
  var chips = REPORT_PERIODS.map(function(p){
    return "<button type=\"button\" class=\"clases-inf-chip" + (reportState.period === p.id ? " active" : "") +
      "\" data-ci-period=\"" + p.id + "\" aria-pressed=\"" + (reportState.period === p.id) + "\">" + esc(p.label) + "</button>";
  }).join("");
  var head =
    "<div class=\"section-head\"><div><h2>Informe de clases</h2>" +
    "<p>" + esc(model.period.label) + ": del " + esc(fmtDate(model.period.start)) + " al " + esc(fmtDate(model.period.end)) +
    " (" + model.period.days + " días)</p></div>" +
    "<button type=\"button\" class=\"btn secondary clases-inf-back\" data-ci-close>← Volver a Clases</button></div>" +
    "<div class=\"clases-inf-chips\" role=\"group\" aria-label=\"Periodo del informe\">" + chips + "</div>" +
    "<div class=\"clases-inf-pdf\">" +
    "<button type=\"button\" class=\"btn primary clases-inf-pdf-btn\" data-ci-pdf" +
    (reportState.pdfBusy ? " disabled aria-busy=\"true\"" : "") + ">⬇ Descargar/compartir PDF</button>" +
    "<p class=\"clases-inf-pdf-status" + (reportState.pdfError ? " error" : "") +
    "\" data-ci-pdf-status role=\"status\" aria-live=\"polite\">" +
    esc(reportState.pdfStatus || "El PDF se genera en este dispositivo con el periodo elegido (datos y gráficos como imagen). Nada se envía a ningún servidor; tú eliges dónde guardarlo o con quién compartirlo.") +
    "</p></div>";

  if (model.empty){
    reportRootEl.innerHTML = head +
      "<section class=\"card\"><h3>Sin clases en este periodo</h3>" +
      "<p class=\"clases-inf-note\">" + (model.hasLessons
        ? "No hay ninguna clase registrada entre el " + esc(fmtDate(model.period.start)) + " y el " + esc(fmtDate(model.period.end)) + ". Prueba con un periodo más amplio, por ejemplo «Todo»."
        : "Todavía no hay clases registradas. Registra tu primera clase con «＋ Registrar clase» y el informe se calculará solo con tus datos.") +
      "</p>" +
      (t.sinFecha ? "<p class=\"clases-inf-warn\">Además hay " + t.sinFecha + " " + (t.sinFecha === 1 ? "clase" : "clases") + " sin fecha válida: no pueden entrar en ningún periodo hasta que les pongas fecha.</p>" : "") +
      "</section>";
    return;
  }

  var stats = summaryStats(model).map(function(s){
    return "<div class=\"clases-inf-stat\"><b>" + esc(s.v) + "</b><span>" + esc(s.k) + "</span><small>" + esc(s.sub) + "</small></div>";
  }).join("");
  var warnings = reportWarnings(model, !!chartsApi()).map(function(w){
    return "<p class=\"clases-inf-warn\">" + esc(w) + "</p>";
  }).join("");

  var html = head +
    "<section class=\"card\"><h3>Resumen del periodo</h3><div class=\"clases-inf-stats\">" + stats + "</div>" + warnings + "</section>";

  /* Medias por unidad de periodo */
  var mediasRows = model.medias.map(function(m){
    return "<tr><td>" + esc(m.label) + (m.extrapolada ? " *" : "") + "</td><td>" + fmtNum(m.clases, 2) + "</td><td>" +
      fmtNum(m.horas, 2) + "</td><td>" + esc(fmtMoney(m.importe)) + "</td><td>" + esc(fmtMoney(m.cobrado)) +
      "</td><td>" + fmtNum(m.cancelaciones, 2) + "</td></tr>";
  }).join("");
  html += "<section class=\"card clases-inf-section\"><h3>Medias por periodo</h3>" +
    "<div class=\"clases-inf-table-wrap\"><table class=\"clases-inf-table clases-inf-medias\"><thead><tr>" +
    "<th>Media</th><th>Clases</th><th>Horas</th><th>Importe</th><th>Cobrado</th><th>Cancel.</th></tr></thead><tbody>" +
    mediasRows + "</tbody></table></div>" +
    "<p class=\"clases-inf-note\">Medias calculadas sobre los " + model.period.days + " días del periodo elegido" +
    (model.medias.some(function(m){ return m.extrapolada; })
      ? "; las marcadas con * son una extrapolación porque el periodo elegido es más corto que esa unidad (por ejemplo, la media por año de un solo mes)."
      : ".") + "</p></section>";
  if (t.clases > 0){
    html += chartSectionHtml("Clases medias según el tamaño del periodo", "medias",
      "Barras de clases medias: " + model.medias.map(function(m){ return m.label + " " + fmtNum(m.clases, 2); }).join(", "));
  }

  /* Evolución */
  var granLabel = model.evolucion.granularity === "semana" ? "semana" : (model.evolucion.granularity === "ano" ? "año" : "mes");
  html += chartSectionHtml("Evolución de clases por " + granLabel, "evolucion",
    "Línea de clases impartidas y cancelaciones por " + granLabel,
    "<p class=\"clases-inf-note\">Línea continua: clases impartidas. Línea discontinua: cancelaciones sin duplicar.</p>");
  if (t.importe > 0){
    html += chartSectionHtml("Importe de las clases por " + granLabel, "evolucionImporte",
      "Barras del importe por " + granLabel + ": " + model.evolucion.labels.map(function(l, i){
        return l + " " + fmtMoney(model.evolucion.importe[i]);
      }).join(", "));
  }

  /* Por alumno */
  var alumnoClases = withColors(topItems(model.porAlumno, "clases", 8));
  var alumnoImporte = withColors(topItems(model.porAlumno, "importe", 8));
  if (alumnoClases.length){
    html += chartSectionHtml("Clases impartidas por alumno", "alumnoClases",
      "Barras de clases por alumno: " + ariaItems(alumnoClases, function(v){ return fmtNum(v, 0) + " clases"; }));
  }
  if (alumnoImporte.length){
    html += chartSectionHtml("Importe de las clases por alumno", "alumnoImporte",
      "Barras del importe por alumno: " + ariaItems(alumnoImporte, fmtMoney));
  }
  html += "<section class=\"card clases-inf-section\"><h3>Comparativa por alumno</h3>" +
    (model.porAlumno.length
      ? tableHtml(model.porAlumno, ALUMNO_COLS, reportState.sortAlumno, "alumno")
      : "<p class=\"clases-inf-note\">Sin alumnos en este periodo.</p>") +
    "</section>";
  if (model.porAlumno.length){
    html += "<section class=\"card clases-inf-section\"><h3>Características de cada alumno</h3>" +
      model.porAlumno.map(alumnoDetailHtml).join("") + "</section>";
  }

  /* Por materia + estado */
  var materiaItems = withColors(topItems(model.porMateria, "clases", 10));
  if (materiaItems.length){
    html += "<section class=\"card clases-inf-section\"><h3>Clases por asignatura</h3>" +
      "<canvas class=\"clases-inf-chart clases-inf-donut\" data-ci-chart=\"materiaDonut\" role=\"img\" aria-label=\"" +
      esc("Anillo de clases por asignatura: " + ariaItems(materiaItems, function(v){ return fmtNum(v, 0) + " clases"; })) + "\"></canvas>" +
      donutLegendHtml(materiaItems, function(v){ return fmtNum(v, 0) + " clases"; }) + "</section>";
  }
  var estadoItems = withColors(model.porEstado.filter(function(e){ return e.value > 0; }));
  if (estadoItems.length){
    html += "<section class=\"card clases-inf-section\"><h3>Clases registradas por estado</h3>" +
      "<canvas class=\"clases-inf-chart clases-inf-donut\" data-ci-chart=\"estadoDonut\" role=\"img\" aria-label=\"" +
      esc("Anillo de clases por estado: " + ariaItems(estadoItems, function(v){ return fmtNum(v, 0); })) + "\"></canvas>" +
      donutLegendHtml(estadoItems, function(v){ return fmtNum(v, 0); }) +
      "<p class=\"clases-inf-note\">Solo las «Asistió» y «Pendiente de pago» cuentan como impartidas en el resto del informe.</p></section>";
  }
  html += "<section class=\"card clases-inf-section\"><h3>Comparativa por asignatura</h3>" +
    (model.porMateria.length
      ? tableHtml(model.porMateria, MATERIA_COLS, reportState.sortMateria, "materia")
      : "<p class=\"clases-inf-note\">Sin asignaturas en este periodo.</p>") +
    "</section>";

  /* Cancelaciones */
  var cancStats = cancStatsItems(model).map(function(s){
    return "<div class=\"clases-inf-stat\"><b>" + esc(s.v) + "</b><span>" + esc(s.k) + "</span><small>" + esc(s.sub) + "</small></div>";
  }).join("");
  html += "<section class=\"card clases-inf-section\"><h3>Cancelaciones</h3>" +
    "<div class=\"clases-inf-stats\">" + cancStats + "</div>" +
    "<p class=\"clases-inf-note\">" + esc(REPORT_CANC_TEXT) + "</p>";
  var cancPorAlumno = withColors(topItems(model.porAlumno, "cancelaciones", 8));
  if (cancPorAlumno.length){
    html += "<canvas class=\"clases-inf-chart\" data-ci-chart=\"cancelaciones\" role=\"img\" aria-label=\"" +
      esc("Barras de cancelaciones por alumno: " + ariaItems(cancPorAlumno, function(v){ return fmtNum(v, 0); })) + "\"></canvas>";
  } else {
    html += "<p class=\"clases-inf-note\">Sin cancelaciones en este periodo. 🎉</p>";
  }
  html += "</section>";

  html += "<p class=\"clases-inf-note\" style=\"margin-top:16px\">" + esc(REPORT_HOW_TEXT) + "</p>";

  reportRootEl.innerHTML = html;
  scheduleDrawReportCharts();
}

function fitReportCanvas(canvas, heightCss){
  /* DPR limitado a 2: el informe pinta hasta 8 canvas a la vez y a
     DPR 3 cada bitmap ocuparía más del doble sin ganancia visible
     en gráficos de barras/líneas. */
  var dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  var w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 320;
  var h = heightCss || 230;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.height = h + "px";
  var ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx: ctx, w: w, h: h };
}
/* Especificación de cada gráfico del informe, compartida por la vista
   y por el PDF: mismos datos, mismos colores y mismas opciones. */
function reportChartSpec(kind, model){
  var pal = palette();
  if (kind === "medias") return { type: "bar",
    items: model.medias.map(function(m, i){ return { label: m.label.replace("Por ", ""), value: m.clases, color: pal[i % pal.length] }; }),
    opts: { unit: "" } };
  if (kind === "evolucion") return { type: "line",
    series: [
      { label: "Clases impartidas", color: pal[0], values: model.evolucion.clases },
      { label: "Cancelaciones", color: "#b3543f", dashed: true, values: model.evolucion.cancelaciones }
    ],
    opts: { labels: model.evolucion.labels, unit: "", minZero: true } };
  if (kind === "evolucionImporte") return { type: "bar",
    items: model.evolucion.labels.map(function(l, i){ return { label: l, value: model.evolucion.importe[i], color: pal[1] }; }),
    opts: { unit: "eur" } };
  if (kind === "alumnoClases") return { type: "bar",
    items: withColors(topItems(model.porAlumno, "clases", 8)), opts: { unit: "" } };
  if (kind === "alumnoImporte") return { type: "bar",
    items: withColors(topItems(model.porAlumno, "importe", 8)), opts: { unit: "eur" } };
  if (kind === "materiaDonut") return { type: "donut",
    items: withColors(topItems(model.porMateria, "clases", 10)),
    opts: { centerLabel: "clases", centerValue: String(model.totals.clases), legend: false,
      fmtValue: function(v){ return fmtNum(v, 0) + " clases"; } } };
  if (kind === "estadoDonut") return { type: "donut",
    items: withColors(model.porEstado.filter(function(e){ return e.value > 0; })),
    opts: { centerLabel: "registradas", centerValue: String(model.totals.clasesRegistradas), legend: false,
      fmtValue: function(v){ return fmtNum(v, 0); } } };
  if (kind === "cancelaciones") return { type: "bar",
    items: withColors(topItems(model.porAlumno, "cancelaciones", 8)), opts: { unit: "" } };
  return null;
}
function drawChartSpec(charts, ctx, w, h, spec, extraOpts){
  var opts = {}, k;
  for (k in spec.opts) opts[k] = spec.opts[k];
  if (extraOpts) for (k in extraOpts) opts[k] = extraOpts[k];
  if (spec.type === "line") charts.drawLineChart(ctx, w, h, spec.series, opts);
  else if (spec.type === "donut") charts.drawDonutChart(ctx, w, h, spec.items, opts);
  else charts.drawBarChart(ctx, w, h, spec.items, opts);
}
function drawReportCharts(){
  var charts = chartsApi();
  if (!charts || !reportRootEl || !reportModel || !reportState.open) return;
  if (!reportRootEl.querySelectorAll) return;
  var model = reportModel;
  var canvases = reportRootEl.querySelectorAll("[data-ci-chart]");
  Array.prototype.forEach.call(canvases, function(canvas){
    var kind = canvas.getAttribute("data-ci-chart");
    try {
      var spec = reportChartSpec(kind, model);
      if (!spec) return;
      var height = spec.type === "donut" ? 260
        : (kind === "alumnoClases" || kind === "alumnoImporte") ? 240 : 230;
      var fit = fitReportCanvas(canvas, height);
      drawChartSpec(charts, fit.ctx, fit.w, fit.h, spec);
    } catch (e) {
      /* Un gráfico que falla no debe tumbar el informe: las tablas
         con las mismas cifras siguen visibles. */
      if (typeof console !== "undefined" && console.warn) console.warn("Informe de clases, gráfico " + kind + ":", e);
    }
  });
}
function scheduleDrawReportCharts(){
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(drawReportCharts);
  else drawReportCharts();
}


/* =====================================================================
   PDF del informe completo de clases (punto 3).
   Mismo mecanismo que el PDF de Informes (reports.js) y el recibo
   (class-receipt.js): las páginas A4 se dibujan en canvas en el
   dispositivo (datos y gráficos RASTERIZADOS como imagen, tema claro
   sobre fondo blanco) y se convierten a PDF con el generador propio
   document-pdf.js (window.MiDiaPDF.build). Nada se envía a ningún
   servidor (LOPD): el archivo solo sale del dispositivo si Josemi lo
   guarda o lo comparte desde la hoja de compartir / la descarga.
   El contenido se construye primero como un plan de páginas puro y
   testeable (reportPdfPlan) y después se dibuja tal cual, para que lo
   probado en tests sea lo que acaba en el PDF.
   ===================================================================== */

var PDF_PAGE_W = 1240, PDF_PAGE_H = 1754, PDF_MARGIN = 70;
var PDF_CONTENT_W = PDF_PAGE_W - PDF_MARGIN * 2; /* 1100 */
var PDF_TOP = 272;              /* bajo la cabecera de cada página */
var PDF_BOTTOM = PDF_PAGE_H - 110;
var PDF_USABLE_H = PDF_BOTTOM - PDF_TOP;
var PDF_MAX_PAGES = 30;         /* límite de document-pdf.js */

function wrapPdfText(text, maxChars){
  var words = String(text == null ? "" : text).split(/\s+/).filter(Boolean);
  var lines = [], line = "";
  words.forEach(function(word){
    while (word.length > maxChars){
      if (line){ lines.push(line); line = ""; }
      lines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!line) line = word;
    else if ((line + " " + word).length <= maxChars) line += " " + word;
    else { lines.push(line); line = word; }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
function pdfHeadingBlock(text){
  return { type: "heading", text: text, height: 58 };
}
function pdfStatsBlock(items){
  var rows = [];
  for (var i = 0; i < items.length; i += 2){
    var pair = items.slice(i, i + 2).map(function(s){
      var kLines = wrapPdfText(s.k, 38);
      var subLines = wrapPdfText(s.sub, 40);
      return { v: s.v, k: s.k, sub: s.sub, kLines: kLines, subLines: subLines,
        height: 16 + 42 + kLines.length * 32 + subLines.length * 30 + 12 };
    });
    rows.push({ items: pair,
      height: Math.max.apply(null, pair.map(function(x){ return x.height; })) + 14 });
  }
  return { type: "stats", rows: rows,
    height: rows.reduce(function(sum, r){ return sum + r.height; }, 0) };
}
function pdfNoteBlock(text, warn){
  var lines = wrapPdfText(text, 74);
  return { type: "note", text: text, warn: !!warn, lines: lines, height: lines.length * 36 + 16 };
}
function pdfTableBlock(headers, widths, rows){
  return { type: "table", headers: headers, widths: widths, rows: rows,
    headerHeight: 46, rowHeight: 44, continued: false,
    height: 46 + rows.length * 44 + 14 };
}
function pdfChartBlock(kind, title, chartHeight, caption){
  var captionLines = caption ? wrapPdfText(caption, 78) : [];
  return { type: "chart", kind: kind, title: title, chartHeight: chartHeight,
    caption: caption || "", captionLines: captionLines,
    height: 48 + chartHeight + (captionLines.length ? captionLines.length * 32 + 10 : 14) };
}
function pdfLinesBlock(title, texts){
  var lines = [];
  (texts || []).forEach(function(t){
    wrapPdfText(t, 76).forEach(function(l){ lines.push(l); });
  });
  return { type: "lines", title: title || "", texts: texts || [], lines: lines,
    height: (title ? 44 : 0) + lines.length * 34 + 14 };
}

/* Reparte los bloques en páginas A4 sin partir gráficos ni títulos;
   las tablas y las tarjetas se parten por filas repitiendo la
   cabecera de la tabla en la página siguiente. */
function paginatePdfBlocks(blocks){
  var pages = [[]], remaining = PDF_USABLE_H;
  function newPage(){ pages.push([]); remaining = PDF_USABLE_H; }
  function place(block){ pages[pages.length - 1].push(block); remaining -= block.height; }
  function pageHasContent(){ return pages[pages.length - 1].length > 0; }

  blocks.forEach(function(block){
    if (block.type === "heading" && pageHasContent() && block.height + 170 > remaining){
      newPage(); place(block); return;
    }
    if (block.height <= remaining){ place(block); return; }

    if (block.type === "table"){
      var rowsLeft = block.rows.slice(), first = true;
      while (rowsLeft.length){
        var contH = first ? 0 : 34;
        var fit = Math.floor((remaining - contH - block.headerHeight - 14) / block.rowHeight);
        if (fit < 1){
          if (!pageHasContent()) fit = 1; /* no debería pasar: una fila cabe en una página */
          else { newPage(); continue; }
        }
        var chunkRows = rowsLeft.splice(0, fit);
        place({ type: "table", headers: block.headers, widths: block.widths, rows: chunkRows,
          headerHeight: block.headerHeight, rowHeight: block.rowHeight, continued: !first,
          height: contH + block.headerHeight + chunkRows.length * block.rowHeight + 14 });
        first = false;
        if (rowsLeft.length) newPage();
      }
      return;
    }
    if (block.type === "stats"){
      var statsRows = block.rows.slice();
      while (statsRows.length){
        if (statsRows[0].height > remaining && pageHasContent()){ newPage(); continue; }
        var taken = [];
        while (statsRows.length && statsRows[0].height <= remaining){
          taken.push(statsRows.shift());
          remaining -= taken[taken.length - 1].height;
        }
        if (!taken.length){ newPage(); continue; }
        pages[pages.length - 1].push({ type: "stats", rows: taken,
          height: taken.reduce(function(sum, r){ return sum + r.height; }, 0) });
        if (statsRows.length) newPage();
      }
      return;
    }
    if ((block.type === "note" || block.type === "lines") && block.height > PDF_USABLE_H){
      /* Bloque más alto que una página entera: se parte por líneas. */
      var linesLeft = block.lines.slice(), title = block.type === "lines" ? block.title : "";
      while (linesLeft.length){
        var titleH = title ? 44 : 0;
        var lineH = block.type === "note" ? 36 : 34;
        var fitLines = Math.floor((remaining - titleH - 14) / lineH);
        if (fitLines < 1){
          if (!pageHasContent()) fitLines = 1;
          else { newPage(); continue; }
        }
        var chunkLines = linesLeft.splice(0, fitLines);
        place({ type: block.type, title: title, text: block.text || "", warn: !!block.warn,
          texts: block.texts || [], lines: chunkLines,
          height: titleH + chunkLines.length * lineH + 14 });
        title = "";
        if (linesLeft.length) newPage();
      }
      return;
    }
    if (pageHasContent()) newPage();
    place(block);
  });
  return pages;
}

function pdfAlumnoLines(a){
  var lines = [];
  lines.push(fmtNum(a.clases, 0) + " " + (a.clases === 1 ? "clase impartida" : "clases impartidas") +
    " (" + fmtHoras(a.horas) + ") · Importe " + fmtMoney(a.importe) +
    " · Cobrado " + fmtMoney(a.cobrado) + " · Pendiente " + fmtMoney(a.pendiente) +
    (a.pendienteClases ? " (" + a.pendienteClases + " " + (a.pendienteClases === 1 ? "clase" : "clases") + " por cobrar)" : ""));
  lines.push("Media: " + fmtNum(a.clasesSemana, 2) + " clases/semana · " + fmtNum(a.clasesMes, 2) + " clases/mes" +
    (a.duracionMediaMin ? " · Duración media " + a.duracionMediaMin + " min" : "") +
    (a.importeMedio != null ? " · " + fmtMoney(a.importeMedio) + " por clase" : "") +
    (a.precioHora != null ? " (" + fmtMoney(a.precioHora) + "/h)" : ""));
  if (a.materiaPrincipal) lines.push("Asignatura principal: " + a.materiaPrincipal +
    (a.horario ? " · Horario habitual: " + a.horario : ""));
  else if (a.horario) lines.push("Horario habitual: " + a.horario);
  lines.push("Asistencia " + fmtPct(a.asistenciaPct) + " · Cancelaciones " + a.cancelaciones +
    " (" + a.canceladasRegistradas + " registrada" + (a.canceladasRegistradas === 1 ? "" : "s") +
    " con estado Cancelada y " + a.previas + " de clase anterior señalada" + (a.previas === 1 ? "" : "s") + ")");
  if (a.listaTotal) lines.push("Lista pasada: " + fmtPct(a.listaPct) + " de presencia (" +
    a.listaPresentes + " presente" + (a.listaPresentes === 1 ? "" : "s") + " y " +
    a.listaAusentes + " ausencia" + (a.listaAusentes === 1 ? "" : "s") + " en " + a.listaTotal + " registros)");
  if (a.programadas) lines.push(a.programadas + " " + (a.programadas === 1 ? "clase programada" : "clases programadas") + " en el periodo, aún sin impartir");
  if (a.primeraClase) lines.push("Primera clase del periodo: " + fmtDate(a.primeraClase) + " · Última: " + fmtDate(a.ultimaClase));
  return lines;
}

/* reportPdfPlan(model, opts): plan puro del PDF (páginas y bloques con
   todo el texto y los gráficos que se dibujarán). opts:
   {generatedAt, chartsAvailable}. No modifica el modelo. */
function reportPdfPlan(model, opts){
  var o = opts || {};
  var generatedAt = o.generatedAt || "";
  var chartsAvailable = o.chartsAvailable !== false;
  var t = model.totals, canc = t.cancelaciones;
  var blocks = [], chartKinds = [];
  function chart(kind, title, height, caption){
    if (!chartsAvailable) return;
    chartKinds.push(kind);
    blocks.push(pdfChartBlock(kind, title, height, caption));
  }

  if (model.empty){
    blocks.push(pdfHeadingBlock("Sin clases en este periodo"));
    blocks.push(pdfNoteBlock(model.hasLessons
      ? "No hay ninguna clase registrada entre el " + fmtDate(model.period.start) + " y el " +
        fmtDate(model.period.end) + ". Prueba con un periodo más amplio, por ejemplo «Todo»."
      : "Todavía no hay clases registradas. Registra tu primera clase con «＋ Registrar clase» y el informe se calculará solo con tus datos."));
    if (t.sinFecha) blocks.push(pdfNoteBlock("Además hay " + t.sinFecha + " " +
      (t.sinFecha === 1 ? "clase" : "clases") +
      " sin fecha válida: no pueden entrar en ningún periodo hasta que les pongas fecha.", true));
    blocks.push(pdfHeadingBlock("Cómo se calcula"));
    blocks.push(pdfNoteBlock(REPORT_HOW_TEXT.replace(/^Cómo se calcula: /, "").replace(/^./, function(c){ return c.toUpperCase(); })));
  } else {
    var granLabel = model.evolucion.granularity === "semana" ? "semana" : (model.evolucion.granularity === "ano" ? "año" : "mes");

    blocks.push(pdfHeadingBlock("Resumen del periodo"));
    blocks.push(pdfStatsBlock(summaryStats(model)));
    reportWarnings(model, chartsAvailable).forEach(function(w){ blocks.push(pdfNoteBlock(w, true)); });

    blocks.push(pdfHeadingBlock("Medias por periodo"));
    blocks.push(pdfTableBlock(
      ["Media", "Clases", "Horas", "Importe", "Cobrado", "Cancel."],
      [300, 150, 150, 190, 190, 120],
      model.medias.map(function(m){
        return [m.label + (m.extrapolada ? " *" : ""), fmtNum(m.clases, 2), fmtNum(m.horas, 2),
          fmtMoney(m.importe), fmtMoney(m.cobrado), fmtNum(m.cancelaciones, 2)];
      })));
    blocks.push(pdfNoteBlock("Medias calculadas sobre los " + model.period.days + " días del periodo elegido" +
      (model.medias.some(function(m){ return m.extrapolada; })
        ? "; las marcadas con * son una extrapolación porque el periodo elegido es más corto que esa unidad (por ejemplo, la media por año de un solo mes)."
        : ".")));
    if (t.clases > 0) chart("medias", "Clases medias según el tamaño del periodo", 420, "");

    chart("evolucion", "Evolución de clases por " + granLabel, 420,
      "Línea continua: clases impartidas. Línea discontinua: cancelaciones sin duplicar.");
    if (t.importe > 0) chart("evolucionImporte", "Importe de las clases por " + granLabel, 420, "");
    blocks.push(pdfHeadingBlock("Evolución en cifras (por " + granLabel + ")"));
    blocks.push(pdfTableBlock(
      ["Periodo", "Clases", "Cancelaciones", "Importe", "Horas"],
      [280, 180, 240, 220, 180],
      model.evolucion.labels.map(function(label, i){
        return [label, fmtNum(model.evolucion.clases[i], 0), fmtNum(model.evolucion.cancelaciones[i], 0),
          fmtMoney(model.evolucion.importe[i]), fmtNum(model.evolucion.horas[i], 2)];
      })));

    blocks.push(pdfHeadingBlock("Comparativa por alumno"));
    if (topItems(model.porAlumno, "clases", 8).length)
      chart("alumnoClases", "Clases impartidas por alumno", 420, "");
    if (topItems(model.porAlumno, "importe", 8).length)
      chart("alumnoImporte", "Importe de las clases por alumno", 420, "");
    if (model.porAlumno.length){
      blocks.push(pdfTableBlock(
        ["Alumno", "Clases", "Horas", "Importe", "Cobrado", "Pendiente", "Asist. %", "Cancel.", "Cl./sem.", "Cl./mes"],
        [220, 70, 70, 120, 120, 120, 100, 75, 100, 105],
        model.porAlumno.map(function(a){
          return [a.name, fmtNum(a.clases, 0), fmtNum(a.horas, 2).replace(/,00$/, ""),
            fmtMoney(a.importe), fmtMoney(a.cobrado), fmtMoney(a.pendiente),
            fmtPct(a.asistenciaPct), fmtNum(a.cancelaciones, 0),
            fmtNum(a.clasesSemana, 2).replace(/,00$/, ""), fmtNum(a.clasesMes, 2).replace(/,00$/, "")];
        })));
      blocks.push(pdfHeadingBlock("Características de cada alumno"));
      model.porAlumno.forEach(function(a){ blocks.push(pdfLinesBlock(a.name, pdfAlumnoLines(a))); });
    } else {
      blocks.push(pdfNoteBlock("Sin alumnos en este periodo."));
    }

    blocks.push(pdfHeadingBlock("Comparativa por asignatura"));
    if (topItems(model.porMateria, "clases", 10).length)
      chart("materiaDonut", "Clases por asignatura", 460, "");
    if (model.porMateria.length){
      blocks.push(pdfTableBlock(
        ["Asignatura", "Clases", "Horas", "Importe", "Alumnos", "Asist. %", "Cancel.", "Cl./sem.", "Cl./mes"],
        [260, 80, 80, 140, 100, 110, 85, 110, 135],
        model.porMateria.map(function(m){
          return [m.name, fmtNum(m.clases, 0), fmtNum(m.horas, 2).replace(/,00$/, ""),
            fmtMoney(m.importe), fmtNum(m.alumnos, 0), fmtPct(m.asistenciaPct),
            fmtNum(m.cancelaciones, 0), fmtNum(m.clasesSemana, 2).replace(/,00$/, ""),
            fmtNum(m.clasesMes, 2).replace(/,00$/, "")];
        })));
    } else {
      blocks.push(pdfNoteBlock("Sin asignaturas en este periodo."));
    }

    if (model.porEstado.some(function(e){ return e.value > 0; }))
      chart("estadoDonut", "Clases registradas por estado", 460,
        "Solo las «Asistió» y «Pendiente de pago» cuentan como impartidas en el resto del informe.");
    blocks.push(pdfHeadingBlock("Clases registradas por estado"));
    blocks.push(pdfTableBlock(["Estado", "Clases"], [700, 400],
      model.porEstado.map(function(e){ return [e.label, fmtNum(e.value, 0)]; })));

    blocks.push(pdfHeadingBlock("Cancelaciones"));
    blocks.push(pdfStatsBlock(cancStatsItems(model)));
    blocks.push(pdfNoteBlock(REPORT_CANC_TEXT));
    if (topItems(model.porAlumno, "cancelaciones", 8).length)
      chart("cancelaciones", "Cancelaciones por alumno", 420, "");
    else
      blocks.push(pdfNoteBlock("Sin cancelaciones en este periodo."));

    blocks.push(pdfHeadingBlock("Cómo se calcula"));
    blocks.push(pdfNoteBlock(REPORT_HOW_TEXT.replace(/^Cómo se calcula: /, "").replace(/^./, function(c){ return c.toUpperCase(); })));
  }

  var pages = paginatePdfBlocks(blocks);
  var base = "informe-clases-" + model.period.id + "-" + model.period.start + "--" + model.period.end;
  return {
    title: "Mi Todo — Informe de clases",
    periodLabel: model.period.label,
    periodStart: model.period.start,
    periodEnd: model.period.end,
    periodDays: model.period.days,
    generatedAt: generatedAt,
    empty: !!model.empty,
    chartsAvailable: chartsAvailable,
    charts: chartKinds,
    fileName: base + ".pdf",
    baseName: base,
    usableHeight: PDF_USABLE_H,
    pages: pages,
    pageCount: pages.length
  };
}

/* ---------- Dibujo de las páginas del plan en canvas A4 ---------- */
function fitPdfText(ctx, text, maxWidth){
  var out = String(text == null ? "" : text);
  if (out.length > 220) out = out.slice(0, 220);
  if (!ctx.measureText) return out;
  while (out.length > 1 && ctx.measureText(out).width > maxWidth) out = out.slice(0, -2);
  if (out !== String(text == null ? "" : text)) out += "…";
  return out;
}
function drawPdfBlock(ctx, block, y, model, failedCharts){
  var x = PDF_MARGIN;
  ctx.textBaseline = "alphabetic";
  if (block.type === "heading"){
    ctx.font = "bold 34px sans-serif"; ctx.fillStyle = "#1f2937"; ctx.textAlign = "left";
    ctx.fillText(fitPdfText(ctx, block.text, PDF_CONTENT_W), x, y + 38);
    return;
  }
  if (block.type === "stats"){
    var rowY = y;
    block.rows.forEach(function(row){
      row.items.forEach(function(item, i){
        var boxX = x + i * 560, boxH = row.height - 14;
        ctx.fillStyle = "#eef1e8"; ctx.fillRect(boxX, rowY, 540, boxH);
        ctx.textAlign = "left";
        ctx.font = "bold 36px sans-serif"; ctx.fillStyle = "#1f2937";
        ctx.fillText(fitPdfText(ctx, item.v, 500), boxX + 20, rowY + 50);
        ctx.font = "25px sans-serif"; ctx.fillStyle = "#4b5563";
        item.kLines.forEach(function(line, j){
          ctx.fillText(fitPdfText(ctx, line, 500), boxX + 20, rowY + 86 + j * 32);
        });
        ctx.font = "23px sans-serif"; ctx.fillStyle = "#6b7280";
        item.subLines.forEach(function(line, j){
          ctx.fillText(fitPdfText(ctx, line, 500), boxX + 20,
            rowY + 86 + item.kLines.length * 32 + j * 30);
        });
      });
      rowY += row.height;
    });
    return;
  }
  if (block.type === "note"){
    if (block.warn){ ctx.fillStyle = "#d9a441"; ctx.fillRect(x, y + 4, 6, block.height - 20); }
    ctx.font = "25px sans-serif"; ctx.fillStyle = block.warn ? "#374151" : "#6b7280";
    ctx.textAlign = "left";
    block.lines.forEach(function(line, i){
      ctx.fillText(fitPdfText(ctx, line, PDF_CONTENT_W - 24), x + (block.warn ? 22 : 0), y + 30 + i * 36);
    });
    return;
  }
  if (block.type === "lines"){
    var lineY = y;
    if (block.title){
      ctx.font = "bold 28px sans-serif"; ctx.fillStyle = "#1f2937"; ctx.textAlign = "left";
      ctx.fillText(fitPdfText(ctx, block.title, PDF_CONTENT_W), x, lineY + 32);
      lineY += 44;
    }
    ctx.font = "25px sans-serif"; ctx.fillStyle = "#374151"; ctx.textAlign = "left";
    block.lines.forEach(function(line, i){
      ctx.fillText(fitPdfText(ctx, line, PDF_CONTENT_W), x, lineY + 28 + i * 34);
    });
    return;
  }
  if (block.type === "table"){
    var tableY = y;
    if (block.continued){
      ctx.font = "24px sans-serif"; ctx.fillStyle = "#6b7280"; ctx.textAlign = "left";
      ctx.fillText("(continuación)", x, tableY + 26);
      tableY += 34;
    }
    var colX = [x];
    block.widths.forEach(function(w){ colX.push(colX[colX.length - 1] + w); });
    ctx.font = "bold 23px sans-serif"; ctx.fillStyle = "#1f2937";
    block.headers.forEach(function(header, i){
      ctx.textAlign = i === 0 ? "left" : "right";
      ctx.fillText(fitPdfText(ctx, header, block.widths[i] - 16),
        i === 0 ? colX[i] + 8 : colX[i] + block.widths[i] - 8, tableY + 32);
    });
    ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, tableY + 44); ctx.lineTo(x + PDF_CONTENT_W, tableY + 44); ctx.stroke();
    block.rows.forEach(function(row, r){
      var rowTop = tableY + block.headerHeight + r * block.rowHeight;
      if (r % 2 === 1){ ctx.fillStyle = "#f3f5ef"; ctx.fillRect(x, rowTop, PDF_CONTENT_W, block.rowHeight); }
      ctx.font = "23px sans-serif"; ctx.fillStyle = "#1f2937";
      row.forEach(function(cell, i){
        ctx.textAlign = i === 0 ? "left" : "right";
        ctx.fillText(fitPdfText(ctx, cell, block.widths[i] - 16),
          i === 0 ? colX[i] + 8 : colX[i] + block.widths[i] - 8, rowTop + 30);
      });
    });
    ctx.textAlign = "left";
    return;
  }
  if (block.type === "chart"){
    ctx.font = "bold 30px sans-serif"; ctx.fillStyle = "#1f2937"; ctx.textAlign = "left";
    ctx.fillText(fitPdfText(ctx, block.title, PDF_CONTENT_W), x, y + 34);
    var chartY = y + 48;
    try {
      var charts = chartsApi();
      if (!charts) throw new Error("gráficos no disponibles");
      var spec = reportChartSpec(block.kind, model);
      if (!spec) throw new Error("gráfico desconocido");
      var chartCanvas = document.createElement("canvas");
      chartCanvas.width = PDF_CONTENT_W; chartCanvas.height = block.chartHeight;
      var chartCtx = chartCanvas.getContext("2d");
      if (!chartCtx) throw new Error("sin contexto de dibujo");
      chartCtx.fillStyle = "#fff"; chartCtx.fillRect(0, 0, PDF_CONTENT_W, block.chartHeight);
      /* Fondo blanco: tema claro forzado y leyenda dentro del canvas
         en los anillos (en el PDF no hay HTML), como en Informes. */
      drawChartSpec(charts, chartCtx, PDF_CONTENT_W, block.chartHeight, spec, {
        scale: PDF_CONTENT_W / 620, theme: "light", legend: spec.type === "donut"
      });
      ctx.drawImage(chartCanvas, x, chartY, PDF_CONTENT_W, block.chartHeight);
    } catch (e) {
      /* Nunca un hueco silencioso: el PDF lo dice y el aviso final
         también; las cifras están en las tablas del propio PDF. */
      failedCharts.push(block.title);
      ctx.strokeStyle = "#d8dee6"; ctx.lineWidth = 2;
      ctx.strokeRect(x, chartY, PDF_CONTENT_W, block.chartHeight);
      ctx.font = "26px sans-serif"; ctx.fillStyle = "#6b7280"; ctx.textAlign = "center";
      ctx.fillText(fitPdfText(ctx, "Gráfico no disponible: " + block.title, PDF_CONTENT_W - 40),
        PDF_PAGE_W / 2, chartY + block.chartHeight / 2 - 10);
      ctx.fillText("Los datos están en las tablas de este informe.",
        PDF_PAGE_W / 2, chartY + block.chartHeight / 2 + 34);
      ctx.textAlign = "left";
    }
    ctx.font = "24px sans-serif"; ctx.fillStyle = "#6b7280"; ctx.textAlign = "left";
    block.captionLines.forEach(function(line, i){
      ctx.fillText(fitPdfText(ctx, line, PDF_CONTENT_W), x,
        chartY + block.chartHeight + 34 + i * 32);
    });
  }
}
function drawPdfPage(plan, model, pageIndex, failedCharts){
  var page = document.createElement("canvas");
  page.width = PDF_PAGE_W; page.height = PDF_PAGE_H;
  var ctx = page.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar una página del PDF en este dispositivo.");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PDF_PAGE_W, PDF_PAGE_H);
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.font = "bold 44px sans-serif"; ctx.fillStyle = "#1f2937";
  ctx.fillText(fitPdfText(ctx, plan.title, PDF_CONTENT_W), PDF_MARGIN, 110);
  ctx.font = "27px sans-serif"; ctx.fillStyle = "#6b7280";
  ctx.fillText(fitPdfText(ctx, "Periodo: " + plan.periodLabel + " · del " + fmtDate(plan.periodStart) +
    " al " + fmtDate(plan.periodEnd) + " (" + plan.periodDays + " días)", PDF_CONTENT_W), PDF_MARGIN, 158);
  ctx.fillText(fitPdfText(ctx, "Generado: " + plan.generatedAt, PDF_CONTENT_W), PDF_MARGIN, 200);
  ctx.strokeStyle = "#5f7f5c"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(PDF_MARGIN, 228); ctx.lineTo(PDF_PAGE_W - PDF_MARGIN, 228); ctx.stroke();

  var y = PDF_TOP;
  plan.pages[pageIndex].forEach(function(block){
    drawPdfBlock(ctx, block, y, model, failedCharts);
    y += block.height;
  });

  ctx.font = "22px sans-serif"; ctx.fillStyle = "#9aa3ad"; ctx.textAlign = "left";
  ctx.fillText("Generado en el dispositivo con Mi Todo · Sin envío a servidores", PDF_MARGIN, PDF_PAGE_H - 58);
  ctx.textAlign = "right";
  ctx.fillText("Página " + (pageIndex + 1) + " de " + plan.pageCount, PDF_PAGE_W - PDF_MARGIN, PDF_PAGE_H - 58);
  ctx.textAlign = "left";
  return page;
}
function canvasToJpegFile(canvas, name){
  return new Promise(function(resolve, reject){
    canvas.toBlob(function(blob){
      if (!blob){ reject(new Error("No se pudo preparar una página del PDF.")); return; }
      resolve(new File([blob], name, { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  });
}

/* buildReportPdf(opts): genera el PDF completo en el dispositivo.
   opts opcional: {lessons, students, attendance, period, today,
   generatedAt, money, dateText}. Sin opts usa los datos y el periodo
   que se están viendo. Devuelve Promise<{blob, name, pages, charts,
   chartsAvailable, failedCharts, plan}>. Lanza errores en español. */
async function buildReportPdf(opts){
  var o = opts || {};
  if (o.money) reportDeps.money = o.money;
  if (o.dateText) reportDeps.dateText = o.dateText;
  var model = o.model || classReport(
    Array.isArray(o.lessons) ? o.lessons : reportData.lessons, {
      period: o.period || reportState.period,
      today: o.today,
      students: Array.isArray(o.students) ? o.students : reportData.students,
      attendance: Array.isArray(o.attendance) ? o.attendance : reportData.attendance
    });
  var generatedAt = o.generatedAt || new Date().toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
  var chartsAvailable = !!chartsApi();
  var plan = reportPdfPlan(model, { generatedAt: generatedAt, chartsAvailable: chartsAvailable });
  if (plan.pageCount > PDF_MAX_PAGES)
    throw new Error("El informe es demasiado largo para un PDF (más de " + PDF_MAX_PAGES +
      " páginas). Elige un periodo más corto e inténtalo de nuevo.");
  if (typeof window === "undefined" || !window.MiDiaPDF || typeof window.MiDiaPDF.build !== "function")
    throw new Error("La creación de PDF no está disponible en este dispositivo. Cierra y vuelve a abrir la app e inténtalo de nuevo.");
  if (typeof document === "undefined" || typeof document.createElement !== "function")
    throw new Error("El informe no se puede dibujar en este dispositivo.");

  var files = [], failedCharts = [];
  for (var i = 0; i < plan.pageCount; i++){
    var pageCanvas = drawPdfPage(plan, model, i, failedCharts);
    files.push(await canvasToJpegFile(pageCanvas, plan.baseName + "-pag" + (i + 1) + ".jpg"));
    pageCanvas.width = 0; pageCanvas.height = 0; /* libera el bitmap A4 ya convertido */
  }
  var pdf;
  try {
    pdf = await window.MiDiaPDF.build(files);
  } catch (error) {
    throw new Error(error && error.message ? error.message : "No se pudo crear el PDF del informe.");
  }
  if (!pdf) throw new Error("No se pudo crear el PDF del informe.");
  return { blob: pdf, name: plan.fileName, pages: plan.pageCount,
    charts: plan.charts.length, chartsAvailable: chartsAvailable,
    failedCharts: failedCharts, plan: plan };
}

/* ---------- Botón «Descargar/compartir PDF»: estado y entrega ---------- */
function setPdfStatus(text, isError){
  reportState.pdfStatus = text;
  reportState.pdfError = !!isError;
  try {
    if (reportRootEl && reportRootEl.querySelector){
      var statusEl = reportRootEl.querySelector("[data-ci-pdf-status]");
      if (statusEl){
        statusEl.textContent = text;
        if (statusEl.classList && statusEl.classList.toggle)
          statusEl.classList.toggle("error", !!isError);
      }
      var btn = reportRootEl.querySelector("[data-ci-pdf]");
      if (btn){
        btn.disabled = reportState.pdfBusy;
        if (btn.setAttribute) btn.setAttribute("aria-busy", reportState.pdfBusy ? "true" : "false");
      }
    }
  } catch (e) { /* el estado queda guardado y se pinta al remontar; el toast avisa ya */ }
}
function downloadReportPdf(blob, name){
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL)
    throw new Error("Este navegador no permite descargar el PDF generado.");
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  var timer = setTimeout(function(){ URL.revokeObjectURL(url); }, 30000);
  if (timer && timer.unref) timer.unref();
}
async function deliverReportPdf(result){
  var file = null;
  try { file = new File([result.blob], result.name, { type: "application/pdf" }); }
  catch (e) { file = null; }
  if (file && typeof navigator !== "undefined" && navigator.canShare && navigator.share){
    var can = false;
    try { can = navigator.canShare({ files: [file] }); } catch (e) { can = false; }
    if (can){
      try {
        await navigator.share({ files: [file], title: "Informe de clases" });
        return { message: "PDF listo: «" + result.name + "» (compartido o guardado según tu elección)." };
      } catch (error) {
        if (error && error.name === "AbortError")
          return { cancelled: true, message: "Compartir cancelado; no se ha guardado nada. Pulsa «Descargar/compartir PDF» para intentarlo de nuevo." };
        downloadReportPdf(result.blob, result.name);
        return { message: "No se ha podido abrir la hoja de compartir (" +
          ((error && error.message) || "error desconocido") +
          "); se ha iniciado la descarga de «" + result.name + "»." };
      }
    }
  }
  downloadReportPdf(result.blob, result.name);
  return { message: "PDF descargado: «" + result.name + "». Si no lo ves, búscalo en Descargas o en Archivos." };
}
async function exportReportPdf(){
  if (reportState.pdfBusy){
    setPdfStatus("Ya se está generando el PDF del informe; espera a que termine.", false);
    toast("Ya se está generando el PDF del informe; espera a que termine.");
    return;
  }
  try {
    if (reportDeps.confirmPlainExport && !(await reportDeps.confirmPlainExport("el PDF del informe de clases"))){
      setPdfStatus("Exportación cancelada. No se ha generado ningún PDF.", false);
      toast("Exportación cancelada. No se ha generado ningún PDF.");
      return;
    }
  } catch (error) {
    var confirmMsg = "No se ha podido pedir la confirmación para generar el PDF: " +
      ((error && error.message) || "error desconocido") + ". No se ha generado ningún PDF.";
    setPdfStatus(confirmMsg, true);
    toast(confirmMsg);
    return;
  }
  reportState.pdfBusy = true;
  setPdfStatus("Generando el PDF del informe en este dispositivo…", false);
  toast("Generando el PDF del informe…");
  try {
    var result = await buildReportPdf();
    var delivered = await deliverReportPdf(result);
    var message = delivered.message;
    if (!delivered.cancelled && !result.chartsAvailable)
      message += " Ojo: va sin gráficos porque no se pudieron cargar en este dispositivo; las cifras y tablas están completas.";
    if (!delivered.cancelled && result.failedCharts.length)
      message += " Ojo: no se pudo dibujar el gráfico «" + result.failedCharts.join("», «") +
        "»; en su lugar el PDF lo indica y los datos están en las tablas.";
    reportState.pdfBusy = false;
    setPdfStatus(message, false);
    toast(message);
  } catch (error) {
    reportState.pdfBusy = false;
    var msg = "No se ha podido generar el PDF: " + ((error && error.message) || "error desconocido");
    if (typeof console !== "undefined" && console.error) console.error("Informe de clases (PDF):", error);
    setPdfStatus(msg, true);
    toast(msg);
  }
}

function onReportClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-ci-open],[data-ci-close],[data-ci-period],[data-ci-sort],[data-ci-pdf]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-ci-open")){ openReport(); return; }
  if (t.hasAttribute("data-ci-close")){ closeReport(); return; }
  if (t.hasAttribute("data-ci-pdf")){
    exportReportPdf().catch(function(e){
      var msg = "No se ha podido generar el PDF: " + ((e && e.message) || "error desconocido");
      setPdfStatus(msg, true); toast(msg);
    });
    return;
  }
  if (t.hasAttribute("data-ci-period")){
    reportState.period = t.getAttribute("data-ci-period") || "mes";
    /* El aviso del PDF anterior era de otro periodo: se limpia para
       no confundir (si se está generando, se conserva su estado). */
    if (!reportState.pdfBusy){ reportState.pdfStatus = ""; reportState.pdfError = false; }
    renderReport();
    return;
  }
  if (t.hasAttribute("data-ci-sort")){
    var table = t.getAttribute("data-ci-sort");
    var key = t.getAttribute("data-ci-sort-key");
    var sort = table === "materia" ? reportState.sortMateria : reportState.sortAlumno;
    if (sort.key === key) sort.dir = -sort.dir;
    else { sort.key = key; sort.dir = key === "name" ? 1 : -1; }
    renderReport();
  }
}

/* mountReport(root, opts): monta la entrada «Informe de clases» en la
   página de Clases. opts: {lessons, students, attendance, esc, money,
   dateText, toast, open, onClose}. El estado (abierto/cerrado,
   periodo y orden) se conserva entre remontajes de la página. */
function mountReport(root, opts){
  reportDeps = opts || {};
  if (reportDeps.esc) deps.esc = reportDeps.esc;
  if (reportDeps.dateText) deps.dateText = reportDeps.dateText;
  if (reportDeps.toast) deps.toast = reportDeps.toast;
  reportRootEl = root;
  reportData = {
    lessons: Array.isArray(reportDeps.lessons) ? reportDeps.lessons.slice() : [],
    students: Array.isArray(reportDeps.students) ? reportDeps.students.slice() : [],
    attendance: Array.isArray(reportDeps.attendance) ? reportDeps.attendance.slice() : []
  };
  if (reportDeps.open) reportState.open = true;
  if (root && !root._ciBound && root.addEventListener){
    root.addEventListener("click", onReportClick);
    root._ciBound = true;
  }
  if (typeof window !== "undefined" && window.addEventListener && !window._ciResizeBound){
    window._ciResizeBound = true;
    var resizeTimer = null;
    window.addEventListener("resize", function(){
      if (!reportState.open) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(drawReportCharts, 150);
    });
    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined" && document.body){
      new MutationObserver(function(){
        if (reportState.open) drawReportCharts();
      }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
  }
  try { renderReport(); }
  catch (e) {
    try {
      root.innerHTML = "<section class=\"card\"><h3>Informe de clases</h3><p>No se ha podido mostrar el informe (" +
        esc((e && e.message) || "error desconocido") + "). Tus clases no se han tocado.</p></section>";
    } catch (e2) { /* sin DOM utilizable no hay nada que mostrar */ }
    toast("No se ha podido mostrar el Informe de clases: " + ((e && e.message) || "error desconocido"));
  }
}
function openReport(){
  if (!reportRootEl) return false;
  reportState.open = true;
  renderReport();
  try {
    if (reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
  return true;
}
function closeReport(){
  if (!reportRootEl) return false;
  reportState.open = false;
  renderReport();
  try {
    if (reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
  if (typeof reportDeps.onClose === "function") reportDeps.onClose();
  return true;
}

window.MiDiaAttendance = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  lessonStudents: lessonStudents,
  upsertAttendance: upsertAttendance,
  removeAttendance: removeAttendance,
  sortAttendance: sortAttendance,
  attendanceSummary: attendanceSummary,
  /* Informe completo de clases (punto 10) */
  REPORT_PERIODS: REPORT_PERIODS,
  reportRange: reportRange,
  cancellationEvents: cancellationEvents,
  classReport: classReport,
  mountReport: mountReport,
  openReport: openReport,
  closeReport: closeReport,
  /* PDF del informe completo de clases (punto 3) */
  reportPdfPlan: reportPdfPlan,
  buildReportPdf: buildReportPdf,
  exportReportPdf: exportReportPdf
});

})();
