/* Mi Todo — Compartir por WhatsApp.
   Plantillas de texto para casi todos los módulos y flujo de revisión
   dentro de la app: diálogo de confirmación propio (confirmDialog) +
   editor de texto propio con un enlace real «Abrir WhatsApp».
   Nunca se envía nada automáticamente: el texto se abre en WhatsApp
   (wa.me) al pulsar el enlace y es el usuario quien revisa y pulsa
   Enviar dentro de WhatsApp.
   - Todo local: no hay red, no hay servidores, no hay claves ni cuentas.
     El único enlace que se abre es https://wa.me/?text=... con el texto
     que el usuario acaba de revisar. Los datos no salen del dispositivo
     hasta que el usuario decide enviarlos desde WhatsApp.
   - Privacidad (LOPD): los textos se construyen solo con los campos del
     registro que se comparte; no se inventa ningún dato. Nada se guarda:
     el texto editado no se persiste en ningún sitio.
   - Sin diálogos nativos: no se usa ningún diálogo nativo del navegador en
     ningún punto. Cada acción tiene respuesta visible inmediata (toast)
     y ningún fallo queda en silencio.
   - Nunca en la Bóveda ni en Ajustes: este módulo no se monta allí y
     sus acciones no aparecen en esas vistas.
   Uso desde app.js (el coordinador añade la integración):
     window.MiDiaWhatsAppShare.buildShareText("transaction", record, { money, dateText })
     window.MiDiaWhatsAppShare.openWhatsAppShare(text)
     window.MiDiaWhatsAppShare.shareRecord("bill", record, { money, dateText })
   El editor dentro de la app usa el contenedor #whatsappShareDialog
   (HTML que añade el coordinador en index.html; ver informe). Si ese
   contenedor no existe todavía, se avisa con un toast y el flujo se
   cancela sin abrir nada. */
(function () {
"use strict";

var VERSION = 1;

/* kind (tipo de registro) -> colección en data (app.js). Sirve al
   coordinador para resolver el registro en el caso data-action. */
var KINDS = {
  transaction: "transactions",
  bill: "bills",
  task: "tasks",
  project: "projects",
  lesson: "lessons",
  shift: "shifts",
  event: "events",
  recipe: "recipes",
  goal: "goals",
  wishlist: "wishlist",
  ticket: "tickets",
  course: "courses"
};

var CONFIRM_MESSAGE = "¿Compartir este texto por WhatsApp? Podrás revisarlo y editarlo antes de enviarlo.";
var EMPTY_MESSAGE = "El mensaje está vacío. Escribe un texto antes de compartirlo.";
var CANCELLED_MESSAGE = "Compartir cancelado. No se ha abierto WhatsApp.";
var OPENING_MESSAGE = "Abriendo WhatsApp… Revisa el mensaje y pulsa Enviar dentro de WhatsApp.";
var NO_EDITOR_MESSAGE = "No se pudo abrir el editor dentro de la app. Vuelve a intentarlo.";
var OPEN_FAILED_MESSAGE = "No se pudo abrir WhatsApp. Comprueba la conexión y vuelve a intentarlo.";

/* ---------- Formato (con ayudas de app.js si se pasan, si no es-ES) ---------- */

function cleanText(v) {
  return String(v == null ? "" : v).trim();
}

function hasValue(v) {
  return cleanText(v) !== "";
}

function moneyFmt(n, helpers) {
  if (helpers && typeof helpers.money === "function") return helpers.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" }).replace(/[\u00a0\u202f]/g, " ");
}

function hasAmount(v) {
  return v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));
}

function dateFmt(s, helpers) {
  if (!hasValue(s)) return "";
  if (helpers && typeof helpers.dateText === "function") return helpers.dateText(s);
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(s);
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(d.getTime())) return String(s);
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

function timeFmt(v, helpers) {
  if (!hasValue(v)) return "";
  if (helpers && typeof helpers.formatTime === "function") return helpers.formatTime(v);
  var m = String(v).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(v);
  return String(m[1]).padStart(2, "0") + ":" + m[2];
}

