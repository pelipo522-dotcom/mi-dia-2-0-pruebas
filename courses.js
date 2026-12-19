/* Mi Todo — Módulo Formación y cursos.
   Lleva el registro de los cursos: qué curso es, quién lo imparte, cuándo
   empieza y termina, la fecha del examen, si tiene certificado y en qué
   estado está (Pendiente, En curso o Terminado). El estado se puede elegir
   a mano o dejar que se derive solo de las fechas, y el módulo avisa
   cuántos días faltan para cada examen.
   Privacidad (LOPD): todo se hace en este dispositivo; los cursos se
   guardan cifrados en IndexedDB como el resto de módulos y se borran con
   el diálogo de confirmación propio de la app. No se envía ningún dato a
   ningún servidor ni se descarga nada: funciona sin conexión. */
(function(){
"use strict";

var VERSION = 1;
var STATUSES = ["Pendiente", "En curso", "Terminado"];

/* ---------- Funciones puras ---------- */
function parseDay(iso){
  if (!iso || typeof iso !== "string") return null;
  var parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return null;
  var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  var date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date;
}

function todayDay(todayIso){
  var t = parseDay(todayIso);
  if (t) return t;
  var now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/* Fecha local «AAAA-MM-DD» (nunca UTC: toISOString() es el día anterior
   entre las 00:00 y las 02:00 en España). Acepta un Date opcional para
   poder probarla; si no es una fecha válida, usa la hora actual. */
function localTodayIso(now){
  var d = now && typeof now.getTime === "function" ? new Date(now.getTime()) : new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* Deriva el estado de un curso por sus fechas cuando no tiene un estado
   puesto a mano. Si el estado está puesto y es válido, se respeta. */
function courseStatus(item, todayIso){
  item = item || {};
  if (item.status && STATUSES.indexOf(item.status) >= 0) return item.status;
  var today = todayDay(todayIso);
  var start = parseDay(item.startDate);
  var end = parseDay(item.endDate);
  if (end && today.getTime() > end.getTime()) return "Terminado";
  if (start && today.getTime() < start.getTime()) return "Pendiente";
  if (start || end) return "En curso";
  return "Pendiente";
}

/* Días que faltan para el examen: 0 si es hoy, negativo si ya pasó,
   null si el curso no tiene fecha de examen. */
function daysUntilExam(item, todayIso){
  item = item || {};
  var exam = parseDay(item.examDate);
  if (!exam) return null;
  var today = todayDay(todayIso);
  return Math.round((exam.getTime() - today.getTime()) / 86400000);
}

/* ---------- Estado y presentación ---------- */
var api = null;
var rootEl = null;
var state = {
  items: [],
  form: { title: "", provider: "", startDate: "", endDate: "", examDate: "", certificate: false, status: "" }
};

function esc(v){ return api && api.esc ? api.esc(v) : String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function dateFmt(s){
  if (api && api.dateText && s) return api.dateText(s);
  return s || "";
}
function toast(msg){ if (api && api.toast) api.toast(msg); }

function saveItems(list){
  state.items = list;
  if (api && api.onItems) return Promise.resolve(api.onItems(list.slice()));
  return Promise.resolve();
}

function newId(){
  return "crs" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function examLine(item, todayIso){
  var days = daysUntilExam(item, todayIso);
  if (days == null) return "";
  if (days > 0) return "Falta" + (days === 1 ? " 1 día" : "n " + days + " días") + " para el examen";
  if (days === 0) return "El examen es hoy";
  var ago = -days;
  return "El examen fue hace " + ago + (ago === 1 ? " día" : " días");
}

function statsHtml(items, todayIso){
  var total = items.length;
  var inProgress = 0, nextExam = null;
  items.forEach(function(it){
    if (courseStatus(it, todayIso) === "En curso") inProgress++;
    var days = daysUntilExam(it, todayIso);
    if (days != null && days >= 0 && (nextExam == null || days < nextExam)) nextExam = days;
  });
  return "<div class=\"stats-grid\">" +
    "<div class=\"stat-card\"><small>Cursos</small><strong>" + total + "</strong></div>" +
    "<div class=\"stat-card\"><small>En curso</small><strong>" + inProgress + "</strong></div>" +
    "<div class=\"stat-card\"><small>Próximo examen</small><strong>" + (nextExam == null ? "—" : (nextExam === 0 ? "Hoy" : nextExam + (nextExam === 1 ? " día" : " días"))) + "</strong></div>" +
    "</div>";
}

function itemHtml(item, todayIso){
  var status = courseStatus(item, todayIso);
  var exam = examLine(item, todayIso);
  var dates = [];
  if (item.startDate) dates.push("Inicio: " + esc(dateFmt(item.startDate)));
  if (item.endDate) dates.push("Fin: " + esc(dateFmt(item.endDate)));
  if (item.examDate) dates.push("Examen: " + esc(dateFmt(item.examDate)));
  return "<div class=\"item\"><div class=\"item-main\"><b>" + esc(item.title) + "</b>" +
    (item.provider ? "<small>" + esc(item.provider) + "</small>" : "") +
    (dates.length ? "<small>" + dates.join(" · ") + "</small>" : "") +
    (exam ? "<small>" + esc(exam) + "</small>" : "") +
    "<div class=\"item-meta\" style=\"display:flex;gap:6px;flex-wrap:wrap;margin-top:7px\">" +
    "<span class=\"pill\">" + esc(status) + "</span>" +
    (item.certificate ? "<span class=\"pill\">🎓 Certificado</span>" : "<span class=\"pill\">Sin certificado</span>") +
    "</div></div>" +
    "<button type=\"button\" class=\"btn secondary\" data-course-share=\"" + esc(item.id) + "\" aria-label=\"Compartir el curso " + esc(item.title) + " por WhatsApp\">💬</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-course-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar el curso " + esc(item.title) + "\">Eliminar</button></div>";
}

function render(){
  if (!rootEl) return;
  var todayIso = localTodayIso();
  var items = (state.items || []).slice().sort(function(a, b){
    var sa = a.startDate || "9999", sb = b.startDate || "9999";
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return String(a.title || "").localeCompare(String(b.title || ""), "es");
  });
  var f = state.form;
  rootEl.innerHTML =
    "<div class=\"section-head\"><div><h2>Formación y cursos</h2><p>Tus cursos, sus fechas y sus exámenes</p></div></div>" +
    statsHtml(items, todayIso) +
    "<section class=\"card\"><h3>Añadir un curso</h3>" +
    "<div class=\"form-grid\">" +
    "<div class=\"field full\"><label for=\"courseTitle\">Título del curso</label>" +
    "<input id=\"courseTitle\" type=\"text\" autocomplete=\"off\" maxlength=\"120\" value=\"" + esc(f.title) + "\" placeholder=\"Ejemplo: Curso de inglés B2\"></div>" +
    "<div class=\"field full\"><label for=\"courseProvider\">Quién lo imparte</label>" +
    "<input id=\"courseProvider\" type=\"text\" autocomplete=\"off\" maxlength=\"120\" value=\"" + esc(f.provider) + "\" placeholder=\"Ejemplo: Academia Aula Magna\"></div>" +
    "<div class=\"field\"><label for=\"courseStart\">Fecha de inicio</label>" +
    "<input id=\"courseStart\" type=\"date\" value=\"" + esc(f.startDate) + "\"></div>" +
    "<div class=\"field\"><label for=\"courseEnd\">Fecha de fin</label>" +
    "<input id=\"courseEnd\" type=\"date\" value=\"" + esc(f.endDate) + "\"></div>" +
    "<div class=\"field\"><label for=\"courseExam\">Fecha del examen</label>" +
    "<input id=\"courseExam\" type=\"date\" value=\"" + esc(f.examDate) + "\"></div>" +
    "<div class=\"field\"><label for=\"courseStatus\">Estado</label>" +
    "<select id=\"courseStatus\">" +
    "<option value=\"\"" + (f.status === "" ? " selected" : "") + ">Automático según las fechas</option>" +
    STATUSES.map(function(s){
      return "<option value=\"" + s + "\"" + (f.status === s ? " selected" : "") + ">" + s + "</option>";
    }).join("") + "</select></div>" +
    "</div>" +
    "<div class=\"field\"><label><input type=\"checkbox\" id=\"courseCert\" class=\"check\"" + (f.certificate ? " checked" : "") + "> Con certificado al terminar</label></div>" +
    "<div class=\"toolbar\"><button type=\"button\" class=\"btn primary\" data-course-add>Añadir curso</button></div>" +
    "</section>" +
    "<section class=\"card\"><h3>Mis cursos</h3>" +
    (items.length
      ? "<div class=\"list\">" + items.map(function(it){ return itemHtml(it, todayIso); }).join("") + "</div>"
      : "<div class=\"empty\"><b>Sin cursos todavía</b>Añade tu primer curso con el formulario de arriba.</div>") +
    "</section>" +
    "<section class=\"card\"><h3>Sobre tus datos</h3><p class=\"muted\">Tus cursos se guardan solo en este dispositivo, cifrados como el resto de tus datos. No se envían a ningún servidor.</p></section>";
}

function readForm(){
  var get = function(id){ var el = document.getElementById(id); return el ? el.value : ""; };
  var certEl = document.getElementById("courseCert");
  return {
    title: get("courseTitle").trim(),
    provider: get("courseProvider").trim(),
    startDate: get("courseStart"),
    endDate: get("courseEnd"),
    examDate: get("courseExam"),
    certificate: !!(certEl && certEl.checked),
    status: get("courseStatus")
  };
}

function onInput(e){
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "courseTitle") state.form.title = t.value;
  else if (t.id === "courseProvider") state.form.provider = t.value;
  else if (t.id === "courseStart") state.form.startDate = t.value;
  else if (t.id === "courseEnd") state.form.endDate = t.value;
  else if (t.id === "courseExam") state.form.examDate = t.value;
}

function onChange(e){
  var t = e.target;
  if (!t || !t.id) return;
  if (t.id === "courseStatus") state.form.status = t.value;
  else if (t.id === "courseCert") state.form.certificate = !!t.checked;
}

async function addCourse(){
  var f;
  try {
    f = readForm();
  } catch (err) {
    toast("No se ha podido leer el formulario: " + ((err && err.message) || "error desconocido") + ".");
    return;
  }
  state.form = f;
  try {
    if (!f.title) { toast("Escribe el título del curso."); return; }
    if (f.startDate && f.endDate && f.endDate < f.startDate) {
      toast("La fecha de fin no puede ser anterior a la de inicio.");
      return;
    }
    if (f.examDate && f.startDate && f.examDate < f.startDate) {
      toast("La fecha del examen no puede ser anterior al inicio del curso.");
      return;
    }
    var item = {
      id: newId(),
      title: f.title,
      provider: f.provider,
      startDate: f.startDate,
      endDate: f.endDate,
      examDate: f.examDate,
      certificate: !!f.certificate,
      status: STATUSES.indexOf(f.status) >= 0 ? f.status : ""
    };
    var list = (state.items || []).slice();
    list.push(item);
    await saveItems(list);
    state.form = { title: "", provider: "", startDate: "", endDate: "", examDate: "", certificate: false, status: "" };
    toast("Curso añadido: " + item.title + ".");
    render();
  } catch (err) {
    toast("No se ha podido añadir el curso: " + ((err && err.message) || "error desconocido") + ".");
  }
}

async function deleteCourse(id){
  try {
    var item = (state.items || []).filter(function(x){ return x.id === id; })[0];
    if (!item) { toast("Ese curso ya no está en la lista."); return; }
    var ok = api.confirm
      ? await api.confirm("¿Eliminar el curso «" + item.title + "»? Esta acción no se puede deshacer.", "Eliminar curso")
      : true;
    if (!ok) return;
    var list = (state.items || []).filter(function(x){ return x.id !== id; });
    await saveItems(list);
    toast("Curso eliminado: " + item.title + ".");
    render();
  } catch (err) {
    toast("No se ha podido eliminar el curso: " + ((err && err.message) || "error desconocido") + ".");
  }
}

function shareCourse(id){
  var item = state.items.find(function (x) { return x.id === id; });
  if (!item) return;
  if (!window.MiDiaWhatsAppShare) { if (api.toast) api.toast("No se ha podido cargar el componente para compartir por WhatsApp."); return; }
  window.MiDiaWhatsAppShare.shareRecord("course", item, { money: api.money, dateText: api.dateText }, { confirm: api.confirm, toast: api.toast });
}

function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest("[data-course-add],[data-course-share],[data-course-delete]") : null;
  if (!t) return;
  if (t.hasAttribute("data-course-add")) { addCourse(); return; }
  if (t.hasAttribute("data-course-delete")) { deleteCourse(t.getAttribute("data-course-delete")); }
  if (t.hasAttribute("data-course-share")) { shareCourse(t.getAttribute("data-course-share")); }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ---------- */
function mount(root, deps){
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("courses-root");
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.form = { title: "", provider: "", startDate: "", endDate: "", examDate: "", certificate: false, status: "" };
  if (!rootEl._coursesBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._coursesBound = true;
  }
  render();
}

window.MiDiaCourses = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  courseStatus: courseStatus,
  daysUntilExam: daysUntilExam,
  localTodayIso: localTodayIso
});

})();
