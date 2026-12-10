/* Mi Día 2.0 — Aviso de copia de seguridad (test.97).
   La app avisa en Inicio y en el Asesor cuando llevas tiempo sin hacer
   una copia de seguridad cifrada, para no perder nada si le pasa algo al
   móvil. Guarda la fecha de la última copia confirmada en
   settings.lastBackupAt y avisa cuando pasan 30 días sin copia, o cuando
   nunca se ha hecho una teniendo ya datos. En una instalación nueva sin
   datos no molesta: no hay nada que perder todavía.
   Privacidad (LOPD): todo es local. Este módulo no hace ninguna petición
   de red, no envía ningún dato a ningún servidor y no guarda nada por su
   cuenta: solo lee settings.lastBackupAt y las colecciones que ya existen
   en el dispositivo. La fecha de la última copia solo se actualiza cuando
   la persona confirma que ha comprobado que el archivo descargado está
   guardado en Archivos. */
(function () {
"use strict";

var VERSION = 1;

/* Límite razonable sin copia: 30 días. Es el mismo valor que el ajuste
   settings.backupReminderDays trae por defecto; el Asesor y la tarjeta
   de Inicio lo usan a través de backupWarningStatus. */
var BACKUP_WARNING_DAYS = 30;

/* Colecciones de datos del usuario (las mismas que defaults() en app.js,
   salvo los ajustes y los mapas de marcas, que se comprueban aparte).
   Si cualquiera tiene al menos un elemento, hay datos que proteger. */
var DATA_COLLECTIONS = [
  "tasks", "events", "habits", "transactions", "budgets", "diary",
  "memories", "shopping", "meals", "recipes", "students", "lessons",
  "projects", "documents", "sports", "shifts", "lotteryChecks",
  "tarotReadings", "wellbeing", "routines", "pantry", "evaluations",
  "places", "dietPlans", "healthMetrics", "voiceNotes", "goals", "bills",
  "vacationRequests", "savedNews", "mediaItems", "cinemaVisits",
  "homeItems", "homeMaintenance", "workouts", "wishlist", "courses",
  "tickets", "storedItems", "packingLists", "attendance", "shiftSwaps",
  "storePrices", "trash", "favoriteQuotes"
];

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function todayIso() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

/* Convierte una fecha ISO ("2026-12-10" o "2026-12-10T08:00:00.000Z")
   en días desde la época, contando en UTC para que el resultado no
   dependa de la zona horaria. Devuelve null si no es una fecha válida. */
function isoToDays(value) {
  var raw = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  var parts = raw.split("-");
  var ms = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  var check = new Date(ms);
  if (check.getUTCFullYear() !== Number(parts[0]) ||
      check.getUTCMonth() !== Number(parts[1]) - 1 ||
      check.getUTCDate() !== Number(parts[2])) return null;
  return Math.floor(ms / 86400000);
}

/* Días completos entre una fecha ISO y hoy (hoy por defecto). Devuelve
   null si la fecha no es válida; una fecha futura cuenta como 0 días. */
function daysSince(isoDate, today) {
  var from = isoToDays(isoDate);
  var to = isoToDays(today || todayIso());
  if (from === null || to === null) return null;
  return Math.max(0, to - from);
}

function hasMapEntries(map) {
  if (!map || typeof map !== "object" || Array.isArray(map)) return false;
  return Object.keys(map).length > 0;
}

/* ¿Hay ya datos del usuario que merezca la pena proteger? True si hay
   un nombre en los ajustes, algún elemento en cualquier colección, o
   marcas de hábitos/rutinas. La fecha de la última copia NO cuenta:
   una copia antigua no es un dato que proteger por sí misma. */
function hasUserData(data) {
  if (!data || typeof data !== "object") return false;
  if (data.settings && String(data.settings.name || "").trim()) return true;
  for (var i = 0; i < DATA_COLLECTIONS.length; i++) {
    var list = data[DATA_COLLECTIONS[i]];
    if (Array.isArray(list) && list.length) return true;
  }
  if (hasMapEntries(data.habitChecks)) return true;
  if (hasMapEntries(data.habitReminders)) return true;
  if (hasMapEntries(data.routineChecks)) return true;
  return false;
}

/* ---------- Función pura principal ---------- */

/* backupWarningStatus({lastBackupAt, hasData, todayIso, reminderDays}):
   decide si hay que avisar de la copia de seguridad.
   - lastBackupAt: fecha ISO de la última copia confirmada ("" si nunca).
   - hasData: si hay datos que proteger (ver hasUserData).
   - todayIso: día de hoy en formato "AAAA-MM-DD" (por defecto, hoy).
   - reminderDays: cada cuántos días recordar (por defecto 30; 0 lo
     desactiva, como el ajuste "No mostrar recordatorio").
   Devuelve {show, reason, daysSinceLastBackup}:
   - show false, reason "no-data": instalación nueva sin datos; nunca
     molesta, aunque no haya copia.
   - show false, reason "disabled": la persona desactivó el recordatorio.
   - show false, reason "ok": hay copia reciente (menos de 30 días).
   - show true, reason "never": hay datos y nunca se confirmó una copia.
   - show true, reason "overdue": la última copia tiene 30 días o más. */
function backupWarningStatus(input) {
  var opts = input || {};
  var limit = opts.reminderDays === undefined || opts.reminderDays === null
    ? BACKUP_WARNING_DAYS
    : Number(opts.reminderDays);
  if (!Number.isFinite(limit) || limit < 0) limit = BACKUP_WARNING_DAYS;
  if (limit === 0) {
    return { show: false, reason: "disabled", daysSinceLastBackup: daysSince(opts.lastBackupAt, opts.todayIso) };
  }
  if (!opts.hasData) {
    return { show: false, reason: "no-data", daysSinceLastBackup: daysSince(opts.lastBackupAt, opts.todayIso) };
  }
  var days = daysSince(opts.lastBackupAt, opts.todayIso);
  if (days === null) {
    return { show: true, reason: "never", daysSinceLastBackup: null };
  }
  if (days >= limit) {
    return { show: true, reason: "overdue", daysSinceLastBackup: days };
  }
  return { show: false, reason: "ok", daysSinceLastBackup: days };
}

/* ---------- Textos y tarjeta ---------- */

/* Frase principal del aviso, según el motivo. Es el mismo texto que usa
   la tarjeta de Inicio y el aviso del Asesor, para que no digan dos
   cosas distintas. */
function backupWarningText(status) {
  if (!status || !status.show) return "";
  if (status.reason === "never") {
    return "Aún no has confirmado ninguna copia cifrada de tus datos. Si pierdes el móvil o se borra la app, no podrías recuperarlos.";
  }
  if (status.reason === "overdue") {
    return "Han pasado " + status.daysSinceLastBackup + " días desde tu última copia cifrada. Haz una copia nueva para no perder tus datos.";
  }
  return "";
}

/* Aviso del Asesor con la forma de sus autocomprobaciones
   ({key, title, text, action, actionLabel}), listo para añadir a la
   lista de advisorSelfChecks. Devuelve null si no hay que avisar. */
function advisorBackupWarning(status) {
  if (!status || !status.show) return null;
  return {
    key: "backup",
    title: "La copia de seguridad está desactualizada",
    text: backupWarningText(status),
    action: "backup",
    actionLabel: "Crear copia cifrada"
  };
}

/* Texto corto del aviso del Asesor (título + texto), para cuando solo
   se necesita la frase. Devuelve "" si no hay que avisar. */
function advisorBackupWarningText(status) {
  var issue = advisorBackupWarning(status);
  if (!issue) return "";
  return issue.title + ". " + issue.text;
}

/* Tarjeta de Inicio. Reutiliza las clases y el botón data-action="backup"
   que ya existen, así no hace falta tocar styles.css ni el gestor de
   clics. opts.formatDate es opcional: una función que recibe la fecha
   ISO de la última copia y devuelve cómo mostrarla (por ejemplo, el
   dateText de la app); sin ella se muestra la fecha tal cual.
   Devuelve "" si no hay que avisar. */
function backupWarningCardHtml(status, opts) {
  if (!status || !status.show) return "";
  var options = opts || {};
  var detail = "";
  if (status.reason === "never") {
    detail = "Aún no has confirmado ninguna copia cifrada.";
  } else if (status.reason === "overdue") {
    detail = "Han pasado " + status.daysSinceLastBackup + " días desde la última copia confirmada.";
    if (options.lastBackupAt) {
      var shown = typeof options.formatDate === "function"
        ? options.formatDate(String(options.lastBackupAt).slice(0, 10))
        : String(options.lastBackupAt).slice(0, 10);
      detail += " Última copia: " + esc(shown) + ".";
    }
  }
  /* "detail" ya lleva escapado lo único dinámico (la fecha formateada);
     el resto son textos internos fijos, así que no se escapa de nuevo
     para no duplicar el escape. */
  return '<section class="card expiry-alert expired-alert backup-reminder-card">' +
    '<div class="section-head"><div><h3>Es hora de guardar una copia</h3><p>' + detail + '</p></div>' +
    '<button class="btn primary" data-action="backup">Crear copia cifrada</button></div>' +
    '<small class="muted">Recordatorio local: se muestra al abrir Mi Día; no se genera ninguna copia automáticamente.</small></section>';
}

/* ---------- Guardar la fecha de la última copia ---------- */

/* Fecha ISO (con hora) de este momento, lista para guardar en
   settings.lastBackupAt. */
function backupConfirmedAt() {
  return new Date().toISOString();
}

/* Sella la fecha de la última copia confirmada en los ajustes y devuelve
   el valor anterior ("" si no había), por si al guardar falla y hay que
   restaurarlo. No toca nada más: la copia en sí ya se descargó antes. */
function markBackupConfirmed(settings) {
  var previous = (settings && settings.lastBackupAt) || "";
  if (settings && typeof settings === "object") {
    settings.lastBackupAt = backupConfirmedAt();
  }
  return previous;
}

window.MiDiaBackup97 = Object.freeze({
  VERSION: VERSION,
  BACKUP_WARNING_DAYS: BACKUP_WARNING_DAYS,
  backupWarningStatus: backupWarningStatus,
  hasUserData: hasUserData,
  backupWarningText: backupWarningText,
  backupWarningCardHtml: backupWarningCardHtml,
  advisorBackupWarning: advisorBackupWarning,
  advisorBackupWarningText: advisorBackupWarningText,
  backupConfirmedAt: backupConfirmedAt,
  markBackupConfirmed: markBackupConfirmed,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { DATA_COLLECTIONS: DATA_COLLECTIONS, daysSince: daysSince, isoToDays: isoToDays }
});

})();