function monthLabel(yyyyMm) {
  var m = String(yyyyMm || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(yyyyMm || "");
  var d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  if (isNaN(d.getTime())) return String(yyyyMm);
  return d.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
}

function truncate(s, max) {
  s = cleanText(s);
  if (s.length <= max) return s;
  return s.slice(0, max).trimEnd() + "…";
}

/* ---------- Constructores de texto por tipo de registro ---------- */
/* Cada constructor usa solo campos que existen en el esquema del registro
   (ver app.js, esquemas ~línea 60, y los módulos wishlist/tickets/courses).
   Lo que no tiene el registro no aparece en el texto. */

function buildTransaction(r, h) {
  var type = cleanText(r.type) || "Gasto";
  var lines = [type + ": " + (cleanText(r.title) || "Sin concepto")];
  if (hasAmount(r.amount)) lines.push(moneyFmt(r.amount, h));
  if (hasValue(r.date)) lines.push("Fecha: " + dateFmt(r.date, h));
  if (hasValue(r.category)) lines.push("Categoría: " + cleanText(r.category));
  if (hasValue(r.split) && cleanText(r.split) !== "Sin reparto") {
    lines.push("Reparto: " + cleanText(r.split) + (hasValue(r.paidBy) ? " · Pagado por: " + cleanText(r.paidBy) : ""));
  }
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildBill(r, h) {
  var lines = ["Factura: " + (cleanText(r.title) || "Sin concepto")];
  if (hasAmount(r.amount)) lines.push(moneyFmt(r.amount, h));
  if (hasValue(r.dueDate)) lines.push("Vence: " + dateFmt(r.dueDate, h));
  lines.push("Estado: " + (cleanText(r.paid) === "Sí" ? "Pagada" : "Pendiente"));
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildTask(r, h) {
  var lines = ["Tarea: " + (cleanText(r.title) || "Sin título")];
  if (hasValue(r.date)) lines.push("Fecha límite: " + dateFmt(r.date, h));
  if (hasValue(r.priority)) lines.push("Prioridad: " + cleanText(r.priority));
  if (hasValue(r.category)) lines.push("Categoría: " + cleanText(r.category));
  if (hasValue(r.assignedTo)) lines.push("Responsable: " + cleanText(r.assignedTo));
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildProject(r, h) {
  var label = cleanText(r.kind) === "Viaje" ? "Viaje" : "Proyecto";
  var lines = [label + ": " + (cleanText(r.title) || "Sin título")];
  var dates = [];
  if (hasValue(r.start)) dates.push(dateFmt(r.start, h));
  if (hasValue(r.end)) dates.push(dateFmt(r.end, h));
  if (dates.length === 1) lines.push("Fecha: " + dates[0]);
  if (dates.length === 2) lines.push("Del " + dates[0] + " al " + dates[1]);
  if (hasValue(r.place)) lines.push("Destino: " + cleanText(r.place));
  if (hasAmount(r.budget)) lines.push("Presupuesto: " + moneyFmt(r.budget, h));
  if (hasValue(r.status)) lines.push("Estado: " + cleanText(r.status));
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildLesson(r, h) {
  var lines = ["Clase con " + (cleanText(r.title) || "el alumno")];
  if (hasValue(r.date)) {
    lines.push("El " + dateFmt(r.date, h) + (hasValue(r.time) ? " a las " + timeFmt(r.time, h) : ""));
  }
  if (hasValue(r.subject) && cleanText(r.subject) !== cleanText(r.title)) lines.push("Asignatura: " + cleanText(r.subject));
  if (hasValue(r.topic)) lines.push("Contenido: " + cleanText(r.topic));
  if (hasAmount(r.amount)) lines.push("Importe: " + moneyFmt(r.amount, h));
  if (hasValue(r.status)) lines.push("Estado: " + cleanText(r.status) + (cleanText(r.paid) === "Sí" ? " · Cobrada" : cleanText(r.paid) === "No" ? " · Pendiente de cobro" : ""));
  if (hasValue(r.homework)) lines.push("Deberes: " + cleanText(r.homework));
  return lines.join("\n");
}

function buildShift(r, h) {
  var lines = ["Turno: " + (cleanText(r.title) || "Sin nombre")];
  var head = [];
  if (hasValue(r.kind)) head.push(cleanText(r.kind));
  if (hasValue(r.date)) head.push(dateFmt(r.date, h));
  if (head.length) lines.push(head.join(" · "));
  var hours = [];
  if (hasValue(r.startTime)) hours.push(timeFmt(r.startTime, h));
  if (hasValue(r.endTime)) hours.push(timeFmt(r.endTime, h));
  if (hours.length === 1) lines.push("Hora: " + hours[0]);
  if (hours.length === 2) lines.push("De " + hours[0] + " a " + hours[1]);
  if (hasValue(r.place)) lines.push("Lugar: " + cleanText(r.place));
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildEvent(r, h) {
  var lines = ["Evento: " + (cleanText(r.title) || "Sin título")];
  if (hasValue(r.date)) {
    var when = dateFmt(r.date, h);
    if (hasValue(r.time)) when += " a las " + timeFmt(r.time, h);
    if (hasValue(r.endTime)) when += " – " + timeFmt(r.endTime, h);
    lines.push(when);
  }
  if (hasValue(r.place)) lines.push("Lugar: " + cleanText(r.place));
  if (hasValue(r.category)) lines.push("Categoría: " + cleanText(r.category));
  if (hasValue(r.notes)) lines.push("Descripción: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildRecipe(r, h) {
  var lines = ["Receta: " + (cleanText(r.title) || "Sin nombre")];
  var meta = [];
  if (hasAmount(r.servings)) meta.push(String(Number(r.servings)) + " raciones");
  if (hasAmount(r.prepMinutes)) meta.push("Preparación: " + Number(r.prepMinutes) + " min");
  if (hasAmount(r.cookMinutes)) meta.push("Cocción: " + Number(r.cookMinutes) + " min");
  if (hasValue(r.category)) meta.push(cleanText(r.category));
  if (meta.length) lines.push(meta.join(" · "));
  if (hasValue(r.ingredients)) {
    var items = String(r.ingredients).split("\n").map(function (x) { return cleanText(x); }).filter(Boolean).slice(0, 8);
    if (items.length) {
      lines.push("Ingredientes:");
      items.forEach(function (x) { lines.push("· " + x); });
      if (String(r.ingredients).split("\n").filter(function (x) { return cleanText(x); }).length > 8) lines.push("· …");
    }
  }
  if (hasValue(r.body)) lines.push("Preparación: " + truncate(r.body, 300));
  return lines.join("\n");
}

function buildTicket(r, h) {
  var lines = ["Entrada: " + (cleanText(r.event) || cleanText(r.title) || "Sin nombre")];
  if (hasValue(r.date)) lines.push(dateFmt(r.date, h));
  if (hasValue(r.place)) lines.push("Lugar: " + cleanText(r.place));
  if (hasAmount(r.price)) lines.push("Precio: " + moneyFmt(r.price, h));
  if (hasValue(r.code)) lines.push("Código / entradas: " + cleanText(r.code));
  if (hasValue(r.notes)) lines.push("Notas: " + cleanText(r.notes));
  return lines.join("\n");
}

function buildCourse(r, h) {
  var lines = ["Curso: " + (cleanText(r.title) || "Sin título")];
  if (hasValue(r.provider)) lines.push("Impartido por: " + cleanText(r.provider));
  var dates = [];
  if (hasValue(r.startDate)) dates.push(dateFmt(r.startDate, h));
  if (hasValue(r.endDate)) dates.push(dateFmt(r.endDate, h));
  if (dates.length === 1) lines.push("Fecha: " + dates[0]);
  if (dates.length === 2) lines.push("Del " + dates[0] + " al " + dates[1]);
  if (hasValue(r.examDate)) lines.push("Examen: " + dateFmt(r.examDate, h));
  if (hasValue(r.status)) lines.push("Estado: " + cleanText(r.status));
  if (r.certificate === true || cleanText(r.certificate) === "Sí") lines.push("Con certificado");
  return lines.join("\n");
}

function buildGoal(r, h) {
  var lines = ["Meta: " + (cleanText(r.title) || "Sin título")];
  if (hasAmount(r.target) || hasAmount(r.current)) {
    var unit = hasValue(r.unit) ? " " + cleanText(r.unit) : "";
    lines.push("Avance: " + String(Number(r.current || 0)) + " / " + String(Number(r.target || 0)) + unit);
  }
  if (hasValue(r.deadline)) lines.push("Fecha límite: " + dateFmt(r.deadline, h));
  if (hasValue(r.status)) lines.push("Estado: " + cleanText(r.status));
  return lines.join("\n");
}

function buildWishlist(r, h) {
  var lines = ["Deseo: " + (cleanText(r.name) || cleanText(r.title) || "Sin nombre")];
  if (hasAmount(r.price)) lines.push("Precio: " + moneyFmt(r.price, h));
  if (hasValue(r.priority)) lines.push("Prioridad: " + cleanText(r.priority));
  if (hasValue(r.forWhom)) lines.push("Para: " + cleanText(r.forWhom));
  if (hasValue(r.occasion)) lines.push("Ocasión: " + cleanText(r.occasion));
  if (r.bought) lines.push("Ya comprado ✓");
  return lines.join("\n");
}

function buildGeneric(r, h) {
  var lines = [cleanText(r.title) || cleanText(r.name) || cleanText(r.event) || "Elemento de Mi Todo"];
  if (hasValue(r.date)) lines.push(dateFmt(r.date, h));
  if (hasValue(r.start)) lines.push(dateFmt(r.start, h));
  if (hasAmount(r.amount)) lines.push(moneyFmt(r.amount, h));
  if (hasAmount(r.price)) lines.push(moneyFmt(r.price, h));
  if (hasValue(r.place)) lines.push(cleanText(r.place));
  if (hasValue(r.notes)) lines.push(cleanText(r.notes));
  return lines.join("\n");
}

var BUILDERS = {
  transaction: buildTransaction,
  bill: buildBill,
  task: buildTask,
  project: buildProject,
  lesson: buildLesson,
  shift: buildShift,
  event: buildEvent,
  recipe: buildRecipe,
  ticket: buildTicket,
  course: buildCourse,
  goal: buildGoal,
  wishlist: buildWishlist
};

/* Construye el texto para compartir un registro. kind es uno de KINDS;
   si no hay constructor para ese tipo, usa el genérico. Nunca inventa
   campos: solo usa los que trae el registro. */
function buildShareText(kind, record, helpers) {
  var r = record || {};
  var fn = BUILDERS[String(kind || "")] || buildGeneric;
  return fn(r, helpers || {});
}

/* Texto inicial de la plantilla de clases (el mismo que generaba
   createWhatsAppTemplate en app.js:195): próxima clase programada con
   alumno, fecha y hora. next es el registro de la próxima clase o null. */
function buildClassReminderText(next, helpers) {
  if (!next) return "Hola, quería recordarte nuestra próxima clase. Si necesitas cambiar algo, avísame. ¡Gracias!";
  var student = cleanText(next.title) || "";
  var when = dateFmt(next.date, helpers) + (hasValue(next.time) ? " a las " + timeFmt(next.time, helpers) : "");
  return "Hola " + student + ", te recuerdo nuestra próxima clase: " + when + ". Si necesitas cambiar algo, avísame. ¡Gracias!";
}

/* Resumen del mes para Gastos (toolbar de financePage). summary trae solo
   cifras ya calculadas por app.js: { month: "AAAA-MM", income, expenses,
   pendingBills, pendingAmount }. */
function buildMonthSummaryText(summary, helpers) {
  var s = summary || {};
  var lines = ["Resumen de gastos de " + monthLabel(s.month)];
  if (hasAmount(s.income)) lines.push("Ingresos: " + moneyFmt(s.income, helpers));
  if (hasAmount(s.expenses)) lines.push("Gastos: " + moneyFmt(s.expenses, helpers));
  if (hasAmount(s.income) || hasAmount(s.expenses)) {
    lines.push("Balance: " + moneyFmt(Number(s.income || 0) - Number(s.expenses || 0), helpers));
  }
  if (Number(s.pendingBills || 0) > 0) {
    lines.push("Facturas pendientes: " + Number(s.pendingBills) + (hasAmount(s.pendingAmount) ? " (" + moneyFmt(s.pendingAmount, helpers) + ")" : ""));
  }
  return lines.join("\n");
}

function buildWhatsAppUrl(text) {
  return "https://wa.me/?text=" + encodeURIComponent(String(text || ""));
}

/* ---------- Editor dentro de la app (contenedor #whatsappShareDialog) ---------- */
/* Devuelve Promise<string|null>: el texto revisado o null si el usuario
   cancela. Reutiliza las clases ya existentes (.confirm-dialog,
   .confirm-dialog-card, .confirm-dialog-actions, .field) para no necesitar
   estilos nuevos. El coordinador añade el HTML exacto en index.html. */

function openShareEditor(text) {
  var initial = String(text || "");
  if (typeof document === "undefined") return Promise.resolve(null);
  var node = document.getElementById("whatsappShareDialog");
  if (!node) {
    try { if (typeof globalThis !== "undefined" && typeof globalThis.toast === "function") globalThis.toast(NO_EDITOR_MESSAGE); } catch (err) { /* Sin toast: el flujo ya devuelve false. */ }
    return Promise.resolve(null);
  }
  var textarea = document.getElementById("whatsappShareText");
  var openLink = document.getElementById("whatsappShareOpen");
  var cancelBtn = document.getElementById("whatsappShareCancel");
  var countEl = document.getElementById("whatsappShareCount");
  if (!textarea || !openLink || !cancelBtn) {
    try { if (typeof globalThis !== "undefined" && typeof globalThis.toast === "function") globalThis.toast(NO_EDITOR_MESSAGE); } catch (err) { /* Sin toast. */ }
    return Promise.resolve(null);
  }
  return new Promise(function (resolve) {
    var done = false;
    function finish(value) {
      if (done) return;
      done = true;
      node.hidden = true;
      openLink.onclick = null;
      cancelBtn.onclick = null;
      node.onclick = null;
      textarea.oninput = null;
      resolve(value);
    }
    function updateLink() {
      if (countEl) countEl.textContent = String(textarea.value.length) + " caracteres. Nada se envía automáticamente.";
      try { openLink.href = buildWhatsAppUrl(textarea.value); } catch (err) { /* El enlace se actualiza al pulsar. */ }
    }
    textarea.value = initial;
    updateLink();
    textarea.oninput = updateLink;
    node.hidden = false;
    /* El enlace es un <a> real: el toque del usuario abre wa.me dentro
       del gesto del clic, sin ventanas emergentes y sin bloqueos de Safari. */
    openLink.onclick = function () { finish(true); };
    cancelBtn.onclick = function () { finish(null); };
    node.onclick = function (e) { if (e.target === node) finish(null); };
    try { textarea.focus(); textarea.setSelectionRange(textarea.value.length, textarea.value.length); } catch (err) { /* Sin foco: el editor sigue usable. */ }
  });
}

/* ---------- Flujo completo: confirmDialog -> editor -> enlace real ---------- */
/* La apertura de WhatsApp es un toque real sobre un enlace <a href="wa.me/...">
   dentro del editor: así Safari no puede bloquearlo como ventana emergente
   (abrir con código tras dos await quedaba fuera del gesto del clic).
   deps (todo opcional, para tests y para app.js):
   - confirm(message, title, okLabel): Promise<boolean>, por defecto confirmDialog global.
   - editor(text): Promise<boolean|null>, por defecto openShareEditor:
     true si el usuario pulsa el enlace «Abrir WhatsApp», null si cancela.
   - toast(message): por defecto toast global.
   Sin abrir ventanas con código en ningún punto.
   Devuelve Promise<boolean>: true solo si se pulsó el enlace de WhatsApp. */

function resolveDeps(deps) {
  deps = deps || {};
  var g = typeof globalThis !== "undefined" ? globalThis : {};
  return {
    editor: typeof deps.editor === "function" ? deps.editor : openShareEditor,
    confirm: typeof deps.confirm === "function" ? deps.confirm :
      (typeof g.confirmDialog === "function" ? g.confirmDialog : null),
    toast: typeof deps.toast === "function" ? deps.toast :
      (typeof g.toast === "function" ? g.toast : function () {})
  };
}

async function openWhatsAppShare(text, deps) {
  var d = resolveDeps(deps);
  var current;
  try { current = cleanText(text); } catch (err) {
    d.toast("No se ha podido preparar el texto para WhatsApp. Inténtalo de nuevo.");
    return false;
  }
  if (!current) { d.toast(EMPTY_MESSAGE); return false; }
  if (d.confirm) {
    var ok = false;
    try { ok = await d.confirm(CONFIRM_MESSAGE, "Compartir por WhatsApp", "Compartir"); }
    catch (err) { ok = false; }
    if (!ok) { d.toast(CANCELLED_MESSAGE); return false; }
  }
  var sent;
  try {
    sent = await d.editor(current);
  } catch (err) {
    d.toast("No se pudo abrir el editor. Inténtalo de nuevo.");
    return false;
  }
  if (sent === true) {
    d.toast(OPENING_MESSAGE);
    return true;
  }
  d.toast(CANCELLED_MESSAGE);
  return false;
}

/* Atajo: construye el texto de un registro y abre el flujo de revisión. */
async function shareRecord(kind, record, helpers, deps) {
  var text;
  try {
    text = buildShareText(kind, record, helpers);
  } catch (err) {
    resolveDeps(deps).toast("No se ha podido preparar el texto para WhatsApp. Inténtalo de nuevo.");
    return false;
  }
  if (!cleanText(text)) {
    var d = resolveDeps(deps);
    d.toast("No hay datos para compartir en este registro.");
    return false;
  }
  return openWhatsAppShare(text, deps);
}

window.MiDiaWhatsAppShare = Object.freeze({
  VERSION: VERSION,
  KINDS: KINDS,
  CONFIRM_MESSAGE: CONFIRM_MESSAGE,
  EMPTY_MESSAGE: EMPTY_MESSAGE,
  CANCELLED_MESSAGE: CANCELLED_MESSAGE,
  buildShareText: buildShareText,
  buildClassReminderText: buildClassReminderText,
  buildMonthSummaryText: buildMonthSummaryText,
  buildWhatsAppUrl: buildWhatsAppUrl,
  openShareEditor: openShareEditor,
  openWhatsAppShare: openWhatsAppShare,
  shareRecord: shareRecord
});

})();
