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
var state = { items: [], lessons: [], students: [],
  /* Alumno cuya lista de clases se está viendo desde el resumen por
     alumno (null = vista normal) y fila en edición de asistencia. */
  studentView: null, studentViewScrollY: null, editingKey: "", addingKey: "" };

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
    /* Sin marcar: se ofrecen Presente/Ausente. Una vez marcada, esas
       opciones se retiran (petición de Josemi): queda el estado como
       etiqueta (statusPill, no botones) y Editar/Eliminar; Editar
       despliega Presente/Ausente solo mientras se cambia el estado. */
    var editKey = String(lesson.id) + "||" + String(student.id || "") + "||" +
      String(student.name || "").toLowerCase();
    var editing = !!record && state.editingKey === editKey;
    var markBtns =
      "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-mark=\"" + esc(lesson.id) + "\" data-at-student=\"" + esc(student.id) + "\" data-at-name=\"" + esc(student.name) + "\" data-at-status=\"Presente\">Presente</button> " +
      "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-mark=\"" + esc(lesson.id) + "\" data-at-student=\"" + esc(student.id) + "\" data-at-name=\"" + esc(student.name) + "\" data-at-status=\"Ausente\">Ausente</button>";
    var controls;
    if (!record) controls = markBtns;
    else if (editing) controls = markBtns +
      " <button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-cancel-edit>Cancelar</button>";
    else controls =
      "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-edit-attendance=\"" + esc(lesson.id) + "\" data-at-student=\"" + esc(student.id) + "\" data-at-name=\"" + esc(student.name) + "\" aria-label=\"Editar la asistencia de " + esc(student.name) + " en esta clase\">Editar</button> " +
      "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-delete=\"" + esc(record.id) + "\" aria-label=\"Borrar este registro de asistencia\">Eliminar</button>";
    return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(student.name) + "</b>" +
      "<small>" + statusPill(record) + "</small></div>" +
      "<div class=\"item-controls\">" + controls + "</div></div>";
  }).join("");
  var extraStudents = state.students.filter(function(s){
    var name = String(s.title || "").trim();
    if (!name) return false;
    for (var k = 0; k < students.length; k++){
      if (String(students[k].id) === String(s.id)) return false;
    }
    return !recordedIds[String(s.id) + "||" + name.toLowerCase()];
  });
  /* Añadir otro alumno va plegado tras un botón: si no, sus opciones
     Presente/Ausente se quedarían visibles en la tarjeta aunque el
     alumno de la clase ya esté marcado (limpio, sin redundancia). */
  var addRow = "";
  if (extraStudents.length){
    addRow = state.addingKey === String(lesson.id)
      ? "<div class=\"item\"><div class=\"item-main\"><b>Añadir alumno a esta clase</b>" +
        "<small>Si la clase tuvo más de un alumno, añádelo aquí</small></div>" +
        "<div class=\"item-controls\"><select style=\"min-height:44px\" data-at-add-select=\"" + esc(lesson.id) + "\" aria-label=\"Alumno\">" +
        extraStudents.map(function(s){ return "<option value=\"" + esc(s.id) + "\">" + esc(String(s.title || "").trim()) + "</option>"; }).join("") +
        "</select> <button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-add=\"" + esc(lesson.id) + "\" data-at-status=\"Presente\">Presente</button> " +
        "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-add=\"" + esc(lesson.id) + "\" data-at-status=\"Ausente\">Ausente</button> " +
        "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-add-cancel>Cancelar</button></div></div>"
      : "<div class=\"item\"><div class=\"item-controls\">" +
        "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-add-open=\"" + esc(lesson.id) + "\">＋ Añadir alumno a esta clase</button>" +
        "</div></div>";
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
  /* Cada alumno es tocable (petición de Josemi): abre la lista de
     clases de ese alumno con su asistencia/estado. Esta vista no
     tiene periodo, así que la lista es de todas sus clases. */
  var cards = summary.map(function(s){
    return "<button type=\"button\" class=\"stat-card stat-card--link\" data-at-student-classes" +
      " data-at-student-id=\"" + esc(s.studentId || "") + "\" data-at-student-name=\"" + esc(s.studentName) + "\"" +
      " aria-label=\"Ver clases de " + esc(s.studentName) + ": " + fmtNumber(s.percent) + " % de presencia\">" +
      "<small>" + esc(s.studentName) + "</small><strong>" + fmtNumber(s.percent) + " %</strong><small>" +
      fmtNumber(s.present) + " " + (s.present === 1 ? "presente" : "presentes") + " · " +
      fmtNumber(s.absent) + " " + (s.absent === 1 ? "ausencia" : "ausencias") + " · " +
      fmtNumber(s.total) + " " + (s.total === 1 ? "clase" : "clases") + " · Ver clases ›</small></button>";
  }).join("");
  return "<section class=\"card\"><h3>Resumen por alumno</h3>" +
    "<p class=\"muted\">Toca un alumno para ver la lista de sus clases con su asistencia y estado (todas sus clases: esta vista no tiene periodo).</p>" +
    "<div class=\"stats-grid\">" + cards + "</div></section>";
}

/* Fila de una clase en la lista de un alumno (asistencia e informe
   comparten datos de studentClasses; cambia solo el envoltorio).
   Tocar la clase abre su ficha/edición con data-edit="lessons:id",
   el mecanismo de app.js, si el id lo permite. */
function studentClassLines(r){
  var lines = [];
  lines.push((r.date ? fmtDate(r.date) : "Sin fecha válida") +
    (r.time ? " · " + r.time : " · sin hora") + " · " + r.materia +
    (r.compartida ? " · clase compartida con " + r.alumnos.join(", ") : ""));
  lines.push((r.status || "Sin estado") + " · " +
    (r.minutes > 0 ? r.minutes + " min" : "sin duración") +
    " · " + fmtMoney(r.amount) + " · " + cobroText(r) +
    " · Lista pasada: " + (r.asistenciaLista === "Presente" ? "✓ Presente"
      : (r.asistenciaLista === "Ausente" ? "✕ Ausente" : "sin pasar lista")) +
    (r.prevCancelled ? " · clase anterior cancelada señalada" : ""));
  return lines;
}
function studentClassesFooterText(d){
  var s = d.summary;
  var out = "Resumen de la lista: " + s.clases + " " + clasesWord(s.clases) +
    " impartidas (" + s.asistidas + " asistidas y " + s.pendientesPago +
    " con estado «Pendiente de pago») · " + fmtHoras(s.horas) +
    " · importe " + fmtMoney(s.importe) + " · cobrado " + fmtMoney(s.cobrado) +
    " · pendiente de cobro " + fmtMoney(s.pendiente) + pendienteDetailText(s) +
    " · " + s.programadas + " programadas · " + s.cancelaciones +
    " cancelaciones sin duplicar · Asistencia " + fmtPct(s.asistenciaPct) + ".";
  if (s.listaTotal) out += " Lista pasada: " + s.listaPresentes + " presente" +
    (s.listaPresentes === 1 ? "" : "s") + " y " + s.listaAusentes + " ausencia" +
    (s.listaAusentes === 1 ? "" : "s") + " (" + fmtPct(s.listaPct) + " de presencia).";
  if (s.sinFecha) out += " Además hay " + s.sinFecha + " " + clasesWord(s.sinFecha) +
    " sin fecha válida: no " + (s.sinFecha === 1 ? "entra" : "entran") +
    " en estos totales" + (d.all ? " y se listan al final" : " ni en ningún periodo") +
    " hasta que tengan fecha.";
  if (s.listaSinClase) out += " " + s.listaSinClase + " registro" +
    (s.listaSinClase === 1 ? "" : "s") + " de lista pasada pertenece" +
    (s.listaSinClase === 1 ? "" : "n") + " a clases ya borradas: cuenta" +
    (s.listaSinClase === 1 ? "" : "n") + " en presentes/ausencias pero no aparece" +
    (s.listaSinClase === 1 ? "" : "n") + " como fila.";
  return out;
}
function studentClassesHtml(){
  var d = studentClasses(state.lessons, {
    all: true, students: state.students, attendance: state.items,
    student: { id: state.studentView.id, name: state.studentView.name }
  });
  var back = "<button type=\"button\" class=\"btn secondary\" style=\"min-height:44px\" data-at-student-back>← Volver al resumen por alumno</button>";
  var rows = d.records.map(function(r){
    var lines = studentClassLines(r);
    var main = "<b>" + esc(r.date ? fmtDate(r.date) : "Sin fecha válida") +
      " · " + esc(r.materia) + "</b>" +
      lines.map(function(l){ return "<small>" + esc(l) + "</small>"; }).join("");
    var openable = r.lessonId && String(r.lessonId).indexOf(":") === -1;
    return "<div class=\"item\">" + (openable
      ? "<button type=\"button\" class=\"item-main\" style=\"min-height:44px;text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer\" data-edit=\"lessons:" +
        esc(r.lessonId) + "\" aria-label=\"Abrir clase de " + esc(d.student.name) + " del " + esc(r.date ? fmtDate(r.date) : "sin fecha") + "\">" +
        main + "<small>Abrir clase ›</small></button>"
      : "<div class=\"item-main\">" + main + "</div>") + "</div>";
  }).join("");
  return "<div class=\"section-head\"><div><h2>Clases de " + esc(d.student.name) + "</h2>" +
    "<p>Todas sus clases registradas, en orden cronológico (esta vista no tiene periodo). " +
    "Si una clase tiene varios alumnos, cuenta entera para cada uno. Toca una clase para abrir su ficha.</p></div></div>" +
    back +
    "<section class=\"card\">" +
    (d.records.length ? rows
      : "<p class=\"muted\">Sin clases registradas de " + esc(d.student.name) +
        ". Su asistencia consta en el resumen, pero no hay ninguna clase suya en la lista.</p>") +
    "<p class=\"muted\"><b>" + esc(studentClassesFooterText(d)) + "</b></p></section>" +
    back +
    "<p class=\"muted\">La asistencia queda guardada solo en este dispositivo. Nada se envía a ningún servidor.</p>";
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
  if (state.studentView){ rootEl.innerHTML = studentClassesHtml(); return; }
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
    /* Marcada: se sale del modo edición y las opciones
       Presente/Ausente vuelven a retirarse. */
    state.editingKey = "";
    state.addingKey = "";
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
    state.editingKey = "";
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
    ? e.target.closest("[data-at-mark],[data-at-add],[data-at-add-open],[data-at-add-cancel],[data-at-delete],[data-at-clear],[data-at-student-classes],[data-at-student-back],[data-at-edit-attendance],[data-at-cancel-edit]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-at-student-classes")){
    try {
      state.studentViewScrollY = (typeof window !== "undefined" && typeof window.scrollY === "number")
        ? window.scrollY : null;
    } catch (err) { state.studentViewScrollY = null; }
    state.studentView = {
      id: t.getAttribute("data-at-student-id") || "",
      name: t.getAttribute("data-at-student-name") || ""
    };
    render();
    try {
      if (rootEl && rootEl.scrollIntoView) rootEl.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) { /* el desplazamiento es solo una ayuda */ }
    return;
  }
  if (t.hasAttribute("data-at-student-back")){
    state.studentView = null;
    render();
    var y = state.studentViewScrollY;
    state.studentViewScrollY = null;
    try {
      if (y != null && typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, y);
      else if (rootEl && rootEl.scrollIntoView) rootEl.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) { /* el desplazamiento es solo una ayuda */ }
    return;
  }
  if (t.hasAttribute("data-at-edit-attendance")){
    state.editingKey = String(t.getAttribute("data-at-edit-attendance") || "") + "||" +
      String(t.getAttribute("data-at-student") || "") + "||" +
      String(t.getAttribute("data-at-name") || "").toLowerCase();
    render();
    return;
  }
  if (t.hasAttribute("data-at-cancel-edit")){ state.editingKey = ""; render(); return; }
  if (t.hasAttribute("data-at-add-open")){ state.addingKey = String(t.getAttribute("data-at-add-open") || ""); render(); return; }
  if (t.hasAttribute("data-at-add-cancel")){ state.addingKey = ""; render(); return; }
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
  /* La lista de clases de un alumno se conserva entre remontajes
     (p. ej. al volver de editar una clase con data-edit); el modo
     edición de asistencia, no: al entrar, marcada = estado +
     Editar/Eliminar, sin opciones Presente/Ausente a la vista. */
  state.editingKey = "";
  state.addingKey = "";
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
     tarjetas de la página de Clases). Pendiente de cobro: impartida,
     con Cobrado distinto de «Sí» Y con importe > 0. Una impartida no
     cobrada con importe 0/ausente (o no válido) no es pendiente de
     cobro: se cuenta aparte como «sin precio» (sinPrecioClases) y se
     declara como tal, sin inflar el pendiente. Ojo, son cosas
     distintas: pendientesPago cuenta las impartidas con estado
     «Pendiente de pago» (el estado guardado en la clase), mientras
     que pendienteClases/pendiente cuentan lo que queda por cobrar
     según Cobrado e importe; por eso la vista dice «con estado
     Pendiente de pago» y nunca «pendientes de pago» a secas.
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

/* canonicalSubject(name): nombre canónico SOLO para agrupar/mostrar
   en el informe; nunca reescribe el registro guardado. Únicos alias
   unificados (inequívocos, petición de Josemi): «Lengua y Literatura»
   y «Lengua y Literatura Castellana» son la misma asignatura, con
   nombre canónico «Lengua y Literatura Castellana», insensible a
   mayúsculas, acentos y espacios. NO se unifica de más: «Lengua»,
   «Literatura» o «Lengua Castellana» a secas (presets del desplegable
   en app.js) siguen siendo asignaturas distintas. */
function canonicalSubject(name){
  var raw = String(name == null ? "" : name).trim().replace(/\s+/g, " ");
  var flat = raw.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (flat === "lengua y literatura" || flat === "lengua y literatura castellana")
    return "Lengua y Literatura Castellana";
  return raw;
}
function normalizeLesson(lesson, students, index){
  var l = lesson || {};
  var subject = canonicalSubject(l.subject);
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
  var yaRegistradasEvents = []; /* marcas absorbidas, para poder listarlas */
  var poolByAlumno = {}; /* canceladas registradas aún no absorbidas */
  norm.forEach(function(l){
    l.alumnos.forEach(function(alumno){
      var key = alumnoKey(alumno);
      if (l.prevCancelled){
        marcasPrevias++;
        var pool = poolByAlumno[key] || [];
        if (pool.length){
          var registradaId = pool.pop();
          yaRegistradas++;
          yaRegistradasEvents.push({ date: l.date, alumno: alumno.name, alumnoKey: key, materia: l.subject, origen: "yaRegistrada", lessonId: l.id, registradaLessonId: registradaId });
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
  return { events: events, registradas: registradas, marcasPrevias: marcasPrevias, previas: previas, yaRegistradas: yaRegistradas, yaRegistradasEvents: yaRegistradasEvents };
}

function newAcc(name){
  return {
    name: name, clases: 0, asistidas: 0, pendientesPago: 0, programadas: 0,
    canceladasRegistradas: 0, previas: 0, cancelaciones: 0,
    minutos: 0, importe: 0, cobrado: 0, pendiente: 0, pendienteClases: 0, sinPrecioClases: 0,
    conDuracion: 0, primeraClase: "", ultimaClase: "",
    alumnosSet: {}, materiasCount: {}, horario: "", listaPresentes: 0, listaAusentes: 0
  };
}
function accAddLesson(acc, l){
  if (l.status === "Programada") acc.programadas++;
  if (!isImpartida(l.status)) return;
  acc.clases++;
  /* pendientesPago = impartidas con estado «Pendiente de pago» (no es
     lo mismo que pendiente de cobro: ver criterios arriba). */
  if (l.status === "Asistió") acc.asistidas++;
  else if (l.status === "Pendiente de pago") acc.pendientesPago++;
  acc.minutos += l.minutes;
  if (l.minutes > 0) acc.conDuracion++;
  acc.importe += l.amount;
  if (l.status === "Asistió" && l.paid === "Sí") acc.cobrado += l.amount;
  if (l.paid !== "Sí"){
    /* Pendiente de cobro solo si hay algo que cobrar (importe > 0).
       Sin precio (0/ausente/no válido): contador aparte, declarado
       como «sin precio», nunca como clase por cobrar a 0,00 €. */
    if (l.amount > 0){ acc.pendiente += l.amount; acc.pendienteClases++; }
    else acc.sinPrecioClases++;
  }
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
    sinPrecioClases: acc.sinPrecioClases,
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

  var porAlumno = sortRows(Object.keys(byAlumno).map(function(k){
    var row = accFinish(byAlumno[k], range.days);
    /* Clave del alumno («id:…»/«name:…») para conectar su información
       con la lista de sus clases del periodo (studentClasses). */
    row.key = k;
    row.studentId = k.indexOf("id:") === 0 ? k.slice(3) : "";
    return row;
  }));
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
      sinPrecioClases: t.sinPrecioClases,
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


/* =====================================================================
   Detalle de cada cifra del resumen (petición de Josemi: tocar una
   cifra del «Resumen del periodo» lleva a la lista de registros que
   la componen). reportDetail(lessons, opts, key) es puro y usa las
   MISMAS definiciones que classReport (isImpartida, cobrado =
   «Asistió» + Cobrado «Sí», pendiente solo con importe > 0, sin
   precio aparte, cancelaciones sin duplicar de cancellationEvents):
   si la cifra dice N, la lista tiene N registros o la nota declara
   por qué no (medias y porcentajes listan su base de cálculo).
   opts: los mismos de classReport. Devuelve {key, title, value,
   valueKind, period, records, sums, base, note}. Cada registro:
   {kind: "clase"|"cancelacion"|"alumno"|"materia", lessonId,
   studentId, alumno, materia, date, time, status, paid, minutes,
   amount, clases, cancelaciones, cobrado, pendiente, ...}.
   ===================================================================== */
var REPORT_DETAIL_KEYS = [
  "impartidas", "asistidas", "estadoPendientePago", "programadas",
  "horas", "duracionMedia", "cobrado", "importeTotal",
  "pendienteCobro", "sinPrecio", "asistencia", "cancelaciones",
  "canceladasRegistradas", "previas", "yaRegistradas", "tasaCancelacion",
  "alumnos", "materias", "importeMedio", "precioHora",
  "mediaSemanaClases", "mediaMesClases", "mediaMesImporte",
  "sinFecha", "sinDuracion"
];
function reportDetail(lessons, opts, key){
  var o = opts || {};
  var students = Array.isArray(o.students) ? o.students : [];
  var all = Array.isArray(lessons) ? lessons : [];
  var model = classReport(all, o);
  var range = model.period, t = model.totals, canc = t.cancelaciones;
  var sIndex = studentIndex(students);
  var norm = all.map(function(l){ return normalizeLesson(l, students, sIndex); });
  function byDateTime(a, b){
    var ka = (a.date || "9999-99-99") + "T" + (a.time || "00:00");
    var kb = (b.date || "9999-99-99") + "T" + (b.time || "00:00");
    if (ka !== kb) return ka < kb ? -1 : 1;
    return String(a.alumno || "").localeCompare(String(b.alumno || ""));
  }
  var inPeriod = norm.filter(function(l){ return l.date && l.date >= range.start && l.date <= range.end; })
    .sort(byDateTime);
  var impartidas = inPeriod.filter(function(l){ return isImpartida(l.status); });
  var cancAll = cancellationEvents(all, students, norm);
  var cancInPeriod = cancAll.events.filter(function(e){ return e.date >= range.start && e.date <= range.end; });
  var yaRegInPeriod = (cancAll.yaRegistradasEvents || [])
    .filter(function(e){ return e.date >= range.start && e.date <= range.end; });
  var lessonById = {};
  norm.forEach(function(l){ if (l.id && !lessonById[l.id]) lessonById[l.id] = l; });

  function claseRecord(l){
    return {
      kind: "clase", lessonId: l.id, studentId: "",
      alumno: l.alumnos.map(function(a){ return a.name; }).join(", "),
      alumnos: l.alumnos.map(function(a){ return a.name; }),
      materia: l.subject, date: l.date, time: l.time, status: l.status,
      paid: l.paid, minutes: l.minutes, amount: round2(l.amount),
      clases: 1, cancelaciones: 0,
      cobrado: (l.status === "Asistió" && l.paid === "Sí") ? round2(l.amount) : 0,
      pendiente: (isImpartida(l.status) && l.paid !== "Sí" && l.amount > 0) ? round2(l.amount) : 0,
      prevCancelled: l.prevCancelled
    };
  }
  function cancRecord(e){
    var src = lessonById[e.lessonId];
    return {
      kind: "cancelacion", lessonId: e.lessonId,
      registradaLessonId: e.registradaLessonId || "",
      studentId: e.alumnoKey && e.alumnoKey.indexOf("id:") === 0 ? e.alumnoKey.slice(3) : "",
      alumno: e.alumno, alumnos: [e.alumno], materia: e.materia,
      date: e.date, time: src ? src.time : "",
      status: e.origen === "estado" ? "Cancelada"
        : (e.origen === "previa" ? "Clase anterior cancelada (señalada)" : "Señalada pero ya registrada"),
      origen: e.origen, paid: "", minutes: 0, amount: 0,
      clases: 0, cancelaciones: 1, cobrado: 0, pendiente: 0
    };
  }
  function claseRecords(list){ return list.map(claseRecord).sort(byDateTime); }
  function cancRecords(list){ return list.map(cancRecord).sort(byDateTime); }
  /* Base mixta de porcentajes y medias: impartidas + cancelaciones,
     ordenada por fecha, cada registro con su tipo declarado. */
  function baseRecords(){
    return claseRecords(impartidas).concat(cancRecords(cancInPeriod)).sort(byDateTime);
  }

  /* Agregados por alumno/materia con los mismos acumuladores que
     classReport (newAcc/accAddLesson + atribución de cancelaciones),
     conservando la clave para poder abrir la ficha del alumno. */
  function aggregateRecords(kind){
    var studentInfo = {};
    students.forEach(function(s){
      if (!s) return;
      var info = { horario: String(s.schedule || "").trim() };
      if (s.id != null && String(s.id) !== "") studentInfo["id:" + String(s.id)] = info;
      var name = String(s.title || "").trim().toLowerCase();
      if (name) studentInfo["name:" + name] = info;
    });
    var byKey = {};
    inPeriod.forEach(function(l){
      if (kind === "materia"){
        var mKey = l.subject.toLowerCase();
        if (!byKey[mKey]) byKey[mKey] = newAcc(l.subject);
        accAddLesson(byKey[mKey], l);
        l.alumnos.forEach(function(alumno){ byKey[mKey].alumnosSet[alumnoKey(alumno)] = true; });
      } else {
        l.alumnos.forEach(function(alumno){
          var aKey = alumnoKey(alumno);
          if (!byKey[aKey]){
            byKey[aKey] = newAcc(alumno.name);
            var info = studentInfo[aKey];
            if (info) byKey[aKey].horario = info.horario;
          }
          accAddLesson(byKey[aKey], l);
          if (isImpartida(l.status)) byKey[aKey].materiasCount[l.subject] = (byKey[aKey].materiasCount[l.subject] || 0) + 1;
        });
      }
    });
    cancInPeriod.forEach(function(e){
      var k = kind === "materia" ? e.materia.toLowerCase() : e.alumnoKey;
      if (!byKey[k]) byKey[k] = newAcc(kind === "materia" ? e.materia : e.alumno);
      byKey[k].cancelaciones++;
      if (e.origen === "estado") byKey[k].canceladasRegistradas++; else byKey[k].previas++;
    });
    var rows = Object.keys(byKey).map(function(k){
      var row = accFinish(byKey[k], range.days);
      return {
        kind: kind, lessonId: "",
        studentKey: kind === "alumno" ? k : "",
        studentId: kind === "alumno" && k.indexOf("id:") === 0 ? k.slice(3) : "",
        alumno: kind === "alumno" ? row.name : "",
        materia: kind === "materia" ? row.name : (row.materiaPrincipal || ""),
        date: row.primeraClase || "", time: "", status: "", paid: "",
        minutes: row.minutos, amount: row.importe,
        clases: row.clases, cancelaciones: row.cancelaciones,
        cobrado: row.cobrado, pendiente: row.pendiente,
        pendienteClases: row.pendienteClases, sinPrecioClases: row.sinPrecioClases,
        horas: row.horas, alumnosCount: row.alumnos,
        asistenciaPct: row.asistenciaPct, horario: row.horario,
        primeraClase: row.primeraClase, ultimaClase: row.ultimaClase,
        programadas: row.programadas
      };
    });
    rows.sort(function(a, b){
      return b.clases - a.clases || b.amount - a.amount ||
        String(a.alumno || a.materia).localeCompare(String(b.alumno || b.materia));
    });
    return rows;
  }

  var mediaUnit = null;
  if (typeof key === "string" && key.indexOf("media:") === 0){
    mediaUnit = model.medias.filter(function(m){ return m.id === key.slice(6); })[0] || null;
  }
  var def = null;
  if (mediaUnit){
    def = {
      title: "Medias " + mediaUnit.label.toLowerCase(), value: mediaUnit.clases, valueKind: "rate",
      records: baseRecords(),
      note: "Base de las medias: las clases impartidas y las cancelaciones del periodo. " +
        "Cada media es el total del periodo dividido entre " + mediaUnit.unidades +
        " unidades de este tamaño que caben en los " + range.days + " días elegidos" +
        (mediaUnit.extrapolada ? " (extrapolación: el periodo es más corto que la unidad)" : "") +
        ". Por eso la lista tiene más registros que la cifra de la media."
    };
  } else switch (key){
    case "impartidas":
      def = { title: "Clases impartidas", value: t.clases, valueKind: "count",
        records: claseRecords(impartidas),
        note: "Clases con estado «Asistió» o «Pendiente de pago» en el periodo. Las programadas y las canceladas no cuentan como impartidas." };
      break;
    case "asistidas":
      def = { title: "Clases asistidas", value: t.asistidas, valueKind: "count",
        records: claseRecords(impartidas.filter(function(l){ return l.status === "Asistió"; })),
        note: "Clases impartidas guardadas con estado «Asistió»." };
      break;
    case "estadoPendientePago":
      def = { title: "Con estado «Pendiente de pago»", value: t.pendientesPago, valueKind: "count",
        records: claseRecords(impartidas.filter(function(l){ return l.status === "Pendiente de pago"; })),
        note: "Clases impartidas guardadas con ese estado. No es lo mismo que el pendiente de cobro, que se calcula con Cobrado e importe." };
      break;
    case "programadas":
      def = { title: "Clases programadas", value: t.programadas, valueKind: "count",
        records: claseRecords(inPeriod.filter(function(l){ return l.status === "Programada"; })),
        note: "Clases del periodo aún sin impartir: no suman horas ni importe en el resumen." };
      break;
    case "horas":
      def = { title: "Horas impartidas", value: t.horas, valueKind: "hours",
        records: claseRecords(impartidas),
        note: "Suma de la duración de las clases impartidas. Las que no tienen duración válida suman 0 horas y se declaran en su fila." };
      break;
    case "duracionMedia":
      def = { title: "Duración media", value: t.duracionMediaMin, valueKind: "minutes",
        records: claseRecords(impartidas.filter(function(l){ return l.minutes > 0; })),
        note: "Base de la media: solo las clases impartidas con duración registrada. La cifra es la suma de minutos dividida entre esas clases." };
      break;
    case "cobrado":
      def = { title: "Cobrado", value: t.cobrado, valueKind: "money",
        records: claseRecords(impartidas.filter(function(l){ return l.status === "Asistió" && l.paid === "Sí"; })),
        note: "Clases con estado «Asistió» y Cobrado «Sí», el mismo criterio que las tarjetas de Clases." };
      break;
    case "importeTotal":
      def = { title: "Importe total", value: t.importe, valueKind: "money",
        records: claseRecords(impartidas),
        note: "Suma del importe de todas las clases impartidas, cobradas o no." };
      break;
    case "pendienteCobro":
      def = { title: "Pendiente de cobro", value: t.pendiente, valueKind: "money",
        records: claseRecords(impartidas.filter(function(l){ return l.paid !== "Sí" && l.amount > 0; })),
        note: "Clases impartidas sin cobrar y con importe mayor que 0: son las " + t.pendienteClases +
          " " + clasesWord(t.pendienteClases) + " por cobrar. Las sin precio no están aquí; tienen su propia lista." };
      break;
    case "sinPrecio":
      def = { title: "Clases sin precio", value: t.sinPrecioClases, valueKind: "count",
        records: claseRecords(impartidas.filter(function(l){ return l.paid !== "Sí" && !(l.amount > 0); })),
        note: "Clases impartidas sin cobrar y sin importe (0, ausente o no válido). No cuentan como pendiente de cobro." };
      break;
    case "asistencia":
      def = { title: "Asistencia", value: t.asistenciaPct, valueKind: "pct",
        records: baseRecords(),
        note: "Base del porcentaje: " + t.clases + " clases impartidas y " + canc.total +
          " cancelaciones sin duplicar. Asistencia = impartidas ÷ (impartidas + cancelaciones). Las programadas no entran." };
      break;
    case "tasaCancelacion":
      def = { title: "Tasa de cancelación", value: canc.tasaPct, valueKind: "pct",
        records: baseRecords(),
        note: "Base del porcentaje: " + canc.total + " cancelaciones sin duplicar sobre " +
          (t.clases + canc.total) + " clases previstas (impartidas + cancelaciones)." };
      break;
    case "cancelaciones":
      def = { title: "Cancelaciones sin duplicar", value: canc.total, valueKind: "count",
        records: cancRecords(cancInPeriod),
        note: "Cada fila es una cancelación de un alumno: si una clase cancelada tenía varios alumnos, cuenta una por alumno, igual que en la cifra." };
      break;
    case "canceladasRegistradas":
      def = { title: "Registradas con estado «Cancelada»", value: canc.registradas, valueKind: "count",
        records: cancRecords(cancInPeriod.filter(function(e){ return e.origen === "estado"; })),
        note: "Clases guardadas como canceladas, una fila por alumno de cada clase." };
      break;
    case "previas":
      def = { title: "Clase anterior cancelada (señalada)", value: canc.previas, valueKind: "count",
        records: cancRecords(cancInPeriod.filter(function(e){ return e.origen === "previa"; })),
        note: "Marcadas al crear la clase siguiente y no registradas aparte. La fecha es la de la clase que la señala, porque la de la cancelada no se conoce." };
      break;
    case "yaRegistradas":
      def = { title: "Señaladas pero ya registradas", value: canc.yaRegistradas, valueKind: "count",
        records: cancRecords(yaRegInPeriod),
        note: "Marcas de clase anterior cancelada que ya estaban registradas con estado «Cancelada»: no se cuentan dos veces en las cancelaciones." };
      break;
    case "alumnos":
      def = { title: "Alumnos", value: t.alumnos, valueKind: "count",
        records: aggregateRecords("alumno"),
        note: "Alumnos con alguna clase o cancelación en el periodo, como en la comparativa por alumno. " +
          "Toca el nombre de un alumno para ver la lista de sus clases en el periodo. " +
          "Si una clase tiene varios alumnos, cuenta entera para cada uno, así que la suma de clases por alumno puede superar el total de clases impartidas." };
      break;
    case "materias":
      def = { title: "Asignaturas", value: t.materias, valueKind: "count",
        records: aggregateRecords("materia"),
        note: "Asignaturas con alguna clase o cancelación en el periodo, como en la comparativa por asignatura." };
      break;
    case "importeMedio":
      def = { title: "Importe medio por clase", value: t.importeMedio, valueKind: "money",
        records: claseRecords(impartidas),
        note: "Base de la media: las clases impartidas. La cifra es el importe total dividido entre esas clases." };
      break;
    case "precioHora":
      def = { title: "Precio por hora", value: t.precioHora, valueKind: "money",
        records: claseRecords(impartidas),
        note: "Base del cálculo: las clases impartidas. La cifra es el importe total dividido entre las horas impartidas; " +
          "una clase sin duración aporta su importe pero 0 horas." };
      break;
    case "mediaSemanaClases":
    case "mediaMesClases":
    case "mediaMesImporte": {
      var m = key === "mediaSemanaClases" ? model.medias[0] : model.medias[1];
      def = {
        title: key === "mediaSemanaClases" ? "Clases por semana (media)"
          : (key === "mediaMesClases" ? "Clases por mes (media)" : "Importe por mes (media)"),
        value: key === "mediaMesImporte" ? m.importe : m.clases,
        valueKind: key === "mediaMesImporte" ? "money" : "rate",
        records: claseRecords(impartidas),
        note: "Base de la media: las clases impartidas del periodo. La cifra es el total dividido entre " +
          m.unidades + " unidades de este tamaño que caben en los " + range.days + " días elegidos" +
          (m.extrapolada ? " (extrapolación: el periodo es más corto que la unidad)" : "") +
          ". Por eso la lista tiene más registros que la cifra de la media."
      };
      break;
    }
    case "sinFecha":
      def = { title: "Clases sin fecha válida", value: t.sinFecha, valueKind: "count",
        records: claseRecords(norm.filter(function(l){ return !l.date; })),
        note: "Estas clases no entran en ningún periodo hasta que les pongas fecha, así que esta lista no depende del periodo elegido." };
      break;
    case "sinDuracion":
      def = { title: "Clases impartidas sin duración", value: t.sinDuracion, valueKind: "count",
        records: claseRecords(impartidas.filter(function(l){ return l.minutes <= 0; })),
        note: "Clases impartidas sin duración válida: suman 0 horas en el informe." };
      break;
    default:
      def = { title: "Detalle", value: null, valueKind: "count", records: [],
        note: "Esta cifra no tiene lista de registros." };
  }
  var sums = { count: def.records.length, clases: 0, cancelaciones: 0, minutos: 0,
    horas: 0, importe: 0, cobrado: 0, pendiente: 0 };
  def.records.forEach(function(r){
    sums.clases += r.clases || 0;
    sums.cancelaciones += r.cancelaciones || 0;
    sums.minutos += r.minutes || 0;
    sums.importe += r.amount || 0;
    sums.cobrado += r.cobrado || 0;
    sums.pendiente += r.pendiente || 0;
  });
  sums.horas = round2(sums.minutos / 60);
  sums.importe = round2(sums.importe);
  sums.cobrado = round2(sums.cobrado);
  sums.pendiente = round2(sums.pendiente);
  return {
    key: key, title: def.title, value: def.value, valueKind: def.valueKind,
    period: range, records: def.records, sums: sums, note: def.note,
    base: {
      impartidas: t.clases, cancelaciones: canc.total, dias: range.days,
      unidades: mediaUnit ? mediaUnit.unidades
        : (key === "mediaSemanaClases" ? model.medias[0].unidades
          : (key === "mediaMesClases" || key === "mediaMesImporte" ? model.medias[1].unidades : null)),
      media: mediaUnit || null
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
  pdfError: false,
  /* PDF listado de clases: periodo y apartado de alumno elegidos
     («todos» = Todos los alumnos, por defecto) y su estado visible. */
  listPeriod: "mes",
  listStudent: "todos",
  listPdfBusy: false,
  listPdfStatus: "",
  listPdfError: false,
  /* Detalle de una cifra del resumen (clave de reportDetail) o null.
     Cambiar de periodo lo cierra y se vuelve al resumen; volver atrás
     conserva el periodo elegido y restaura el desplazamiento. */
  detail: null,
  detailScrollY: null,
  /* Lista de clases de un alumno del periodo (clave «id:…»/«name:…»)
     abierta desde su información por alumno, o null. Volver atrás
     regresa a la vista por alumno de la que se vino (el detalle de
     «Alumnos» si estaba abierto, si no el informe completo)
     conservando periodo y desplazamiento. */
  studentDetail: null,
  studentDetailScrollY: null,
  /* Paginación «Mostrar más» (auditoría 4, E-2): nunca se pintan
     miles de filas de golpe. Cada lista enseña una tanda y un
     contador «Mostrando X de Y»; los totales del pie/resumen se
     calculan sobre el total, no sobre la tanda visible. */
  detailShown: 50,
  studentShown: 50,
  alumnoTableShown: 100,
  materiaTableShown: 100,
  alumnoCardsShown: 50
};
var REPORT_DETAIL_PAGE_SIZE = 50;
var REPORT_TABLE_PAGE_SIZE = 100;
function reportMoreHtml(kind, shown, total, label){
  var visible = Math.min(shown, total);
  if (total <= REPORT_DETAIL_PAGE_SIZE && visible >= total) return "";
  var rest = total - visible;
  return "<p class=\"clases-inf-note clases-inf-more\" role=\"status\">Mostrando " +
    fmtNum(visible, 0) + " de " + fmtNum(total, 0) + " " + esc(label) + "." +
    (rest > 0
      ? " <button type=\"button\" class=\"btn secondary clases-inf-more-btn\" data-ci-more=\"" +
        esc(kind) + "\">Mostrar más (" + fmtNum(rest, 0) + " restantes)</button>"
      : "") + "</p>";
}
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
    ".clases-inf-root .clases-inf-list{margin:4px 0 14px;border-top:1px solid var(--line,#e4e9df);padding-top:14px}",
    ".clases-inf-root .clases-inf-list h3{margin:0 0 6px}",
    ".clases-inf-root .clases-inf-list-grid{display:grid;grid-template-columns:1fr;gap:10px;margin:10px 0}",
    ".clases-inf-root .clases-inf-list-field label{display:block;font-size:14px;font-weight:700;margin:0 0 6px}",
    ".clases-inf-root .clases-inf-list-select{width:100%;min-height:52px;font-size:16px;border:1px solid var(--line,#e4e9df);border-radius:12px;background:var(--surface,#fff);color:var(--text,#27352e);padding:10px 12px}",
    "@media(min-width:700px){.clases-inf-root .clases-inf-list-grid{grid-template-columns:1fr 1fr}}",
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
    ".clases-inf-root .clases-inf-stat-btn{display:block;width:100%;min-height:64px;text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer}",
    ".clases-inf-root .clases-inf-sub-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}",
    ".clases-inf-root .clases-inf-sub-btn{min-height:44px;padding:8px 10px;border:1px solid var(--line,#e4e9df);border-radius:999px;background:var(--surface,#fff);color:var(--text,#27352e);font-size:14px;cursor:pointer}",
    ".clases-inf-root .clases-inf-detail-back{min-height:44px;font-size:16px;margin:6px 0 12px}",
    ".clases-inf-root .clases-inf-detail-list{display:grid;gap:10px;margin:12px 0}",
    ".clases-inf-root .clases-inf-detail-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;border:1px solid var(--line,#e4e9df);border-radius:12px;padding:12px;background:var(--surface2,#eef1e8)}",
    ".clases-inf-root .clases-inf-detail-main{flex:1 1 220px;min-width:0}",
    ".clases-inf-root .clases-inf-detail-main b{display:block;font-size:16px;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-detail-main small{display:block;font-size:14px;color:var(--muted,#7d8980);line-height:1.5;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-detail-btns{display:flex;flex-wrap:wrap;gap:8px}",
    ".clases-inf-root .clases-inf-detail-open{min-height:44px;font-size:15px}",
    ".clases-inf-root .clases-inf-detail-foot{font-size:15px;line-height:1.55;margin:12px 0}",
    ".clases-inf-root .clases-inf-media-btn{min-height:44px;padding:6px 4px;border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;text-align:left}",
    ".clases-inf-root .clases-inf-student-btn{min-height:44px;padding:6px 4px;border:0;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer;text-align:left;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-student-open-btn{min-height:44px;font-size:15px;margin-top:10px}",
    ".clases-inf-root .clases-inf-student-row-btn{flex:1 1 220px;min-width:0;min-height:44px;text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer}",
    ".clases-inf-root .clases-inf-student-row-btn b{display:block;font-size:16px;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-student-row-btn small{display:block;font-size:14px;color:var(--muted,#7d8980);line-height:1.5;overflow-wrap:anywhere}",
    ".clases-inf-root .clases-inf-more{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:10px 0}",
    ".clases-inf-root .clases-inf-more-btn{min-height:44px;font-size:15px}",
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

/* Textos de pendiente/sin precio, compartidos por tarjetas, detalle
   por alumno y PDF para que todos digan lo mismo: «por cobrar» solo
   para pendienteClases (importe > 0) y «sin precio» aparte. */
function clasesWord(n){ return n === 1 ? "clase" : "clases"; }
function sinPrecioText(n){
  return n + " " + clasesWord(n) + " sin precio";
}
function pendienteDetailText(row){
  var out = row.pendienteClases
    ? " (" + row.pendienteClases + " " + clasesWord(row.pendienteClases) + " por cobrar)"
    : "";
  if (row.sinPrecioClases){
    out += (out ? "; " : " (") + sinPrecioText(row.sinPrecioClases) +
      ", no " + (row.sinPrecioClases === 1 ? "cuenta" : "cuentan") +
      " como pendiente de cobro" + (out ? "" : ")");
  }
  return out;
}

var ALUMNO_COLS = [
  { key: "name", label: "Alumno" },
  { key: "clases", label: "Clases" },
  { key: "horas", label: "Horas" },
  { key: "importe", label: "Importe" },
  { key: "cobrado", label: "Cobrado" },
  { key: "pendiente", label: "Pendiente" },
  { key: "sinPrecioClases", label: "Sin precio" },
  { key: "asistenciaPct", label: "Asistencia" },
  { key: "cancelaciones", label: "Canceladas" },
  { key: "clasesSemana", label: "Clases/sem." },
  { key: "clasesMes", label: "Clases/mes" }
];
var MATERIA_COLS = [
  { key: "name", label: "Asignatura" },
  { key: "clases", label: "Clases" },
  { key: "horas", label: "Horas" },
  { key: "importe", label: "Importe" },
  { key: "sinPrecioClases", label: "Sin precio" },
  { key: "alumnos", label: "Alumnos" },
  { key: "asistenciaPct", label: "Asistencia" },
  { key: "cancelaciones", label: "Canceladas" },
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
function tableHtml(rows, cols, sort, tableId, studentLinks){
  var head = cols.map(function(c){
    var arrow = sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : "";
    return "<th><button type=\"button\" class=\"clases-inf-sort\" data-ci-sort=\"" + tableId + "\" data-ci-sort-key=\"" + c.key + "\" aria-label=\"Ordenar por " + esc(c.label) + "\">" + esc(c.label) + arrow + "</button></th>";
  }).join("");
  var shown = tableId === "alumno" ? reportState.alumnoTableShown : reportState.materiaTableShown;
  var sorted = sortedForTable(rows, sort);
  var body = sorted.slice(0, shown).map(function(r){
    return "<tr>" + cols.map(function(c){
      /* En la comparativa por alumno, el nombre abre la lista de
         clases de ese alumno en el periodo (studentClasses). */
      if (studentLinks && c.key === "name" && r.key)
        return "<td><button type=\"button\" class=\"clases-inf-student-btn\" data-ci-student=\"" + esc(r.key) +
          "\" aria-label=\"Ver clases de " + esc(r.name) + " en el periodo\">" + esc(r.name) + " ›</button></td>";
      return "<td>" + esc(cellText(r, c.key)) + "</td>";
    }).join("") + "</tr>";
  }).join("");
  return "<div class=\"clases-inf-table-wrap\"><table class=\"clases-inf-table\"><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>" +
    reportMoreHtml(tableId === "alumno" ? "alumno-table" : "materia-table", shown, sorted.length,
      tableId === "alumno" ? "alumnos" : "asignaturas") +
    "<p class=\"clases-inf-note\">Toca un encabezado para ordenar la tabla. Desliza de lado si no cabe entera.</p>";
}
function alumnoDetailHtml(a){
  var parts = [];
  parts.push("<b>" + fmtNum(a.clases, 0) + "</b> " + (a.clases === 1 ? "clase impartida" : "clases impartidas") +
    " (" + fmtHoras(a.horas) + "), <b>" + esc(fmtMoney(a.importe)) + "</b> de importe, " +
    esc(fmtMoney(a.cobrado)) + " cobrado y " + esc(fmtMoney(a.pendiente)) + " pendiente" +
    esc(pendienteDetailText(a)) + ".");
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
    "<div class=\"clases-inf-alumno-body\">" + parts.join(" ") +
    (a.key ? "<br><button type=\"button\" class=\"btn secondary clases-inf-student-open-btn\" data-ci-student=\"" +
      esc(a.key) + "\" aria-label=\"Ver clases de " + esc(a.name) + " en el periodo\">Ver clases de " +
      esc(a.name) + " en el periodo ›</button>" : "") +
    "</div></details>";
}

/* Tarjetas y avisos del informe, compartidos por la vista y por el
   PDF para que ambos digan exactamente lo mismo. */
function summaryStats(model){
  var t = model.totals, canc = t.cancelaciones;
  return [
    { v: fmtNum(t.clases, 0), k: "Clases impartidas", detail: "impartidas", sub: t.asistidas + " asistidas · " + t.pendientesPago + " con estado «Pendiente de pago» · " + t.programadas + " programadas",
      subs: [
        { label: "Ver asistidas (" + t.asistidas + ")", detail: "asistidas" },
        { label: "Ver con estado «Pendiente de pago» (" + t.pendientesPago + ")", detail: "estadoPendientePago" },
        { label: "Ver programadas (" + t.programadas + ")", detail: "programadas" }
      ] },
    { v: fmtHoras(t.horas), k: "Horas impartidas", detail: "horas", sub: t.duracionMediaMin ? "Duración media " + t.duracionMediaMin + " min" : "Sin duración registrada",
      subs: [{ label: "Ver duración media", detail: "duracionMedia" }] },
    { v: fmtMoney(t.cobrado), k: "Cobrado", detail: "cobrado", sub: "Importe total " + fmtMoney(t.importe),
      subs: [{ label: "Ver importe total (" + fmtMoney(t.importe) + ")", detail: "importeTotal" }] },
    { v: fmtMoney(t.pendiente), k: "Pendiente de cobro", detail: "pendienteCobro", sub: t.pendienteClases + " " + clasesWord(t.pendienteClases) + " por cobrar" +
      (t.sinPrecioClases ? " · " + sinPrecioText(t.sinPrecioClases) + " (no " + (t.sinPrecioClases === 1 ? "cuenta" : "cuentan") + " como pendiente)" : ""),
      subs: [{ label: "Ver sin precio (" + t.sinPrecioClases + ")", detail: "sinPrecio" }] },
    { v: fmtPct(t.asistenciaPct), k: "Asistencia", detail: "asistencia", sub: canc.total + " " + (canc.total === 1 ? "cancelación" : "cancelaciones") + " sin duplicar",
      subs: [{ label: "Ver cancelaciones (" + canc.total + ")", detail: "cancelaciones" }] },
    { v: fmtNum(t.alumnos, 0), k: "Alumnos", detail: "alumnos", sub: t.materias + " " + (t.materias === 1 ? "asignatura" : "asignaturas") + " en el periodo",
      subs: [{ label: "Ver asignaturas (" + t.materias + ")", detail: "materias" }] },
    { v: t.importeMedio != null ? fmtMoney(t.importeMedio) : "—", k: "Importe medio por clase", detail: "importeMedio", sub: t.precioHora != null ? fmtMoney(t.precioHora) + " por hora" : "Sin horas para calcular €/h",
      subs: [{ label: "Ver precio por hora", detail: "precioHora" }] },
    { v: fmtNum(model.medias[0].clases, 2), k: "Clases por semana (media)", detail: "mediaSemanaClases", sub: fmtNum(model.medias[1].clases, 2) + " por mes · " + fmtMoney(model.medias[1].importe) + "/mes",
      subs: [
        { label: "Ver clases por mes (media)", detail: "mediaMesClases" },
        { label: "Ver importe por mes (media)", detail: "mediaMesImporte" }
      ] }
  ];
}
function cancStatsItems(model){
  var canc = model.totals.cancelaciones;
  return [
    { v: fmtNum(canc.total, 0), k: "Cancelaciones sin duplicar", detail: "cancelaciones", sub: "Tasa de cancelación " + fmtPct(canc.tasaPct),
      subs: [{ label: "Ver tasa de cancelación", detail: "tasaCancelacion" }] },
    { v: fmtNum(canc.registradas, 0), k: "Registradas con estado «Cancelada»", detail: "canceladasRegistradas", sub: "Clases guardadas como canceladas" },
    { v: fmtNum(canc.previas, 0), k: "Clase anterior cancelada (señalada)", detail: "previas", sub: "Marcadas al crear la clase siguiente y no registradas aparte" },
    { v: fmtNum(canc.yaRegistradas, 0), k: "Señaladas pero ya registradas", detail: "yaRegistradas", sub: "No se cuentan dos veces" }
  ];
}
/* Tarjeta tocable del resumen: la cifra abre la lista de registros
   que la componen (reportDetail) y cada subcifra tiene su botón. */
function statHtml(s){
  var subs = (s.subs || []).map(function(sub){
    return "<button type=\"button\" class=\"clases-inf-sub-btn\" data-ci-detail=\"" + esc(sub.detail) +
      "\" aria-label=\"" + esc(sub.label) + "\">" + esc(sub.label) + " ›</button>";
  }).join("");
  return "<div class=\"clases-inf-stat\">" +
    "<button type=\"button\" class=\"clases-inf-stat-btn\" data-ci-detail=\"" + esc(s.detail || "") +
    "\" aria-label=\"Ver registros de " + esc(s.k) + ": " + esc(s.v) + "\">" +
    "<b>" + esc(s.v) + "</b><span>" + esc(s.k) + " ›</span></button>" +
    "<small>" + esc(s.sub) + "</small>" +
    (subs ? "<div class=\"clases-inf-sub-btns\">" + subs + "</div>" : "") +
    "</div>";
}
function reportWarnings(model, chartsAvailable){
  var t = model.totals, out = [];
  if (t.sinFecha) out.push("Hay " + t.sinFecha + " " + (t.sinFecha === 1 ? "clase" : "clases") + " sin fecha válida fuera del informe: ponles fecha para que cuenten.");
  if (t.sinDuracion) out.push(t.sinDuracion + " " + (t.sinDuracion === 1 ? "clase impartida no tiene" : "clases impartidas no tienen") + " duración válida: suman 0 horas en este informe.");
  if (t.sinPrecioClases) out.push("Hay " + sinPrecioText(t.sinPrecioClases) + " impartida" + (t.sinPrecioClases === 1 ? "" : "s") +
    " y sin cobrar: no " + (t.sinPrecioClases === 1 ? "cuenta" : "cuentan") +
    " como pendiente de cobro. Si " + (t.sinPrecioClases === 1 ? "debe cobrarse, ponle" : "deben cobrarse, ponles") + " importe a " +
    (t.sinPrecioClases === 1 ? "esa clase" : "esas clases") + ".");
  if (!chartsAvailable) out.push("Los gráficos no se han podido cargar en este dispositivo; las tablas y cifras siguen siendo correctas. Cierra y vuelve a abrir la app para intentarlo de nuevo.");
  return out;
}
var REPORT_HOW_TEXT = "Cómo se calcula: clase impartida = estado «Asistió» o «Pendiente de pago»; " +
  "cobrado = «Asistió» con Cobrado «Sí»; pendiente de cobro = impartida sin cobrar y con importe mayor que 0; " +
  "una impartida sin cobrar y sin precio se declara aparte como «sin precio» y no cuenta como pendiente; " +
  "«con estado Pendiente de pago» cuenta solo las clases guardadas con ese estado, que no es lo mismo que el pendiente de cobro; " +
  "asistencia % = impartidas ÷ (impartidas + cancelaciones sin duplicar); " +
  "las programadas no cuentan como impartidas. Si una clase tiene varios alumnos, cuenta entera para cada uno en la comparativa por alumno. " +
  "«Lengua y Literatura» y «Lengua y Literatura Castellana» se cuentan como la misma asignatura, con el nombre canónico «Lengua y Literatura Castellana», sin cambiar tus registros guardados. " +
  "Todo se calcula en este dispositivo con tus datos locales; nada se envía a ningún servidor.";
var REPORT_CANC_TEXT = "Al crear una clase puedes señalar si la clase anterior de ese alumno fue cancelada. " +
  "Esa marca cuenta como una cancelación de ese alumno y esa asignatura, con la fecha de la clase nueva (la fecha de la cancelada no se conoce). " +
  "Si la clase cancelada ya está registrada con estado «Cancelada» y no hubo ninguna clase impartida entre medias, la marca se da por ya registrada y no se cuenta dos veces. " +
  "En clases con varios alumnos, la cancelación cuenta para cada alumno.";

/* ---------- Detalle de una cifra del resumen ---------- */
function fmtDetailValue(d){
  if (d.value == null) return "—";
  if (d.valueKind === "money") return fmtMoney(d.value);
  if (d.valueKind === "hours") return fmtHoras(d.value);
  if (d.valueKind === "pct") return fmtPct(d.value);
  if (d.valueKind === "minutes") return fmtNum(d.value, 0) + " min";
  if (d.valueKind === "rate") return fmtNum(d.value, 2);
  return fmtNum(d.value, 0);
}
function cobroText(r){
  if (r.paid === "Sí") return "Cobrado: Sí";
  if (isImpartida(r.status) && r.amount > 0) return "Pendiente de cobro";
  if (isImpartida(r.status)) return "Sin precio (no cuenta como pendiente)";
  return "Cobrado: " + (r.paid || "—");
}
function editButtonHtml(collection, id, label){
  /* El mecanismo de edición de app.js es data-edit="coleccion:id"
     (lo escucha el documento entero); un id con «:» lo rompería. */
  if (!id || String(id).indexOf(":") !== -1) return "";
  return "<button type=\"button\" class=\"btn secondary clases-inf-detail-open\" data-edit=\"" +
    collection + ":" + esc(id) + "\">" + esc(label) + "</button>";
}
function detailRecordHtml(r){
  var title, titleHtml = "", lines = [], buttons = "";
  if (r.kind === "alumno"){
    title = r.alumno;
    /* El nombre abre la lista de clases del alumno en el periodo;
       «Abrir alumno» queda como botón hermano, sin anidar. */
    if (r.studentKey) titleHtml = "<button type=\"button\" class=\"clases-inf-student-btn\" data-ci-student=\"" +
      esc(r.studentKey) + "\" aria-label=\"Ver clases de " + esc(r.alumno) + " en el periodo\">" +
      esc(r.alumno) + " ›</button>";
    lines.push(r.clases + " " + clasesWord(r.clases) + " impartidas · " + fmtHoras(r.horas) +
      " · importe " + fmtMoney(r.amount) + " · cobrado " + fmtMoney(r.cobrado) +
      " · pendiente " + fmtMoney(r.pendiente) + pendienteDetailText(r));
    lines.push("Cancelaciones: " + r.cancelaciones + " · Asistencia " + fmtPct(r.asistenciaPct) +
      (r.materia ? " · Asignatura principal: " + r.materia : "") +
      (r.programadas ? " · " + r.programadas + " programadas" : ""));
    if (r.horario) lines.push("Horario habitual: " + r.horario);
    if (r.primeraClase) lines.push("Primera clase del periodo: " + fmtDate(r.primeraClase) +
      "; última: " + fmtDate(r.ultimaClase));
    buttons = editButtonHtml("students", r.studentId, "Abrir alumno");
  } else if (r.kind === "materia"){
    title = r.materia;
    lines.push(r.clases + " " + clasesWord(r.clases) + " impartidas · " + fmtHoras(r.horas) +
      " · importe " + fmtMoney(r.amount) +
      (r.sinPrecioClases ? " · " + sinPrecioText(r.sinPrecioClases) : ""));
    lines.push("Alumnos: " + r.alumnosCount + " · Cancelaciones: " + r.cancelaciones +
      " · Asistencia " + fmtPct(r.asistenciaPct) +
      (r.programadas ? " · " + r.programadas + " programadas" : ""));
    /* Una asignatura no tiene ficha propia que abrir: la fila ya
       muestra su resumen completo del periodo. */
  } else if (r.kind === "cancelacion"){
    title = r.alumno;
    lines.push((r.date ? fmtDate(r.date) : "Sin fecha") + (r.time ? " · " + r.time : "") +
      " · " + r.materia);
    lines.push(r.status + (r.origen === "previa"
      ? " (la fecha es la de la clase que la señala)" : ""));
    buttons = editButtonHtml("lessons", r.lessonId,
      r.origen === "estado" ? "Abrir clase" : "Abrir clase que la señala");
    if (r.registradaLessonId && r.registradaLessonId !== r.lessonId)
      buttons += editButtonHtml("lessons", r.registradaLessonId, "Abrir cancelada registrada");
  } else {
    title = r.alumno;
    lines.push((r.date ? fmtDate(r.date) : "Sin fecha válida") + (r.time ? " · " + r.time : "") +
      " · " + r.materia);
    lines.push((r.status || "Sin estado") + " · " +
      (r.minutes > 0 ? r.minutes + " min" : "sin duración") +
      " · " + fmtMoney(r.amount) + " · " + cobroText(r) +
      (r.prevCancelled ? " · clase anterior cancelada señalada" : ""));
    buttons = editButtonHtml("lessons", r.lessonId, "Abrir clase");
  }
  return "<article class=\"clases-inf-detail-row\"><div class=\"clases-inf-detail-main\">" +
    (titleHtml || "<b>" + esc(title) + "</b>") +
    lines.map(function(l){ return "<small>" + esc(l) + "</small>"; }).join("") +
    "</div>" + (buttons ? "<div class=\"clases-inf-detail-btns\">" + buttons + "</div>" : "") +
    "</article>";
}
function detailFooterText(d){
  var s = d.sums;
  switch (d.key){
    case "horas":
      return "Suma de la lista: " + fmtHoras(s.horas) + " en " + s.count + " clases impartidas.";
    case "duracionMedia":
      return s.count
        ? "Suma de la lista: " + fmtNum(s.minutos, 0) + " min ÷ " + s.count + " clases con duración = " + fmtDetailValue(d) + " de media."
        : "Sin clases con duración registrada en este periodo.";
    case "cobrado": case "importeTotal": case "pendienteCobro":
      return "Suma de la lista: " + fmtMoney(s.importe) + " en " + s.count + " " + clasesWord(s.count) + ".";
    case "importeMedio":
      return s.count
        ? "Base de la lista: " + fmtMoney(s.importe) + " ÷ " + s.count + " clases impartidas = " + fmtDetailValue(d) + " por clase."
        : "Sin clases impartidas en este periodo.";
    case "precioHora":
      return s.minutos > 0
        ? "Base de la lista: " + fmtMoney(s.importe) + " ÷ " + fmtHoras(s.horas) + " = " + fmtDetailValue(d) + " por hora."
        : "Sin horas impartidas en este periodo.";
    case "asistencia": case "tasaCancelacion":
      return "Base de la lista: " + d.base.impartidas + " clases impartidas + " +
        d.base.cancelaciones + " cancelaciones = " + s.count + " registros.";
    case "alumnos":
      return "Total de la lista: " + s.count + " alumnos · " + s.clases +
        " clases contadas por alumno · importe " + fmtMoney(s.importe) + ".";
    case "materias":
      return "Total de la lista: " + s.count + " asignaturas · " + s.clases +
        " clases impartidas · importe " + fmtMoney(s.importe) + ".";
    case "mediaSemanaClases": case "mediaMesClases": case "mediaMesImporte":
      return "Base de la lista: " + s.clases + " clases impartidas · importe " + fmtMoney(s.importe) +
        " · " + fmtHoras(s.horas) + ", repartido entre " + d.base.unidades + " unidades del periodo.";
    default:
      if (d.key && d.key.indexOf("media:") === 0 && d.base.media){
        var m = d.base.media;
        return "Totales de la lista: " + s.clases + " clases impartidas · " + fmtHoras(s.horas) +
          " · importe " + fmtMoney(s.importe) + " · cobrado " + fmtMoney(s.cobrado) +
          " · " + s.cancelaciones + " cancelaciones. Medias: " + fmtNum(m.clases, 2) + " clases, " +
          fmtNum(m.horas, 2) + " h, " + fmtMoney(m.importe) + " de importe, " + fmtMoney(m.cobrado) +
          " cobrado y " + fmtNum(m.cancelaciones, 2) + " cancelaciones " + m.label.toLowerCase() + ".";
      }
      return "Total de la lista: " + s.count + " " + (s.count === 1 ? "registro" : "registros") + ".";
  }
}
function detailHtml(model){
  var d = reportDetail(reportData.lessons, {
    period: reportState.period,
    students: reportData.students,
    attendance: reportData.attendance
  }, reportState.detail);
  var list = d.records.length
    ? "<div class=\"clases-inf-detail-list\">" +
      d.records.slice(0, reportState.detailShown).map(detailRecordHtml).join("") + "</div>" +
      reportMoreHtml("detail", reportState.detailShown, d.records.length, "registros")
    : "<p class=\"clases-inf-warn\">Sin registros en este periodo.</p>";
  return "<section class=\"card clases-inf-section clases-inf-detail\">" +
    "<button type=\"button\" class=\"btn secondary clases-inf-back clases-inf-detail-back\" data-ci-detail-back>← Volver al resumen</button>" +
    "<h3>" + esc(d.title) + ": " + esc(fmtDetailValue(d)) + "</h3>" +
    "<p class=\"clases-inf-note\">" + esc(model.period.label) + ": del " + esc(fmtDate(model.period.start)) +
    " al " + esc(fmtDate(model.period.end)) + " (" + model.period.days + " días). " + esc(d.note) + "</p>" +
    list +
    "<p class=\"clases-inf-detail-foot\"><b>" + esc(detailFooterText(d)) + "</b></p>" +
    "<button type=\"button\" class=\"btn secondary clases-inf-back clases-inf-detail-back\" data-ci-detail-back>← Volver al resumen</button>" +
    "</section>";
}
function openDetail(key){
  if (!key) return;
  try {
    reportState.detailScrollY = (typeof window !== "undefined" && typeof window.scrollY === "number")
      ? window.scrollY : null;
  } catch (e) { reportState.detailScrollY = null; }
  reportState.detail = key;
  reportState.detailShown = REPORT_DETAIL_PAGE_SIZE;
  renderReport();
  try {
    if (reportRootEl && reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
}
function closeDetail(){
  reportState.detail = null;
  renderReport();
  var y = reportState.detailScrollY;
  reportState.detailScrollY = null;
  try {
    if (y != null && typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, y);
    else if (reportRootEl && reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
}

/* Lista de clases de un alumno en el periodo del informe, abierta
   desde su información por alumno (comparativa, características o
   detalle de «Alumnos»). El resumen del pie usa las mismas
   definiciones que la fila por alumno que se tocó (studentClasses
   comparte acumuladores con classReport), así que cuadra con ella. */
function studentDetailHtml(model){
  var d = studentClasses(reportData.lessons, {
    period: reportState.period,
    students: reportData.students,
    attendance: reportData.attendance,
    student: reportState.studentDetail
  });
  var backLabel = reportState.detail
    ? "← Volver a la lista de alumnos" : "← Volver al informe por alumno";
  var back = "<button type=\"button\" class=\"btn secondary clases-inf-back clases-inf-detail-back\" data-ci-student-back>" +
    esc(backLabel) + "</button>";
  var rows = d.records.slice(0, reportState.studentShown).map(function(r){
    var lines = studentClassLines(r);
    var main = "<b>" + esc(r.date ? fmtDate(r.date) : "Sin fecha válida") +
      " · " + esc(r.materia) + "</b>" +
      lines.map(function(l){ return "<small>" + esc(l) + "</small>"; }).join("");
    var openable = r.lessonId && String(r.lessonId).indexOf(":") === -1;
    return "<article class=\"clases-inf-detail-row\">" + (openable
      ? "<button type=\"button\" class=\"clases-inf-student-row-btn\" data-edit=\"lessons:" +
        esc(r.lessonId) + "\" aria-label=\"Abrir clase de " + esc(d.student.name) + " del " +
        esc(r.date ? fmtDate(r.date) : "sin fecha") + "\">" + main +
        "<small>Abrir clase ›</small></button>"
      : "<div class=\"clases-inf-detail-main\">" + main + "</div>") + "</article>";
  }).join("");
  var abrirAlumno = editButtonHtml("students", d.student.id, "Abrir alumno");
  return "<section class=\"card clases-inf-section clases-inf-detail\">" + back +
    "<h3>Clases de " + esc(d.student.name) + "</h3>" +
    "<p class=\"clases-inf-note\">" + esc(model.period.label) + ": del " + esc(fmtDate(model.period.start)) +
    " al " + esc(fmtDate(model.period.end)) + " (" + model.period.days + " días). " +
    "Todas las clases de este alumno en el periodo, en orden cronológico, con su asistencia y estado: " +
    "asistidas, con estado «Pendiente de pago», programadas y canceladas. " +
    "Si una clase tiene varios alumnos, cuenta entera para cada uno. " +
    "Toca una clase para abrir su ficha. Al cambiar de periodo se vuelve al resumen.</p>" +
    (abrirAlumno ? "<div class=\"clases-inf-detail-btns\">" + abrirAlumno + "</div>" : "") +
    (d.records.length
      ? "<div class=\"clases-inf-detail-list\">" + rows + "</div>" +
        reportMoreHtml("student", reportState.studentShown, d.records.length, "clases")
      : "<p class=\"clases-inf-warn\">Sin clases de " + esc(d.student.name) +
        " en este periodo. Prueba con un periodo más amplio, por ejemplo «Todo».</p>") +
    "<p class=\"clases-inf-detail-foot\"><b>" + esc(studentClassesFooterText(d)) + "</b></p>" +
    back + "</section>";
}
function openStudentDetail(key){
  if (!key) return;
  try {
    reportState.studentDetailScrollY = (typeof window !== "undefined" && typeof window.scrollY === "number")
      ? window.scrollY : null;
  } catch (e) { reportState.studentDetailScrollY = null; }
  reportState.studentDetail = key;
  reportState.studentShown = REPORT_DETAIL_PAGE_SIZE;
  renderReport();
  try {
    if (reportRootEl && reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
}
function closeStudentDetail(){
  /* Volver a la vista por alumno de la que se vino: si el detalle de
     una cifra estaba abierto (p. ej. «Alumnos»), sigue abierto; el
     periodo elegido no se toca y se restaura el desplazamiento. */
  reportState.studentDetail = null;
  renderReport();
  var y = reportState.studentDetailScrollY;
  reportState.studentDetailScrollY = null;
  try {
    if (y != null && typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, y);
    else if (reportRootEl && reportRootEl.scrollIntoView) reportRootEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { /* el desplazamiento es solo una ayuda */ }
}

function renderReport(){
  if (!reportRootEl) return;
  injectReportStyles();
  reportRootEl.classList && reportRootEl.classList.add("clases-inf-root");
  if (!reportState.open){
    reportRootEl.innerHTML =
      "<section class=\"card\"><h3>📊 Informe de clases</h3>" +
      "<p class=\"clases-inf-note\">Comparativa por alumno y por asignatura, medias por semana, mes, trimestre, cuatrimestre, semestre y año, evolución y cancelaciones (incluida la clase anterior cancelada).</p>" +
      "<button type=\"button\" class=\"btn primary clases-inf-open-btn\" data-ci-open>Ver informe de clases</button>" +
      classListBlockHtml() + "</section>";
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
    esc(reportState.pdfStatus || "El PDF se genera en este dispositivo con el periodo elegido (datos y gráficos como imagen), con un máximo de 30 páginas: si el periodo diera más, te avisaré antes de generarlo y podrás elegir un periodo más corto o las primeras 30 páginas declaradas en el propio PDF. Nada se envía a ningún servidor; tú eliges dónde guardarlo o con quién compartirlo.") +
    "</p>" + classListBlockHtml() + "</div>";

  if (reportState.studentDetail && !model.empty){
    reportRootEl.innerHTML = head + studentDetailHtml(model);
    return;
  }
  if (reportState.detail && !model.empty){
    reportRootEl.innerHTML = head + detailHtml(model);
    return;
  }
  if (model.empty){
    reportState.detail = null;
    reportState.studentDetail = null;
    reportState.studentDetailScrollY = null;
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

  var stats = summaryStats(model).map(statHtml).join("");
  var warnings = reportWarnings(model, !!chartsApi()).map(function(w){
    return "<p class=\"clases-inf-warn\">" + esc(w) + "</p>";
  }).join("");

  var warnBtns = "";
  if (t.sinFecha) warnBtns += "<button type=\"button\" class=\"clases-inf-sub-btn\" data-ci-detail=\"sinFecha\">Ver clases sin fecha (" + t.sinFecha + ") ›</button> ";
  if (t.sinDuracion) warnBtns += "<button type=\"button\" class=\"clases-inf-sub-btn\" data-ci-detail=\"sinDuracion\">Ver clases sin duración (" + t.sinDuracion + ") ›</button>";
  var html = head +
    "<section class=\"card\"><h3>Resumen del periodo</h3>" +
    "<p class=\"clases-inf-note\">Toca una cifra para ver la lista de registros que la componen. Al cambiar de periodo se vuelve al resumen.</p>" +
    "<div class=\"clases-inf-stats\">" + stats + "</div>" + warnings +
    (warnBtns ? "<div class=\"clases-inf-sub-btns\">" + warnBtns + "</div>" : "") + "</section>";

  /* Medias por unidad de periodo */
  var mediasRows = model.medias.map(function(m){
    return "<tr><td><button type=\"button\" class=\"clases-inf-media-btn\" data-ci-detail=\"media:" + esc(m.id) +
      "\" aria-label=\"Ver registros de las medias " + esc(m.label.toLowerCase()) + "\">" +
      esc(m.label) + (m.extrapolada ? " *" : "") + " ›</button></td><td>" + fmtNum(m.clases, 2) + "</td><td>" +
      fmtNum(m.horas, 2) + "</td><td>" + esc(fmtMoney(m.importe)) + "</td><td>" + esc(fmtMoney(m.cobrado)) +
      "</td><td>" + fmtNum(m.cancelaciones, 2) + "</td></tr>";
  }).join("");
  html += "<section class=\"card clases-inf-section\"><h3>Medias por periodo</h3>" +
    "<div class=\"clases-inf-table-wrap\"><table class=\"clases-inf-table clases-inf-medias\"><thead><tr>" +
    "<th>Media</th><th>Clases</th><th>Horas</th><th>Importe</th><th>Cobrado</th><th>Canceladas</th></tr></thead><tbody>" +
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
      ? tableHtml(model.porAlumno, ALUMNO_COLS, reportState.sortAlumno, "alumno", true) +
        "<p class=\"clases-inf-note\">Toca el nombre de un alumno para ver la lista de sus clases en el periodo, con su asistencia y estado.</p>"
      : "<p class=\"clases-inf-note\">Sin alumnos en este periodo.</p>") +
    "</section>";
  if (model.porAlumno.length){
    html += "<section class=\"card clases-inf-section\"><h3>Características de cada alumno</h3>" +
      model.porAlumno.slice(0, reportState.alumnoCardsShown).map(alumnoDetailHtml).join("") +
      reportMoreHtml("alumno-cards", reportState.alumnoCardsShown, model.porAlumno.length, "alumnos") +
      "</section>";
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
  var cancStats = cancStatsItems(model).map(statHtml).join("");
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
function pdfTableBlock(headers, widths, rows, opts){
  /* rowFlags (opcional): filas destacadas al dibujar (p. ej. las
     clases canceladas del listado, fondo rosado). */
  return { type: "table", headers: headers, widths: widths, rows: rows,
    rowFlags: opts && Array.isArray(opts.rowFlags) ? opts.rowFlags : null,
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
      var flagsLeft = block.rowFlags ? block.rowFlags.slice() : null;
      while (rowsLeft.length){
        var contH = first ? 0 : 34;
        var fit = Math.floor((remaining - contH - block.headerHeight - 14) / block.rowHeight);
        if (fit < 1){
          if (!pageHasContent()) fit = 1; /* no debería pasar: una fila cabe en una página */
          else { newPage(); continue; }
        }
        var chunkRows = rowsLeft.splice(0, fit);
        var chunkFlags = flagsLeft ? flagsLeft.splice(0, fit) : null;
        place({ type: "table", headers: block.headers, widths: block.widths, rows: chunkRows,
          rowFlags: chunkFlags,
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
    pendienteDetailText(a));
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
   {generatedAt, chartsAvailable, maxPages}. Sin maxPages devuelve el
   plan completo; con maxPages (p. ej. PDF_MAX_PAGES=30) lo acota a
   esas primeras páginas y lo declara en la primera página del propio
   PDF (truncated/fullPageCount), para que nunca salga un PDF de 93
   páginas ni uno recortado en silencio. No modifica el modelo. */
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
      ["Media", "Clases", "Horas", "Importe", "Cobrado", "Canceladas"],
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
        ["Alumno", "Clases", "Horas", "Importe", "Cobrado", "Pendiente", "Sin precio", "Asist. %", "Canceladas", "Cl./sem.", "Cl./mes"],
        [200, 65, 65, 110, 110, 110, 85, 85, 70, 95, 105],
        model.porAlumno.map(function(a){
          return [a.name, fmtNum(a.clases, 0), fmtNum(a.horas, 2).replace(/,00$/, ""),
            fmtMoney(a.importe), fmtMoney(a.cobrado), fmtMoney(a.pendiente),
            fmtNum(a.sinPrecioClases, 0),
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
        ["Asignatura", "Clases", "Horas", "Importe", "Sin precio", "Alumnos", "Asist. %", "Canceladas", "Cl./sem.", "Cl./mes"],
        [240, 75, 75, 130, 90, 90, 105, 80, 105, 110],
        model.porMateria.map(function(m){
          return [m.name, fmtNum(m.clases, 0), fmtNum(m.horas, 2).replace(/,00$/, ""),
            fmtMoney(m.importe), fmtNum(m.sinPrecioClases, 0), fmtNum(m.alumnos, 0), fmtPct(m.asistenciaPct),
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
  var maxPages = Number.isSafeInteger(o.maxPages) && o.maxPages > 0 ? o.maxPages : null;
  var truncated = false, fullPageCount = pages.length, truncationNote = "";
  if (maxPages && pages.length > maxPages){
    truncated = true;
    truncationNote = "PDF acotado: el informe completo de este periodo supera el máximo de " +
      maxPages + " páginas por PDF, así que este archivo contiene solo las primeras " +
      maxPages + " páginas. Las cifras del resumen son las del periodo completo, pero el " +
      "detalle por alumno y por asignatura puede quedar incompleto. Para el informe " +
      "completo, elige un periodo más corto y vuelve a generar el PDF.";
    var declaredBlocks = [pdfHeadingBlock("Informe acotado a " + maxPages + " páginas"),
      pdfNoteBlock(truncationNote, true)].concat(blocks);
    pages = paginatePdfBlocks(declaredBlocks);
    fullPageCount = pages.length;
    pages = pages.slice(0, maxPages);
  }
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
    pageCount: pages.length,
    maxPages: maxPages || PDF_MAX_PAGES,
    truncated: truncated,
    fullPageCount: fullPageCount,
    truncationNote: truncationNote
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
      var flagged = !!(block.rowFlags && block.rowFlags[r]);
      if (flagged){ ctx.fillStyle = "#fdecea"; ctx.fillRect(x, rowTop, PDF_CONTENT_W, block.rowHeight); }
      else if (r % 2 === 1){ ctx.fillStyle = "#f3f5ef"; ctx.fillRect(x, rowTop, PDF_CONTENT_W, block.rowHeight); }
      ctx.font = flagged ? "bold 23px sans-serif" : "23px sans-serif";
      ctx.fillStyle = flagged ? "#8a3324" : "#1f2937";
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
   generatedAt, money, dateText, model, plan, allowTruncated}. Sin
   opts usa los datos y el periodo que se están viendo. Si el plan
   supera PDF_MAX_PAGES y no se pasa allowTruncated, lanza un error
   visible con la salida (periodo más corto); con allowTruncated
   genera solo las primeras páginas, declarado en el propio PDF.
   Devuelve Promise<{blob, name, pages, charts, chartsAvailable,
   failedCharts, plan, truncated, fullPageCount}>. */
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
  var plan = o.plan || reportPdfPlan(model, {
    generatedAt: generatedAt, chartsAvailable: chartsAvailable,
    maxPages: o.allowTruncated ? PDF_MAX_PAGES : null
  });
  if (plan.pageCount > PDF_MAX_PAGES)
    throw new Error("El informe es demasiado largo para un PDF (" + plan.pageCount +
      " páginas; el máximo es " + PDF_MAX_PAGES +
      "). Elige un periodo más corto e inténtalo de nuevo, o genera solo las primeras " +
      PDF_MAX_PAGES + " páginas declarándolo en el PDF.");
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
    failedCharts: failedCharts, plan: plan,
    truncated: !!plan.truncated, fullPageCount: plan.fullPageCount || plan.pageCount };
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
async function deliverReportPdf(result, shareTitle, retryLabel){
  var file = null;
  try { file = new File([result.blob], result.name, { type: "application/pdf" }); }
  catch (e) { file = null; }
  if (file && typeof navigator !== "undefined" && navigator.canShare && navigator.share){
    var can = false;
    try { can = navigator.canShare({ files: [file] }); } catch (e) { can = false; }
    if (can){
      try {
        await navigator.share({ files: [file], title: shareTitle || "Informe de clases" });
        return { message: "PDF listo: «" + result.name + "» (compartido o guardado según tu elección)." };
      } catch (error) {
        if (error && error.name === "AbortError")
          return { cancelled: true, message: "Compartir cancelado; no se ha guardado nada. Pulsa «" + (retryLabel || "Descargar/compartir PDF") + "» para intentarlo de nuevo." };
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
  if (reportState.pdfBusy || reportState.listPdfBusy){
    setPdfStatus("Ya se está generando un PDF de clases; espera a que termine.", false);
    toast("Ya se está generando un PDF de clases; espera a que termine.");
    return;
  }
  /* Declaración ANTES de generar (auditoría 4, E-2): se planifica
     primero y, si el periodo daría más de PDF_MAX_PAGES páginas, se
     avisa con el número exacto y se ofrece generar solo las primeras
     páginas (declarado dentro del PDF) o cancelar y elegir un
     periodo más corto. Nunca un PDF gigante ni recortado en silencio.
     Requiere reportDeps.confirm (confirmDialog de app.js). */
  var preModel = null, prePlan = null, allowTruncated = false;
  try {
    preModel = classReport(reportData.lessons, {
      period: reportState.period,
      students: reportData.students,
      attendance: reportData.attendance
    });
    var generatedAt = new Date().toLocaleString("es-ES", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
    prePlan = reportPdfPlan(preModel, {
      generatedAt: generatedAt, chartsAvailable: !!chartsApi()
    });
    if (prePlan.pageCount > PDF_MAX_PAGES){
      var longMsg = "El informe de este periodo daría un PDF de " + prePlan.pageCount +
        " páginas y el máximo prudente es " + PDF_MAX_PAGES +
        ". Puedes generar solo las primeras " + PDF_MAX_PAGES +
        " páginas (quedará declarado en la primera página del PDF y el detalle puede quedar incompleto) " +
        "o cancelar y elegir un periodo más corto para el informe completo.";
      setPdfStatus(longMsg, true);
      toast(longMsg);
      if (typeof reportDeps.confirm !== "function"){
        setPdfStatus(longMsg + " No se ha generado ningún PDF: elige un periodo más corto.", true);
        return;
      }
      var acceptTruncated = await reportDeps.confirm(longMsg,
        "Informe demasiado largo para un PDF",
        "Generar primeras " + PDF_MAX_PAGES + " páginas");
      if (!acceptTruncated){
        var cancelledMsg = "No se ha generado ningún PDF. Elige un periodo más corto para el informe completo.";
        setPdfStatus(cancelledMsg, false);
        toast(cancelledMsg);
        return;
      }
      allowTruncated = true;
      prePlan = reportPdfPlan(preModel, {
        generatedAt: generatedAt, chartsAvailable: !!chartsApi(), maxPages: PDF_MAX_PAGES
      });
    }
  } catch (error) {
    var planMsg = "No se ha podido preparar el PDF del informe: " +
      ((error && error.message) || "error desconocido") + ". No se ha generado ningún PDF.";
    setPdfStatus(planMsg, true);
    toast(planMsg);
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
    var result = await buildReportPdf({
      model: preModel, plan: prePlan, allowTruncated: allowTruncated
    });
    var delivered = await deliverReportPdf(result);
    var message = delivered.message;
    if (!delivered.cancelled && result.truncated)
      message += " Ojo: es un PDF acotado a las primeras " + result.pages +
        " páginas de " + result.fullPageCount +
        ", declarado en su primera página; para el informe completo elige un periodo más corto.";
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

/* =====================================================================
   PDF listado de clases (petición de Josemi): TODAS las clases del
   periodo elegido, dadas y canceladas, en orden cronológico, con
   fecha, horario, alumno, asignatura, duración, estado, pagado sí/no
   y precio, y recuento total al final. Apartado de alumno: cada
   alumno uno a uno Y «Todos los alumnos» (por defecto), combinable
   con cada periodo. Con todos juntos hay además subtotales por
   alumno; una clase con varios alumnos cuenta entera para cada uno
   en su subtotal y una sola vez en el total general (declarado en el
   propio PDF). Mismas definiciones que el informe: dada/impartida =
   «Asistió» o «Pendiente de pago»; cobrado = «Asistió» con Cobrado
   «Sí»; pendiente de cobro solo con importe > 0; sin precio aparte;
   asignatura canónica («Lengua y Literatura» = «Lengua y Literatura
   Castellana») solo al mostrar, sin reescribir registros. Las
   canceladas del listado son las clases registradas con estado
   «Cancelada» (la marca de clase anterior cancelada no crea una fila:
   no es una clase registrada). Periodos naturales declarados con sus
   fechas en pantalla y en el PDF, incluida la parte futura del
   periodo para que las programadas aparezcan. Mismo generador
   canvas→PDF que el informe (rasterizado, declarado), mismo aviso
   previo de exportación en claro y misma entrega compartir/descargar.
   ===================================================================== */

var CLASS_LIST_PERIODS = [
  { id: "semana", label: "Semana" },
  { id: "2semanas", label: "Dos semanas" },
  { id: "mes", label: "Un mes" },
  { id: "3meses", label: "Tres meses" },
  { id: "4meses", label: "Cuatro meses" },
  { id: "6meses", label: "Seis meses" },
  { id: "curso", label: "Curso escolar (septiembre–junio)" }
];

function lastDayOfMonthIso(year, month){ /* month 1-12 */
  return year + "-" + pad2(month) + "-" + pad2(new Date(year, month, 0).getDate());
}
function addMonthsToYearMonth(year, month, delta){
  var total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/* classListRange(periodId, today): rango [start, end] inclusivo y su
   definición en palabras. Semana/dos semanas: semanas naturales de
   lunes a domingo (la que contiene hoy; dos semanas = la anterior y
   la actual). Mes/tres/cuatro/seis meses: meses naturales, desde el
   día 1 del primer mes hasta el último día del mes actual. Curso
   escolar: del 1 de septiembre al 30 de junio que contiene hoy; en
   julio/agosto, el último curso completo (septiembre anterior a
   junio de este año). */
function classListRange(periodId, today){
  var end0 = validDateIso(today) || todayIso();
  var year = +end0.slice(0, 4), month = +end0.slice(5, 7);
  var start, end, label, description, id = periodId;
  if (id === "semana"){
    start = mondayOfIso(end0); end = addDaysIso(start, 6);
    label = "Semana";
    description = "semana natural de lunes a domingo que contiene hoy";
  } else if (id === "2semanas"){
    end = addDaysIso(mondayOfIso(end0), 6); start = addDaysIso(end, -13);
    label = "Dos semanas";
    description = "dos semanas naturales de lunes a domingo: la semana pasada y la actual";
  } else if (id === "3meses" || id === "4meses" || id === "6meses"){
    var n = id === "3meses" ? 3 : (id === "4meses" ? 4 : 6);
    var first = addMonthsToYearMonth(year, month, -(n - 1));
    start = first.year + "-" + pad2(first.month) + "-01";
    end = lastDayOfMonthIso(year, month);
    label = n === 3 ? "Tres meses" : (n === 4 ? "Cuatro meses" : "Seis meses");
    description = n + " meses naturales: desde el día 1 de hace " + (n - 1) +
      " meses hasta el último día del mes actual";
  } else if (id === "curso"){
    label = "Curso escolar (septiembre–junio)";
    if (month >= 9){ start = year + "-09-01"; end = (year + 1) + "-06-30";
      description = "curso escolar en curso, del 1 de septiembre al 30 de junio"; }
    else if (month <= 6){ start = (year - 1) + "-09-01"; end = year + "-06-30";
      description = "curso escolar en curso, del 1 de septiembre al 30 de junio"; }
    else { start = (year - 1) + "-09-01"; end = year + "-06-30";
      description = "último curso escolar completo (en julio y agosto no hay curso en marcha), del 1 de septiembre al 30 de junio"; }
  } else {
    id = "mes";
    start = year + "-" + pad2(month) + "-01";
    end = lastDayOfMonthIso(year, month);
    label = "Un mes";
    description = "mes natural actual, del día 1 al último día del mes";
  }
  return { id: id, label: label, description: description,
    start: start, end: end, days: diffDaysIso(start, end) + 1 };
}

/* Alumnos elegibles en el apartado de alumno: los de la ficha y los
   que aparecen en clases sin ficha, sin duplicar. Cada opción lleva
   su clave («id:…» o «name:…», como alumnoKey) para el selector. */
function classListStudents(lessons, students){
  var list = Array.isArray(students) ? students : [];
  var index = studentIndex(list);
  var seen = {}, out = [];
  list.forEach(function(s){
    if (!s) return;
    var name = String(s.title || "").trim();
    if (!name) return;
    var key = s.id != null && String(s.id) !== "" ? "id:" + String(s.id)
      : "name:" + name.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push({ key: key, id: s.id == null ? "" : String(s.id), name: name });
  });
  (Array.isArray(lessons) ? lessons : []).forEach(function(l){
    lessonStudentsWithIndex(l, index).forEach(function(a){
      var key = alumnoKey(a);
      if (seen[key]) return;
      seen[key] = true;
      out.push({ key: key, id: String(a.id || ""), name: a.name });
    });
  });
  out.sort(function(a, b){ return a.name.localeCompare(b.name); });
  return out;
}

/* Selección de alumno aceptada: «todos»/«»/null (Todos los alumnos),
   la clave del selector («id:…»/«name:…»), un id de alumno a secas
   (p. ej. el valor del selector de recibo de app.js), un nombre o
   {id, name}. Devuelve {mode, key, id, name, label}. */
function resolveClassListStudent(selection, lessons, students){
  var options = classListStudents(lessons, students);
  var todos = { mode: "todos", key: "todos", id: "", name: "", label: "Todos los alumnos" };
  if (selection == null || selection === "" || selection === "todos" ||
      selection === "__todos__") return todos;
  var wantedKey = "", wantedId = "", wantedName = "";
  if (typeof selection === "object"){
    wantedId = selection.id == null ? "" : String(selection.id);
    wantedName = String(selection.name || selection.title || "").trim();
    if (selection.key) wantedKey = String(selection.key);
  } else {
    var s = String(selection).trim();
    if (s.indexOf("id:") === 0 || s.indexOf("name:") === 0) wantedKey = s;
    else { wantedId = s; wantedName = s; }
  }
  for (var i = 0; i < options.length; i++){
    var o = options[i];
    if ((wantedKey && o.key === wantedKey) ||
        (wantedId && o.id && o.id === wantedId) ||
        (wantedName && o.name.toLowerCase() === wantedName.toLowerCase())){
      return { mode: "alumno", key: o.key, id: o.id, name: o.name, label: o.name };
    }
  }
  /* Alumno pedido que ya no existe: se respeta como filtro (listado
     vacío declarado), nunca se sustituye en silencio por todos. */
  var fallbackName = wantedName || wantedId || wantedKey;
  return { mode: "alumno", key: wantedKey || ("name:" + fallbackName.toLowerCase()),
    id: wantedId, name: fallbackName, label: fallbackName };
}

function classListRow(lesson, normalized){
  var l = normalized;
  var rawTime = /^\d{2}:\d{2}/.test(String((lesson || {}).time || ""))
    ? String(lesson.time).slice(0, 5) : "";
  return {
    id: l.id,
    date: l.date,
    time: rawTime,
    alumnos: l.alumnos.map(function(a){ return a.name; }),
    alumnoKeys: l.alumnos.map(alumnoKey),
    alumno: l.alumnos.map(function(a){ return a.name; }).join(", "),
    subject: l.subject,
    status: l.status || "Sin estado",
    minutes: l.minutes,
    paid: l.paid === "Sí" ? "Sí" : "No",
    paidRaw: l.paid,
    amount: round2(l.amount),
    impartida: isImpartida(l.status),
    cancelada: l.status === "Cancelada",
    programada: l.status === "Programada",
    prevCancelled: l.prevCancelled
  };
}
function classListTotals(rows){
  var t = {
    total: rows.length, dadas: 0, asistidas: 0, pendientesPagoEstado: 0,
    canceladas: 0, programadas: 0, otrosEstados: 0,
    minutosDadas: 0, horasDadas: 0, cobrado: 0, pendiente: 0,
    pendienteClases: 0, sinPrecioClases: 0,
    importeDadas: 0, sumaPrecios: 0, compartidas: 0
  };
  rows.forEach(function(r){
    t.sumaPrecios += r.amount;
    if (r.alumnos.length > 1) t.compartidas++;
    if (r.cancelada) t.canceladas++;
    else if (r.programada) t.programadas++;
    if (!r.impartida){
      if (!r.cancelada && !r.programada) t.otrosEstados++;
      return;
    }
    t.dadas++;
    if (r.status === "Asistió") t.asistidas++;
    else if (r.status === "Pendiente de pago") t.pendientesPagoEstado++;
    t.minutosDadas += r.minutes;
    t.importeDadas += r.amount;
    if (r.status === "Asistió" && r.paid === "Sí") t.cobrado += r.amount;
    if (r.paid !== "Sí"){
      if (r.amount > 0){ t.pendiente += r.amount; t.pendienteClases++; }
      else t.sinPrecioClases++;
    }
  });
  t.horasDadas = round2(t.minutosDadas / 60);
  t.cobrado = round2(t.cobrado);
  t.pendiente = round2(t.pendiente);
  t.importeDadas = round2(t.importeDadas);
  t.sumaPrecios = round2(t.sumaPrecios);
  return t;
}

/* classListReport(lessons, opts): modelo puro del listado.
   opts: {period, today, students, student}. No modifica los datos. */
function classListReport(lessons, opts){
  var o = opts || {};
  var students = Array.isArray(o.students) ? o.students : [];
  var all = Array.isArray(lessons) ? lessons : [];
  var range = classListRange(o.period || "mes", o.today);
  var selection = resolveClassListStudent(o.student, all, students);
  var index = studentIndex(students);
  var rowsAll = all.map(function(l){
    return classListRow(l, normalizeLesson(l, students, index));
  });
  function matchesStudent(r){
    return selection.mode === "todos" || r.alumnoKeys.indexOf(selection.key) !== -1;
  }
  function chronological(a, b){
    var ka = (a.date || "9999-99-99") + "T" + (a.time || "99:99");
    var kb = (b.date || "9999-99-99") + "T" + (b.time || "99:99");
    if (ka !== kb) return ka < kb ? -1 : 1;
    var byAlumno = a.alumno.localeCompare(b.alumno);
    if (byAlumno) return byAlumno;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }
  var rows = rowsAll.filter(function(r){
    return r.date && r.date >= range.start && r.date <= range.end && matchesStudent(r);
  }).sort(chronological);
  /* Sin fecha válida: fuera de todo periodo, declaradas aparte al
     final (con el mismo filtro de alumno), nunca en silencio. */
  var sinFecha = rowsAll.filter(function(r){ return !r.date && matchesStudent(r); })
    .sort(chronological);
  var porAlumno = [];
  if (selection.mode === "todos"){
    var byKey = {};
    rows.forEach(function(r){
      r.alumnos.forEach(function(name, i){
        var key = r.alumnoKeys[i];
        if (!byKey[key]) byKey[key] = { key: key, name: name, rows: [] };
        byKey[key].rows.push(r);
      });
    });
    porAlumno = Object.keys(byKey).map(function(k){
      var entry = byKey[k];
      return { key: entry.key, name: entry.name, totals: classListTotals(entry.rows) };
    }).sort(function(a, b){ return a.name.localeCompare(b.name); });
  }
  return {
    period: range,
    student: selection,
    rows: rows,
    sinFecha: sinFecha,
    totals: classListTotals(rows),
    porAlumno: porAlumno,
    empty: rows.length === 0,
    hasLessons: rowsAll.some(function(r){ return !!r.date; })
  };
}

/* studentClasses(lessons, opts): lista de clases de UN alumno con su
   asistencia/estado, conectada con su información por alumno.
   opts: {student, period, today, start, end, all, students,
   attendance}. «student» acepta lo mismo que el selector del
   listado (clave «id:…»/«name:…», id, nombre o {id, name}).
   Sin «all», el periodo es el del informe (reportRange, o start/end
   si vienen válidos) y las clases sin fecha quedan fuera, contadas
   en summary.sinFecha y declaradas. Con all:true (vista de
   asistencia, que no tiene periodo) van todas sus clases, las sin
   fecha al final y fuera de los totales, también declarado.
   El resumen usa los MISMOS acumuladores y definiciones que
   classReport (newAcc/accAddLesson, cobrado = «Asistió» + Cobrado
   «Sí», pendiente solo con importe > 0, sin precio aparte,
   cancelaciones sin duplicar de cancellationEvents, asignatura
   canónica): por eso cuadra con la fila por alumno del informe.
   Una clase compartida aparece entera en la lista de cada alumno.
   Cada registro lleva fecha, hora, asignatura canónica, duración,
   estado, pagado, precio y lista pasada (Presente/Ausente/"").
   No modifica los datos recibidos. */
function studentClasses(lessons, opts){
  var o = opts || {};
  var students = Array.isArray(o.students) ? o.students : [];
  var all = Array.isArray(lessons) ? lessons : [];
  var attendance = Array.isArray(o.attendance) ? o.attendance : [];
  var selection = resolveClassListStudent(o.student, all, students);
  var allPeriod = !!o.all;
  var range = null;
  if (!allPeriod){
    range = reportRange(o.period || "mes", o.today, all);
    if (validDateIso(o.start) && validDateIso(o.end) && o.start <= o.end){
      range = { id: "libre", label: "Periodo elegido", start: String(o.start).slice(0, 10),
        end: String(o.end).slice(0, 10), days: diffDaysIso(o.start, o.end) + 1 };
    }
  }
  var index = studentIndex(students);
  var norm = all.map(function(l){ return normalizeLesson(l, students, index); });
  var lessonIds = {};
  norm.forEach(function(l){ if (l.id) lessonIds[l.id] = true; });

  function recordMatchesStudent(r){
    if (selection.mode !== "alumno") return false;
    var rKey = String(r.studentId || "") !== ""
      ? "id:" + String(r.studentId)
      : "name:" + String(r.studentName || "").trim().toLowerCase();
    if (rKey === selection.key) return true;
    /* Mismo alumno aunque el registro guarde solo el nombre (o un id
       cuya ficha ya no existe) y la clase lo resuelva por la otra vía. */
    return String(r.studentName || "").trim().toLowerCase() ===
      String(selection.name || "").trim().toLowerCase() && !!selection.name;
  }
  var listaByLesson = {}, listaPresentes = 0, listaAusentes = 0, listaSinClase = 0;
  attendance.forEach(function(r){
    if (!r || (r.status !== "Presente" && r.status !== "Ausente")) return;
    if (!recordMatchesStudent(r)) return;
    var d = validDateIso(r.date);
    if (range && (!d || d < range.start || d > range.end)) return;
    if (r.status === "Presente") listaPresentes++; else listaAusentes++;
    if (r.lessonId && lessonIds[String(r.lessonId)])
      listaByLesson[String(r.lessonId)] = r.status;
    else listaSinClase++;
  });

  var acc = newAcc(selection.name || "Alumno");
  students.forEach(function(s){
    if (!s) return;
    var key = s.id != null && String(s.id) !== ""
      ? "id:" + String(s.id)
      : "name:" + String(s.title || "").trim().toLowerCase();
    if (key === selection.key) acc.horario = String(s.schedule || "").trim();
  });
  var records = [], sinFecha = 0;
  if (selection.mode === "alumno") norm.forEach(function(l, i){
    var mine = l.alumnos.some(function(a){ return alumnoKey(a) === selection.key; });
    if (!mine) return;
    if (!l.date){
      sinFecha++;
      if (!allPeriod) return;
    } else if (range && (l.date < range.start || l.date > range.end)) return;
    if (l.date){
      accAddLesson(acc, l);
      if (isImpartida(l.status))
        acc.materiasCount[l.subject] = (acc.materiasCount[l.subject] || 0) + 1;
    }
    var rawTime = /^\d{2}:\d{2}/.test(String((all[i] || {}).time || ""))
      ? String(all[i].time).slice(0, 5) : "";
    records.push({
      kind: "clase", lessonId: l.id, studentId: selection.id,
      studentKey: selection.key,
      alumno: l.alumnos.map(function(a){ return a.name; }).join(", "),
      alumnos: l.alumnos.map(function(a){ return a.name; }),
      compartida: l.alumnos.length > 1,
      materia: l.subject, date: l.date, time: rawTime, status: l.status,
      paid: l.paid, minutes: l.minutes, amount: round2(l.amount),
      impartida: isImpartida(l.status),
      asistida: l.status === "Asistió",
      programada: l.status === "Programada",
      cancelada: l.status === "Cancelada",
      cobrado: (l.status === "Asistió" && l.paid === "Sí") ? round2(l.amount) : 0,
      pendiente: (isImpartida(l.status) && l.paid !== "Sí" && l.amount > 0) ? round2(l.amount) : 0,
      sinPrecio: isImpartida(l.status) && l.paid !== "Sí" && !(l.amount > 0),
      asistenciaLista: listaByLesson[l.id] || "",
      prevCancelled: l.prevCancelled
    });
  });
  if (selection.mode === "alumno"){
    cancellationEvents(all, students, norm).events.forEach(function(e){
      if (e.alumnoKey !== selection.key) return;
      if (range && (e.date < range.start || e.date > range.end)) return;
      acc.cancelaciones++;
      if (e.origen === "estado") acc.canceladasRegistradas++; else acc.previas++;
    });
  }
  acc.listaPresentes = listaPresentes;
  acc.listaAusentes = listaAusentes;
  records.sort(function(a, b){
    var ka = (a.date || "9999-99-99") + "T" + (a.time || "99:99");
    var kb = (b.date || "9999-99-99") + "T" + (b.time || "99:99");
    if (ka !== kb) return ka < kb ? -1 : 1;
    return String(a.lessonId).localeCompare(String(b.lessonId));
  });
  var summary = accFinish(acc, range ? range.days : 365);
  summary.key = selection.key;
  summary.studentId = selection.id;
  summary.totalRegistradas = records.filter(function(r){ return !!r.date; }).length;
  summary.sinFecha = sinFecha;
  summary.listaSinClase = listaSinClase;
  return {
    student: selection,
    period: range,
    all: allPeriod,
    records: records,
    summary: summary,
    empty: records.length === 0,
    note: selection.mode !== "alumno"
      ? "Elige un alumno concreto para ver la lista de sus clases."
      : (allPeriod
        ? "Todas las clases registradas de este alumno, en orden cronológico (esta vista no tiene periodo)."
        : "Clases de este alumno en el periodo elegido, en orden cronológico.")
  };
}

var CLASS_LIST_HOW_TEXT = "Cómo se calcula: dada = estado «Asistió» o «Pendiente de pago»; " +
  "cobrado = «Asistió» con Cobrado «Sí»; pendiente de cobro = dada sin cobrar y con importe mayor que 0; " +
  "una dada sin cobrar y sin precio se declara aparte como «sin precio» y no cuenta como pendiente. " +
  "«Pagado» refleja el campo Cobrado de cada clase (Sí solo si consta «Sí»; en blanco cuenta como No). " +
  "Las canceladas son las clases registradas con estado «Cancelada», sombreadas en rosa y con ✕; " +
  "la marca de clase anterior cancelada no crea una fila porque no es una clase registrada. " +
  "«Importe de las clases dadas» suma solo las dadas; «suma de precios del listado» suma el precio de " +
  "todas las filas, también canceladas y programadas. «Lengua y Literatura» se muestra como " +
  "«Lengua y Literatura Castellana» sin cambiar tus registros. Un nombre muy largo puede abreviarse con …. " +
  "El texto y las tablas van rasterizados como imagen dentro del PDF (no es texto seleccionable), " +
  "generado en este dispositivo: nada se envía a ningún servidor.";

function shortListDate(iso){
  return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(2, 4) : "Sin fecha";
}
function classListTableRows(rows){
  return rows.map(function(r){
    return [
      shortListDate(r.date),
      r.time || "—",
      r.alumno,
      r.subject,
      r.minutes > 0 ? fmtNum(r.minutes, 0) + " min" : "—",
      (r.cancelada ? "✕ " : "") + r.status,
      r.paid,
      fmtMoney(r.amount)
    ];
  });
}
var CLASS_LIST_HEADERS = ["Fecha", "Hora", "Alumno", "Asignatura", "Duración", "Estado", "Pagado", "Precio"];
var CLASS_LIST_WIDTHS = [105, 70, 245, 245, 90, 175, 85, 85]; /* suma 1100 */

function classListTotalsLines(model){
  var t = model.totals;
  var lines = [
    "Clases en el listado: " + t.total + " · Dadas: " + t.dadas +
      " (" + t.asistidas + " asistidas y " + t.pendientesPagoEstado +
      " con estado «Pendiente de pago») · Canceladas: " + t.canceladas +
      " · Programadas: " + t.programadas +
      (t.otrosEstados ? " · Otros estados: " + t.otrosEstados : ""),
    "Horas de clases dadas: " + fmtHoras(t.horasDadas) +
      " (" + fmtNum(t.minutosDadas, 0) + " min)",
    "Cobrado: " + fmtMoney(t.cobrado) + " · Pendiente de cobro: " +
      fmtMoney(t.pendiente) + " (" + t.pendienteClases + " " +
      clasesWord(t.pendienteClases) + " por cobrar)" +
      (t.sinPrecioClases ? " · " + sinPrecioText(t.sinPrecioClases) +
        " dadas y sin cobrar (no cuentan como pendiente)" : ""),
    "Importe de las clases dadas: " + fmtMoney(t.importeDadas) +
      " · Suma de precios de todo el listado (también canceladas y programadas): " +
      fmtMoney(t.sumaPrecios)
  ];
  if (model.sinFecha.length)
    lines.push("Además hay " + model.sinFecha.length + " " +
      clasesWord(model.sinFecha.length) + " sin fecha válida, listadas aparte al final: " +
      "no entran en estos totales ni en ningún periodo hasta que tengan fecha.");
  return lines;
}

/* classListPdfPlan(model, opts): plan puro de páginas del PDF del
   listado, con el mismo formato que reportPdfPlan para reutilizar el
   dibujo canvas y el generador MiDiaPDF. opts: {generatedAt}. */
function classListPdfPlan(model, opts){
  var o = opts || {};
  var t = model.totals;
  var blocks = [];
  blocks.push(pdfNoteBlock("Periodo: " + model.period.label + " (" +
    model.period.description + "), del " + fmtDate(model.period.start) +
    " al " + fmtDate(model.period.end) + ". Alumno: " + model.student.label +
    ". Todas las clases del periodo en orden cronológico, dadas y canceladas" +
    (model.student.mode === "todos" ? ", de todos los alumnos juntos." : ", solo de este alumno.")));
  if (model.empty){
    blocks.push(pdfHeadingBlock("Sin clases en este periodo"));
    blocks.push(pdfNoteBlock("No hay ninguna clase" +
      (model.student.mode === "alumno" ? " de " + model.student.label : "") +
      " entre el " + fmtDate(model.period.start) + " y el " +
      fmtDate(model.period.end) + " (" + model.period.label.toLowerCase() +
      "). Prueba con un periodo más amplio" +
      (model.student.mode === "alumno" ? " o con «Todos los alumnos»" : "") + "."));
  } else {
    blocks.push(pdfHeadingBlock("Listado de clases (" + t.total + ")"));
    blocks.push(pdfTableBlock(CLASS_LIST_HEADERS, CLASS_LIST_WIDTHS,
      classListTableRows(model.rows),
      { rowFlags: model.rows.map(function(r){ return r.cancelada; }) }));
  }
  blocks.push(pdfHeadingBlock("Recuento total"));
  blocks.push(pdfLinesBlock("", classListTotalsLines(model)));
  if (model.student.mode === "todos" && model.porAlumno.length > 1){
    blocks.push(pdfHeadingBlock("Subtotales por alumno"));
    blocks.push(pdfTableBlock(
      ["Alumno", "Dadas", "Canceladas", "Program.", "Horas dadas", "Cobrado", "Pendiente", "Importe dadas"],
      [260, 85, 95, 105, 120, 145, 145, 145],
      model.porAlumno.map(function(a){
        var s = a.totals;
        return [a.name, fmtNum(s.dadas, 0), fmtNum(s.canceladas, 0),
          fmtNum(s.programadas, 0), fmtNum(s.horasDadas, 2).replace(/,00$/, ""),
          fmtMoney(s.cobrado), fmtMoney(s.pendiente), fmtMoney(s.importeDadas)];
      })));
    blocks.push(pdfNoteBlock("Cada subtotal cuenta las clases de ese alumno. " +
      (t.compartidas
        ? "Hay " + t.compartidas + " " + (t.compartidas === 1 ? "clase compartida" : "clases compartidas") +
          " con varios alumnos: cuenta entera para cada uno en su subtotal y una sola vez en el recuento " +
          "general, así que la suma de subtotales puede superar el total general."
        : "Sin clases compartidas en este periodo, la suma de subtotales coincide con el recuento general.")));
  }
  if (model.sinFecha.length){
    blocks.push(pdfHeadingBlock("Clases sin fecha válida (fuera del periodo)"));
    blocks.push(pdfNoteBlock("Estas " + model.sinFecha.length + " " +
      clasesWord(model.sinFecha.length) + " no tienen fecha válida: no entran en el periodo " +
      "ni en el recuento total. Ponles fecha para que cuenten.", true));
    blocks.push(pdfTableBlock(CLASS_LIST_HEADERS, CLASS_LIST_WIDTHS,
      classListTableRows(model.sinFecha),
      { rowFlags: model.sinFecha.map(function(r){ return r.cancelada; }) }));
  }
  blocks.push(pdfHeadingBlock("Cómo se calcula"));
  blocks.push(pdfNoteBlock(CLASS_LIST_HOW_TEXT.replace(/^Cómo se calcula: /, "")
    .replace(/^./, function(c){ return c.toUpperCase(); })));
  var pages = paginatePdfBlocks(blocks);
  var slug = model.student.mode === "todos" ? "todos-los-alumnos"
    : model.student.label.toLowerCase().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "").slice(0, 40) || "alumno";
  var base = "listado-clases-" + model.period.id + "-" + slug + "-" +
    model.period.start + "--" + model.period.end;
  return {
    title: "Mi Todo — Listado de clases",
    periodLabel: model.period.label + " · " + model.student.label,
    periodStart: model.period.start,
    periodEnd: model.period.end,
    periodDays: model.period.days,
    studentLabel: model.student.label,
    generatedAt: o.generatedAt || "",
    empty: !!model.empty,
    rowCount: model.rows.length,
    maxPages: PDF_MAX_PAGES,
    fileName: base + ".pdf",
    baseName: base,
    usableHeight: PDF_USABLE_H,
    pages: pages,
    pageCount: pages.length
  };
}

/* buildClassListPdf(opts): genera el PDF del listado en el
   dispositivo. opts opcional: {lessons, students, period, student,
   today, generatedAt, money, dateText}. «student» acepta «todos», la
   clave del selector, un id de alumno (selector de recibo de app.js)
   o un nombre. Sin opts usa la selección de la vista. */
async function buildClassListPdf(opts){
  var o = opts || {};
  if (o.money) reportDeps.money = o.money;
  if (o.dateText) reportDeps.dateText = o.dateText;
  var model = o.model || classListReport(
    Array.isArray(o.lessons) ? o.lessons : reportData.lessons, {
      period: o.period || reportState.listPeriod,
      today: o.today,
      students: Array.isArray(o.students) ? o.students : reportData.students,
      student: o.student != null ? o.student : reportState.listStudent
    });
  var generatedAt = o.generatedAt || new Date().toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
  });
  var plan = classListPdfPlan(model, { generatedAt: generatedAt });
  if (plan.pageCount > PDF_MAX_PAGES)
    throw new Error("El listado es demasiado largo para un PDF (más de " + PDF_MAX_PAGES +
      " páginas, unas " + plan.rowCount + " clases). Elige un periodo más corto o un solo alumno e inténtalo de nuevo.");
  if (typeof window === "undefined" || !window.MiDiaPDF || typeof window.MiDiaPDF.build !== "function")
    throw new Error("La creación de PDF no está disponible en este dispositivo. Cierra y vuelve a abrir la app e inténtalo de nuevo.");
  if (typeof document === "undefined" || typeof document.createElement !== "function")
    throw new Error("El listado no se puede dibujar en este dispositivo.");
  var files = [], failedCharts = [];
  for (var i = 0; i < plan.pageCount; i++){
    var pageCanvas = drawPdfPage(plan, model, i, failedCharts);
    files.push(await canvasToJpegFile(pageCanvas, plan.baseName + "-pag" + (i + 1) + ".jpg"));
    pageCanvas.width = 0; pageCanvas.height = 0;
  }
  var pdf;
  try {
    pdf = await window.MiDiaPDF.build(files);
  } catch (error) {
    throw new Error(error && error.message ? error.message : "No se pudo crear el PDF del listado de clases.");
  }
  if (!pdf) throw new Error("No se pudo crear el PDF del listado de clases.");
  return { blob: pdf, name: plan.fileName, pages: plan.pageCount,
    model: model, plan: plan };
}

function setListPdfStatus(text, isError){
  reportState.listPdfStatus = text;
  reportState.listPdfError = !!isError;
  try {
    if (reportRootEl && reportRootEl.querySelector){
      var statusEl = reportRootEl.querySelector("[data-ci-list-pdf-status]");
      if (statusEl){
        statusEl.textContent = text;
        if (statusEl.classList && statusEl.classList.toggle)
          statusEl.classList.toggle("error", !!isError);
      }
      var btn = reportRootEl.querySelector("[data-ci-list-pdf]");
      if (btn){
        btn.disabled = reportState.listPdfBusy;
        if (btn.setAttribute) btn.setAttribute("aria-busy", reportState.listPdfBusy ? "true" : "false");
      }
    }
  } catch (e) { /* el estado queda guardado y se pinta al remontar; el toast avisa ya */ }
}

/* exportClassListPdf(opts): aviso previo de exportación en claro
   (patrón B-28, confirmPlainExport) y entrega compartir/descargar,
   igual que el PDF del informe. opts como buildClassListPdf más
   {confirmPlainExport, toast} para poder llamarlo desde app.js con
   la selección del apartado de alumnos del recibo. */
async function exportClassListPdf(opts){
  var o = opts || {};
  var notify = typeof o.toast === "function" ? o.toast : toast;
  if (reportState.listPdfBusy || reportState.pdfBusy){
    var busyMsg = "Ya se está generando un PDF de clases; espera a que termine.";
    setListPdfStatus(busyMsg, false); notify(busyMsg);
    return;
  }
  var confirmPlain = typeof o.confirmPlainExport === "function"
    ? o.confirmPlainExport : reportDeps.confirmPlainExport;
  try {
    if (confirmPlain && !(await confirmPlain("el PDF del listado de clases"))){
      setListPdfStatus("Exportación cancelada. No se ha generado ningún PDF.", false);
      notify("Exportación cancelada. No se ha generado ningún PDF.");
      return;
    }
  } catch (error) {
    var confirmMsg = "No se ha podido pedir la confirmación para generar el PDF: " +
      ((error && error.message) || "error desconocido") + ". No se ha generado ningún PDF.";
    setListPdfStatus(confirmMsg, true); notify(confirmMsg);
    return;
  }
  reportState.listPdfBusy = true;
  setListPdfStatus("Generando el PDF del listado de clases en este dispositivo…", false);
  notify("Generando el PDF del listado de clases…");
  try {
    var result = await buildClassListPdf(o);
    var delivered = await deliverReportPdf(result, "Listado de clases", "PDF listado de clases");
    reportState.listPdfBusy = false;
    setListPdfStatus(delivered.message, false);
    notify(delivered.message);
  } catch (error) {
    reportState.listPdfBusy = false;
    var msg = "No se ha podido generar el PDF del listado: " +
      ((error && error.message) || "error desconocido");
    if (typeof console !== "undefined" && console.error) console.error("Listado de clases (PDF):", error);
    setListPdfStatus(msg, true); notify(msg);
  }
}

/* Bloque «PDF listado de clases» con apartado de alumno («Todos los
   alumnos» por defecto y cada alumno uno a uno) y selector de
   periodo, con las fechas concretas y el recuento previsto en
   pantalla. Se muestra junto al informe, sin sustituirlo. */
function classListBlockHtml(){
  var options = classListStudents(reportData.lessons, reportData.students);
  if (reportState.listStudent !== "todos" &&
      !options.some(function(x){ return x.key === reportState.listStudent; }))
    reportState.listStudent = "todos";
  var model = classListReport(reportData.lessons, {
    period: reportState.listPeriod,
    students: reportData.students,
    student: reportState.listStudent
  });
  var periodOptions = CLASS_LIST_PERIODS.map(function(p){
    var r = classListRange(p.id);
    return "<option value=\"" + p.id + "\"" +
      (reportState.listPeriod === p.id ? " selected" : "") + ">" +
      esc(p.label) + " (" + esc(fmtDate(r.start)) + " – " + esc(fmtDate(r.end)) + ")</option>";
  }).join("");
  var studentOptions = "<option value=\"todos\"" +
    (reportState.listStudent === "todos" ? " selected" : "") +
    ">Todos los alumnos</option>" + options.map(function(x){
      return "<option value=\"" + esc(x.key) + "\"" +
        (reportState.listStudent === x.key ? " selected" : "") + ">" +
        esc(x.name) + "</option>";
    }).join("");
  var t = model.totals;
  var preview = model.empty
    ? "Sin clases en este periodo" +
      (model.student.mode === "alumno" ? " para " + model.student.label : "") +
      ": el PDF lo dirá así, sin archivo vacío en silencio."
    : t.total + " " + clasesWord(t.total) + " en el listado (" + t.dadas +
      " dadas, " + t.canceladas + " canceladas, " + t.programadas +
      " programadas), en orden cronológico con el recuento total al final" +
      (model.student.mode === "todos" && model.porAlumno.length > 1
        ? " y subtotales por alumno" : "") + ".";
  if (model.sinFecha.length)
    preview += " Además hay " + model.sinFecha.length + " " +
      clasesWord(model.sinFecha.length) + " sin fecha válida: irán aparte al final del PDF, fuera de los totales.";
  return "<div class=\"clases-inf-list\">" +
    "<h3>📋 PDF listado de clases</h3>" +
    "<p class=\"clases-inf-note\">Todas las clases del periodo, dadas y canceladas, " +
    "con fecha, horario, alumno, asignatura, duración, estado, pagado sí/no y precio. " +
    "En el apartado de alumno puedes elegir «Todos los alumnos» o un alumno concreto.</p>" +
    "<div class=\"clases-inf-list-grid\">" +
    "<div class=\"clases-inf-list-field\"><label for=\"ciListStudent\">Alumno</label>" +
    "<select id=\"ciListStudent\" class=\"clases-inf-list-select\" data-ci-list-student>" +
    studentOptions + "</select></div>" +
    "<div class=\"clases-inf-list-field\"><label for=\"ciListPeriod\">Periodo</label>" +
    "<select id=\"ciListPeriod\" class=\"clases-inf-list-select\" data-ci-list-period>" +
    periodOptions + "</select></div></div>" +
    "<p class=\"clases-inf-note\">" + esc(model.period.label) + ": " +
    esc(model.period.description) + ", del " + esc(fmtDate(model.period.start)) +
    " al " + esc(fmtDate(model.period.end)) + ". Alumno: " +
    esc(model.student.label) + ". " + esc(preview) + "</p>" +
    "<button type=\"button\" class=\"btn primary clases-inf-pdf-btn\" data-ci-list-pdf" +
    (reportState.listPdfBusy ? " disabled aria-busy=\"true\"" : "") +
    ">⬇ PDF listado de clases</button>" +
    "<p class=\"clases-inf-pdf-status" + (reportState.listPdfError ? " error" : "") +
    "\" data-ci-list-pdf-status role=\"status\" aria-live=\"polite\">" +
    esc(reportState.listPdfStatus || "El PDF se genera en este dispositivo (texto y tablas como imagen, no seleccionable; máximo " +
      PDF_MAX_PAGES + " páginas). Nada se envía a ningún servidor; tú eliges dónde guardarlo o con quién compartirlo.") +
    "</p></div>";
}

function onReportChange(e){
  var t = e.target;
  if (!t || !t.hasAttribute) return;
  if (t.hasAttribute("data-ci-list-period")){
    reportState.listPeriod = t.value || "mes";
    if (!reportState.listPdfBusy){ reportState.listPdfStatus = ""; reportState.listPdfError = false; }
    renderReport();
  } else if (t.hasAttribute("data-ci-list-student")){
    reportState.listStudent = t.value || "todos";
    if (!reportState.listPdfBusy){ reportState.listPdfStatus = ""; reportState.listPdfError = false; }
    renderReport();
  }
}
function onReportClick(e){
  var t = e.target && e.target.closest
    ? e.target.closest("[data-ci-open],[data-ci-close],[data-ci-period],[data-ci-sort],[data-ci-pdf],[data-ci-list-pdf],[data-ci-detail],[data-ci-detail-back],[data-ci-student],[data-ci-student-back],[data-ci-more]")
    : null;
  if (!t) return;
  if (t.hasAttribute("data-ci-more")){
    var moreKind = t.getAttribute("data-ci-more");
    if (moreKind === "detail") reportState.detailShown += REPORT_DETAIL_PAGE_SIZE;
    else if (moreKind === "student") reportState.studentShown += REPORT_DETAIL_PAGE_SIZE;
    else if (moreKind === "alumno-table") reportState.alumnoTableShown += REPORT_TABLE_PAGE_SIZE;
    else if (moreKind === "materia-table") reportState.materiaTableShown += REPORT_TABLE_PAGE_SIZE;
    else if (moreKind === "alumno-cards") reportState.alumnoCardsShown += REPORT_DETAIL_PAGE_SIZE;
    renderReport();
    return;
  }
  if (t.hasAttribute("data-ci-list-pdf")){
    exportClassListPdf().catch(function(e){
      var msg = "No se ha podido generar el PDF del listado: " + ((e && e.message) || "error desconocido");
      setListPdfStatus(msg, true); toast(msg);
    });
    return;
  }
  if (t.hasAttribute("data-ci-open")){ openReport(); return; }
  if (t.hasAttribute("data-ci-close")){ closeReport(); return; }
  if (t.hasAttribute("data-ci-student-back")){ closeStudentDetail(); return; }
  if (t.hasAttribute("data-ci-student")){ openStudentDetail(t.getAttribute("data-ci-student")); return; }
  if (t.hasAttribute("data-ci-detail-back")){ closeDetail(); return; }
  if (t.hasAttribute("data-ci-detail")){ openDetail(t.getAttribute("data-ci-detail")); return; }
  if (t.hasAttribute("data-ci-pdf")){
    exportReportPdf().catch(function(e){
      var msg = "No se ha podido generar el PDF: " + ((e && e.message) || "error desconocido");
      setPdfStatus(msg, true); toast(msg);
    });
    return;
  }
  if (t.hasAttribute("data-ci-period")){
    reportState.period = t.getAttribute("data-ci-period") || "mes";
    /* Cambiar de periodo cierra el detalle y la lista de clases del
       alumno, y vuelve al resumen del nuevo periodo (declarado en
       la propia vista). */
    reportState.detail = null;
    reportState.detailScrollY = null;
    reportState.studentDetail = null;
    reportState.studentDetailScrollY = null;
    reportState.detailShown = REPORT_DETAIL_PAGE_SIZE;
    reportState.studentShown = REPORT_DETAIL_PAGE_SIZE;
    reportState.alumnoTableShown = REPORT_TABLE_PAGE_SIZE;
    reportState.materiaTableShown = REPORT_TABLE_PAGE_SIZE;
    reportState.alumnoCardsShown = REPORT_DETAIL_PAGE_SIZE;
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
    if (table === "materia") reportState.materiaTableShown = REPORT_TABLE_PAGE_SIZE;
    else reportState.alumnoTableShown = REPORT_TABLE_PAGE_SIZE;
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
    /* onchange en la raíz (los selectores del listado burbujean el
       change hasta aquí): un solo listener de click como hasta ahora. */
    try { root.onchange = onReportChange; } catch (e) { /* sin onchange, los selectores no actualizan la vista previa */ }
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
  reportState.detail = null;
  reportState.detailScrollY = null;
  reportState.studentDetail = null;
  reportState.studentDetailScrollY = null;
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
  canonicalSubject: canonicalSubject,
  REPORT_DETAIL_KEYS: REPORT_DETAIL_KEYS,
  reportDetail: reportDetail,
  /* Lista de clases de un alumno desde su información por alumno */
  studentClasses: studentClasses,
  mountReport: mountReport,
  openReport: openReport,
  closeReport: closeReport,
  /* PDF del informe completo de clases (punto 3) */
  reportPdfPlan: reportPdfPlan,
  REPORT_PDF_MAX_PAGES: PDF_MAX_PAGES,
  REPORT_DETAIL_PAGE_SIZE: REPORT_DETAIL_PAGE_SIZE,
  REPORT_TABLE_PAGE_SIZE: REPORT_TABLE_PAGE_SIZE,
  buildReportPdf: buildReportPdf,
  exportReportPdf: exportReportPdf,
  /* PDF listado de clases (alumno concreto o Todos los alumnos) */
  CLASS_LIST_PERIODS: CLASS_LIST_PERIODS,
  classListRange: classListRange,
  classListStudents: classListStudents,
  classListReport: classListReport,
  classListPdfPlan: classListPdfPlan,
  buildClassListPdf: buildClassListPdf,
  exportClassListPdf: exportClassListPdf
});

})();
