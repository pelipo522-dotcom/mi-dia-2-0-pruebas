function plural(n,sing,plur){return Number(n)===1?sing:plur}
/* Mi Todo — Aviso de copia de seguridad (test.97).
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

/* Punto 4 (test.105): umbral del aviso de instantánea compartida a
   Archivos. Si la última instantánea compartida (o copia confirmada en
   Archivos) tiene MÁS de 7 días, Inicio avisa. Es un aviso distinto y
   anterior al de copia manual de 30 días: cuando el de 30 días ya se
   está mostrando, este se calla para no duplicar (ver
   snapshotShareWarningStatus, opción backupWarningShowing). */
var SNAPSHOT_SHARE_WARNING_DAYS = 7;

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
  "storePrices", "trash", "favoriteQuotes",
  /* test.106 (BQ-2): sin estas, una biblioteca de Audiolibro llena
     no contaba como "datos que proteger" y no saltaba ningún aviso
     de copia. */
  "audiobooks", "music", "decideOptions", "gasFavorites", "notes",
  /* test.159: memoria y vida también son datos que proteger. */
  "conversationNotes", "favorsLoans", "dayMemories", "timeCapsules", "countdowns",
  /* Auditoría test.160: faltaban los módulos 149-152; con solo
     medicinas/salud/cumpleaños/plantas/documentos/garantías/ideas
     no saltaba ningún aviso de copia. */
  "medicines", "healthEntries", "birthdays", "plants", "warranties",
  "idDocuments", "ideas"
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
    '<small class="muted">Recordatorio local: se muestra al abrir Mi Todo. Las instantáneas automáticas internas viven dentro de la app y no sustituyen a esta copia en Archivos.</small></section>';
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
    settings.lastFilesCopyAt = settings.lastBackupAt;
  }
  return previous;
}



/* ---------- Instantánea compartida a Archivos (punto 4, test.105) ---------- */

/* Fecha efectiva de la última copia que salió de la app hacia Archivos:
   la más reciente entre la instantánea compartida
   (settings.lastSnapshotSharedAt) y la copia manual confirmada
   (settings.lastBackupAt / settings.lastFilesCopyAt). Así, hacer la
   copia manual también pone a cero este aviso y no se duplica el
   recordatorio de 30 días. Devuelve {at, source} o null si nunca. */
function lastFilesCopy(input) {
  var opts = input || {};
  var candidates = [
    { at: opts.lastSnapshotSharedAt, source: "snapshot" },
    { at: opts.lastFilesCopyAt, source: "copy" },
    { at: opts.lastBackupAt, source: "copy" }
  ].filter(function (c) { return isoToDays(c.at) !== null; });
  if (!candidates.length) return null;
  candidates.sort(function (a, b) { return isoToDays(b.at) - isoToDays(a.at); });
  return candidates[0];
}

/* snapshotShareWarningStatus({lastSnapshotSharedAt, lastBackupAt,
   lastFilesCopyAt, hasData, todayIso, dismissedUntil, neverHintSeen,
   backupWarningShowing}):
   - sin datos: no avisa ("no-data").
   - nunca se compartió ninguna instantánea ni copia y hay datos:
     aviso suave UNA vez ("never"), hasta que se descarta
     (neverHintSeen) o se comparte algo.
   - la última salida a Archivos tiene más de 7 días: avisa
     ("overdue"), salvo que se haya descartado hasta una fecha futura
     (dismissedUntil, descarte temporal) o que ya se esté mostrando el
     aviso de copia de 30 días (backupWarningShowing), para no
     duplicar avisos de copia en Inicio. */
function snapshotShareWarningStatus(input) {
  var opts = input || {};
  var last = lastFilesCopy(opts);
  var days = last ? daysSince(last.at, opts.todayIso) : null;
  var base = {
    show: false, reason: "ok", daysSinceLastShared: days,
    lastSharedAt: last ? last.at : "", source: last ? last.source : "",
    thresholdDays: SNAPSHOT_SHARE_WARNING_DAYS
  };
  if (!opts.hasData) { base.reason = "no-data"; return base; }
  if (!last) {
    if (opts.backupWarningShowing) { base.reason = "covered-by-backup-warning"; return base; }
    if (opts.neverHintSeen) { base.reason = "never-seen"; return base; }
    base.show = true; base.reason = "never"; return base;
  }
  if (days === null || days <= SNAPSHOT_SHARE_WARNING_DAYS) return base;
  if (opts.backupWarningShowing) { base.reason = "covered-by-backup-warning"; return base; }
  if (opts.dismissedUntil && isoToDays(opts.dismissedUntil) !== null &&
      isoToDays(opts.dismissedUntil) > isoToDays(opts.todayIso || todayIso())) {
    base.reason = "dismissed"; return base;
  }
  base.show = true; base.reason = "overdue"; return base;
}

/* Tarjeta de Inicio del aviso de 7 días. Declara el umbral en la
   propia tarjeta, es descartable (botón data-action que conecta
   app.js: pospone el aviso) y lleva a Ajustes, donde están las
   instantáneas con su botón «Guardar en Archivos». */
function snapshotShareWarningCardHtml(status, opts) {
  if (!status || !status.show) return "";
  var options = opts || {};
  var detail;
  if (status.reason === "never") {
    detail = "Todavía no has compartido ninguna instantánea a Archivos. Las instantáneas automáticas viven dentro de la app: si pierdes el móvil, se pierden con ella. Comparte una a Archivos cuando puedas; a partir de entonces te avisaremos si pasan más de " +
      SNAPSHOT_SHARE_WARNING_DAYS + " días sin compartir otra.";
  } else {
    detail = "Han pasado " + status.daysSinceLastShared + " días desde la última " +
      (status.source === "snapshot" ? "instantánea compartida a Archivos" : "copia guardada en Archivos") +
      " (avisamos cuando pasan más de " + SNAPSHOT_SHARE_WARNING_DAYS + " días).";
    if (status.lastSharedAt) {
      var shown = typeof options.formatDate === "function"
        ? options.formatDate(String(status.lastSharedAt).slice(0, 10))
        : String(status.lastSharedAt).slice(0, 10);
      detail += " Última vez: " + esc(shown) + ".";
    }
    detail += " Las instantáneas internas no sustituyen a la copia en Archivos.";
  }
  return '<section class="card expiry-alert snapshot-share-card">' +
    '<div class="section-head"><div><h3>Guarda una instantánea en Archivos</h3><p>' + detail + '</p></div></div>' +
    '<div class="toolbar"><button class="btn primary" data-go="settings">Ir a las instantáneas</button>' +
    '<button class="btn secondary" data-action="dismiss-snapshot-share-warning">Ahora no</button></div>' +
    '<small class="muted">Aviso local y descartable: «Ahora no» lo pospone una semana' +
    (status.reason === "never" ? " y este aviso suave de primera vez no se repetirá" : "") +
    '. Es distinto del recordatorio de copia manual de 30 días, que sigue en Ajustes.</small></section>';
}

/* Sella en los ajustes que una instantánea se ha compartido hacia
   Archivos (hoja de compartir completada o descarga iniciada: iOS no
   permite saber si se eligió Archivos, y la interfaz lo declara así).
   También actualiza lastFilesCopyAt. Devuelve los valores anteriores
   para poder revertir si el guardado falla. */
function markSnapshotShared(settings) {
  var previous = {
    lastSnapshotSharedAt: (settings && settings.lastSnapshotSharedAt) || "",
    lastFilesCopyAt: (settings && settings.lastFilesCopyAt) || ""
  };
  if (settings && typeof settings === "object") {
    var now = backupConfirmedAt();
    settings.lastSnapshotSharedAt = now;
    settings.lastFilesCopyAt = now;
  }
  return previous;
}

/* Sella que una copia (manual confirmada o respaldo previo) quedó en
   Archivos, sin tocar la fecha de instantánea compartida. */
function markFilesCopySaved(settings) {
  var previous = (settings && settings.lastFilesCopyAt) || "";
  if (settings && typeof settings === "object") settings.lastFilesCopyAt = backupConfirmedAt();
  return previous;
}

/* ---------- Copia parcial declarada (test.106, BQ-2) ----------
   La copia cifrada a Archivos admite 40 MB de adjuntos por archivo
   (límite prudente de memoria en iPhone, security.js). Antes, con
   la biblioteca de 72 temas por encima, la copia moría entera: ni
   siquiera los datos salían del móvil. Ahora la copia de datos
   NUNCA muere por la biblioteca: planPartialBackup decide, solo con
   metadatos (sin leer ningún adjunto), qué entra y qué queda fuera,
   y lo excluido se declara antes de crear la copia y dentro de la
   propia copia (partialBackupDeclaration). Prioridad: primero los
   adjuntos que no son PDF de Audiolibro (fotos, voz, documentos:
   suelen ser únicos), después los PDF de Audiolibro, en orden de
   antigüedad dentro de cada grupo; si uno no cabe se prueba el
   siguiente, para aprovechar el espacio. Al restaurar una copia
   parcial en un dispositivo que aún tiene los excluidos, se
   conservan (db.js replaceEncryptedSnapshot con
   keepExistingAttachments); si no están, se declara cuáles faltan. */
var BACKUP_ATTACHMENT_LIMIT_BYTES = 40 * 1024 * 1024;
var BACKUP_ATTACHMENT_WARN_BYTES = 30 * 1024 * 1024;
/* Máximo de adjuntos que entran en una copia (formato/restauración).
   Auditoría 4 (E-7): por encima de 5.000 adjuntos la copia de datos
   sigue siendo posible: el plan incluye hasta este límite (y el de
   tamaño) y declara el resto como parcial, nunca lanza antes de
   planificar. */
var BACKUP_ATTACHMENT_LIMIT_COUNT = 5000;
/* Excluidos que la declaración dentro de la copia puede nombrar uno
   a uno; si hubiera más, se declara el total y que la lista va
   recortada (declarationTruncated), nunca en silencio. */
var PARTIAL_DECLARATION_MAX_EXCLUDED = 20000;

function attachmentIdSet(value) {
  var set = new Set();
  if (!value) return set;
  if (typeof value.forEach === "function") {
    value.forEach(function (id) { if (typeof id === "string" && id) set.add(id); });
  }
  return set;
}

/* Totales de TODOS los adjuntos (no solo Audiolibro) desde sus
   metadatos: es la cifra que deben usar los avisos previos. */
function attachmentTotals(items, audiobookAttachmentIds) {
  var audiobookIds = attachmentIdSet(audiobookAttachmentIds);
  var totals = {
    count: 0, totalBytes: 0,
    audiobookCount: 0, audiobookBytes: 0,
    otherCount: 0, otherBytes: 0,
    invalidCount: 0,
    limitBytes: BACKUP_ATTACHMENT_LIMIT_BYTES,
    warnBytes: BACKUP_ATTACHMENT_WARN_BYTES,
    limitCount: BACKUP_ATTACHMENT_LIMIT_COUNT,
    overWarn: false, overLimit: false, overCount: false
  };
  (Array.isArray(items) ? items : []).forEach(function (item) {
    if (!item || typeof item.id !== "string" || !item.id ||
        !Number.isSafeInteger(item.size) || item.size < 0) {
      totals.invalidCount++;
      return;
    }
    totals.count++;
    totals.totalBytes += item.size;
    if (audiobookIds.has(item.id) || item.isAudiobook) {
      totals.audiobookCount++;
      totals.audiobookBytes += item.size;
    } else {
      totals.otherCount++;
      totals.otherBytes += item.size;
    }
  });
  totals.overWarn = totals.totalBytes > totals.warnBytes;
  totals.overLimit = totals.totalBytes > totals.limitBytes;
  totals.overCount = totals.count > totals.limitCount;
  return totals;
}

function planPartialBackup(items, options) {
  var opts = options || {};
  var limitBytes = Number.isSafeInteger(opts.limitBytes) && opts.limitBytes > 0
    ? opts.limitBytes
    : BACKUP_ATTACHMENT_LIMIT_BYTES;
  var limitCount = Number.isSafeInteger(opts.limitCount) && opts.limitCount > 0
    ? opts.limitCount
    : BACKUP_ATTACHMENT_LIMIT_COUNT;
  var audiobookIds = attachmentIdSet(opts.audiobookAttachmentIds);
  var totals = attachmentTotals(items, audiobookIds);
  var valid = [], excluded = [];
  (Array.isArray(items) ? items : []).forEach(function (item) {
    if (!item || typeof item.id !== "string" || !item.id ||
        !Number.isSafeInteger(item.size) || item.size < 0) {
      excluded.push({
        id: item && typeof item.id === "string" ? item.id : "",
        documentId: item && typeof item.documentId === "string" ? item.documentId : "",
        name: String((item && item.name) || "archivo").slice(0, 255),
        size: 0,
        isAudiobook: !!(item && (audiobookIds.has(item.id) || item.isAudiobook)),
        reason: "metadatos no válidos"
      });
      return;
    }
    valid.push({
      id: item.id,
      documentId: typeof item.documentId === "string" ? item.documentId : "",
      name: String(item.name || "archivo").slice(0, 255),
      size: item.size,
      createdAt: String(item.createdAt || ""),
      isAudiobook: audiobookIds.has(item.id) || !!item.isAudiobook
    });
  });
  var ordered = valid.slice().sort(function (a, b) {
    if (a.isAudiobook !== b.isAudiobook) return a.isAudiobook ? 1 : -1;
    var byDate = a.createdAt.localeCompare(b.createdAt);
    if (byDate) return byDate;
    return a.name.localeCompare(b.name, "es");
  });
  var included = [], includedBytes = 0;
  ordered.forEach(function (item) {
    if (included.length < limitCount && includedBytes + item.size <= limitBytes) {
      included.push(item);
      includedBytes += item.size;
    } else {
      var byCount = included.length >= limitCount;
      excluded.push({
        id: item.id,
        documentId: item.documentId,
        name: item.name,
        size: item.size,
        isAudiobook: item.isAudiobook,
        reason: byCount
          ? "adjunto fuera del límite de " + limitCount + " archivos por copia"
          : (item.isAudiobook
            ? "PDF de Audiolibro que no cabe en el límite de 40 MB de adjuntos por copia"
            : "adjunto que no cabe en el límite de 40 MB de adjuntos por copia")
      });
    }
  });
  var excludedBytes = excluded.reduce(function (sum, item) { return sum + item.size; }, 0);
  var excludedAudiobooks = excluded.filter(function (item) { return item.isAudiobook; });
  return {
    partial: excluded.length > 0,
    limitBytes: limitBytes,
    limitCount: limitCount,
    totalCount: totals.count + totals.invalidCount,
    included: included,
    includedIds: included.map(function (item) { return item.id; }),
    excluded: excluded,
    excludedIds: excluded.map(function (item) { return item.id; }).filter(Boolean),
    includedBytes: includedBytes,
    excludedBytes: excludedBytes,
    totalBytes: totals.totalBytes,
    totals: totals,
    excludedAudiobookCount: excludedAudiobooks.length,
    excludedAudiobookBytes: excludedAudiobooks.reduce(function (sum, item) { return sum + item.size; }, 0),
    excludedOtherCount: excluded.length - excludedAudiobooks.length
  };
}

/* Declaración que viaja DENTRO de la copia cifrada (payload.partialBackup)
   para que al restaurarla se sepa exactamente qué quedó fuera. Solo
   nombres/tamaños de adjuntos, dentro del cifrado de la copia. */
function sanitizeExcludedItem(item) {
  return {
    id: String((item && item.id) || "").slice(0, 256),
    documentId: String((item && item.documentId) || "").slice(0, 256),
    name: String((item && item.name) || "archivo").slice(0, 255),
    size: item && Number.isSafeInteger(item.size) && item.size >= 0 ? item.size : 0,
    isAudiobook: !!(item && item.isAudiobook),
    reason: String((item && item.reason) || "").slice(0, 200)
  };
}

function partialBackupDeclaration(plan) {
  if (!plan || !plan.partial) return null;
  var excluded = plan.excluded.slice(0, PARTIAL_DECLARATION_MAX_EXCLUDED)
    .map(sanitizeExcludedItem);
  return {
    partial: true,
    limitBytes: plan.limitBytes,
    limitCount: plan.limitCount || BACKUP_ATTACHMENT_LIMIT_COUNT,
    includedCount: plan.included.length,
    includedBytes: plan.includedBytes,
    excludedCount: plan.excluded.length,
    excludedBytes: plan.excludedBytes,
    declarationTruncated: plan.excluded.length > excluded.length,
    excluded: excluded
  };
}

/* Fusiona una declaración parcial (del plan por tamaño/conteo) con
   adjuntos excluidos por otro motivo —p. ej. los de una instantánea
   exportada que ya no están en el dispositivo o están dañados
   (db.js getAutoSnapshotPayload excludedAttachments)— para que la
   parcialidad conste DENTRO del archivo exportado igual que en la
   copia manual (auditoría 4, seguridad E-1). Sin duplicar ids: el
   motivo más concreto (ausente/dañado) manda sobre el del plan.
   Devuelve null si no hay nada que declarar. */
function mergePartialBackupDeclaration(declaration, extraExcluded, options) {
  var opts = options || {};
  var base = sanitizePartialBackupDeclaration(declaration);
  var byId = new Map(), anonymous = [];
  function add(item, override) {
    if (!item || typeof item !== "object") return;
    var clean = sanitizeExcludedItem(item);
    if (!clean.id) { anonymous.push(clean); return; }
    if (override || !byId.has(clean.id)) {
      var previous = byId.get(clean.id);
      if (previous) {
        clean = {
          id: clean.id,
          documentId: clean.documentId || previous.documentId,
          name: clean.name !== "archivo" ? clean.name : previous.name,
          size: clean.size || previous.size,
          isAudiobook: clean.isAudiobook || previous.isAudiobook,
          reason: clean.reason || previous.reason
        };
      }
      byId.set(clean.id, clean);
    }
  }
  if (base) base.excluded.forEach(function (item) { add(item, false); });
  (Array.isArray(extraExcluded) ? extraExcluded : []).forEach(function (item) {
    add(item, true);
  });
  var all = Array.from(byId.values()).concat(anonymous);
  if (!all.length && !base) return null;
  var excluded = all.slice(0, PARTIAL_DECLARATION_MAX_EXCLUDED);
  return {
    partial: true,
    limitBytes: base ? base.limitBytes : BACKUP_ATTACHMENT_LIMIT_BYTES,
    limitCount: base ? base.limitCount : BACKUP_ATTACHMENT_LIMIT_COUNT,
    includedCount: Number.isSafeInteger(opts.includedCount) && opts.includedCount >= 0
      ? opts.includedCount : (base ? base.includedCount : 0),
    includedBytes: Number.isSafeInteger(opts.includedBytes) && opts.includedBytes >= 0
      ? opts.includedBytes : (base ? base.includedBytes : 0),
    excludedCount: Math.max(all.length, base ? base.excludedCount : 0),
    excludedBytes: all.reduce(function (sum, item) { return sum + item.size; }, 0),
    declarationTruncated: all.length > excluded.length ||
      !!(base && base.declarationTruncated),
    excluded: excluded
  };
}

/* Valida/sanea una declaración leída de una copia al restaurar. */
function sanitizePartialBackupDeclaration(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.partial !== true ||
      !Array.isArray(raw.excluded)) return null;
  var excluded = raw.excluded.slice(0, PARTIAL_DECLARATION_MAX_EXCLUDED).filter(function (item) {
    return item && typeof item === "object" && !Array.isArray(item);
  }).map(sanitizeExcludedItem);
  var declaredCount = Number.isSafeInteger(raw.excludedCount) && raw.excludedCount >= 0
    ? raw.excludedCount : excluded.length;
  return {
    partial: true,
    limitBytes: Number.isSafeInteger(raw.limitBytes) && raw.limitBytes > 0
      ? raw.limitBytes : BACKUP_ATTACHMENT_LIMIT_BYTES,
    limitCount: Number.isSafeInteger(raw.limitCount) && raw.limitCount > 0
      ? raw.limitCount : BACKUP_ATTACHMENT_LIMIT_COUNT,
    includedCount: Number.isSafeInteger(raw.includedCount) && raw.includedCount >= 0 ? raw.includedCount : 0,
    includedBytes: Number.isSafeInteger(raw.includedBytes) && raw.includedBytes >= 0 ? raw.includedBytes : 0,
    excludedCount: Math.max(declaredCount, excluded.length),
    excludedBytes: excluded.reduce(function (sum, item) { return sum + item.size; }, 0),
    declarationTruncated: !!raw.declarationTruncated || declaredCount > excluded.length,
    excluded: excluded
  };
}

/* Texto exacto para avisar ANTES de crear la copia parcial (diálogo
   de confirmación propio de la app). "" si no es
   parcial: la copia completa no necesita este aviso. */
function partialBackupWarningText(plan) {
  if (!plan || !plan.partial) return "";
  var parts = [];
  if (plan.excludedAudiobookCount) {
    parts.push(plan.excludedAudiobookCount + " PDF de Audiolibro (" +
      snapshotBytesText(plan.excludedAudiobookBytes) + ")");
  }
  if (plan.excludedOtherCount) {
    parts.push(plan.excludedOtherCount+" "+plural(plan.excludedOtherCount,"adjunto","adjuntos")+" más");
  }
  return "Tus adjuntos ocupan " + snapshotBytesText(plan.totalBytes) +
    " en total (" + (plan.totalCount || plan.included.length + plan.excluded.length) +
    " " + plural(plan.totalCount || plan.included.length + plan.excluded.length, "archivo", "archivos") + ") y una copia admite " + snapshotBytesText(plan.limitBytes) +
    " y " + (plan.limitCount || BACKUP_ATTACHMENT_LIMIT_COUNT) +
    " archivos de adjuntos. La copia se creará igualmente con todos tus datos y " +
    plan.included.length+" "+plural(plan.included.length,"adjunto","adjuntos")+" (" + snapshotBytesText(plan.includedBytes) +
    "); quedarán fuera " + parts.join(" y ") +
    ", declarado dentro de la propia copia. Si restauras esta copia en este dispositivo, los archivos que ya estén aquí se conservan; en un dispositivo nuevo faltarían los excluidos y tendrías que volver a añadirlos.";
}

/* Texto exacto tras restaurar una copia parcial, según lo que la
   restauración conservó en el dispositivo y lo que falta. */
function partialRestoreResultText(declaration, result) {
  if (!declaration || !declaration.partial) return "";
  var missing = result && Array.isArray(result.missingDeclaredAttachments)
    ? result.missingDeclaredAttachments.length : 0;
  var kept = result && Number.isSafeInteger(result.keptAttachmentCount)
    ? result.keptAttachmentCount : 0;
  var text = "Era una copia parcial: " + declaration.excludedCount+" "+plural(declaration.excludedCount,"adjunto","adjuntos")+" "+(declaration.excludedCount===1?"quedó":"quedaron")+" fuera al crearla (" + snapshotBytesText(declaration.excludedBytes) + ").";
  if (kept) text += " Se han conservado " + kept+" "+plural(kept,"archivo","archivos")+" que ya estaban en este dispositivo.";
  if (missing) {
    text += " Faltan " + missing + " de los excluidos porque no estaban en este dispositivo: vuelve a añadirlos si los necesitas (por ejemplo, los PDF de Audiolibro).";
  } else if (declaration.excludedCount) {
    text += " Todos los excluidos ya estaban en este dispositivo y se han conservado.";
  }
  return text;
}

/* ---------- Cuarentena (B-07): textos para la interfaz ---------- */

/* Frase de aviso cuando hay registros dañados apartados en
   cuarentena (db.js, getQuarantine). Devuelve "" si no hay ninguno.
   Nunca incluye contenido personal: de un registro dañado solo se
   conoce el tipo, el identificador y el motivo. */
function quarantineWarningText(entries) {
  var list = Array.isArray(entries) ? entries : [];
  if (!list.length) return "";
  var attachments = list.filter(function (e) { return e && e.kind === "attachment"; }).length;
  var vault = list.filter(function (e) { return e && e.kind === "vault-entry"; }).length;
  var parts = [];
  if (attachments) parts.push(attachments + (attachments === 1 ? " archivo adjunto dañado" : " archivos adjuntos dañados"));
  if (vault) parts.push(vault + (vault === 1 ? " entrada de la Bóveda dañada" : " entradas de la Bóveda dañadas"));
  return "Se han apartado en cuarentena " + parts.join(" y ") +
    ". El resto de tus datos funciona con normalidad y los registros dañados no se han borrado: puedes revisarlos o eliminarlos cuando quieras. Las copias de seguridad los excluyen declarándolo.";
}

/* Tarjeta de Inicio para la cuarentena. Reutiliza clases existentes
   y el botón data-action="quarantine" que conecta el coordinador.
   Devuelve "" si no hay registros en cuarentena. */
function quarantineCardHtml(entries) {
  var text = quarantineWarningText(entries);
  if (!text) return "";
  return '<section class="card expiry-alert expired-alert quarantine-card">' +
    '<div class="section-head"><div><h3>Registros dañados en cuarentena</h3><p>' + esc(text) + '</p></div>' +
    '<button class="btn secondary" data-action="quarantine">Revisar</button></div></section>';
}

/* ---------- Instantáneas automáticas internas (punto 6) ---------- */

/* Texto exacto del límite que la interfaz debe comunicar: iOS no
   deja escribir en silencio en Archivos, así que la copia automática
   es interna y no sustituye a la copia manual. */
function autoSnapshotLimitText() {
  return "Mi Todo guarda las últimas 5 instantáneas cifradas automáticas dentro de la propia app en este dispositivo (al abrirla y tras guardar cambios). " +
    "No duplican tus archivos: guardan tus datos y referencias a los adjuntos, así que siguen siendo 5 aunque tu biblioteca de Audiolibro sea grande; a cambio, restaurar una instantánea recupera los datos y los archivos que sigan en este dispositivo, pero no resucita un PDF que hayas borrado después. " +
    "iOS no permite que una app web guarde archivos en Archivos sin que tú lo confirmes, así que ninguna copia automática llega sola a Archivos: para eso, comparte una instantánea o crea la copia cifrada manual. " +
    "Si borras la app o pierdes el móvil, las instantáneas internas se pierden con ella.";
}

/* Texto exacto tras restaurar una instantánea por referencia, según
   lo conservado/ausente/cambiado que devuelva db.js. "" si no hay
   nada que declarar. */
function snapshotRestoreResultText(result) {
  if (!result) return "";
  var parts = [];
  var missing = Array.isArray(result.missingAttachments) ? result.missingAttachments.length : 0;
  var changed = Array.isArray(result.changedAttachments) ? result.changedAttachments.length : 0;
  var kept = Number.isSafeInteger(result.keptAttachmentCount) ? result.keptAttachmentCount : 0;
  if (missing) {
    parts.push(missing+" "+plural(missing,"archivo","archivos")+" de la instantánea "+(missing===1?"ya no estaba en este dispositivo y no se ha podido recuperar":"ya no estaban en este dispositivo y no se han podido recuperar")+" desde ella (las instantáneas no duplican los archivos): vuelve a añadirlos si los necesitas");
  }
  if (changed) {
    parts.push(changed+" "+plural(changed,"archivo","archivos")+" "+(changed===1?"había cambiado desde la instantánea y se ha conservado su versión actual":"habían cambiado desde la instantánea y se ha conservado su versión actual"));
  }
  if (kept) {
    parts.push("se han conservado " + kept+" "+plural(kept,"archivo","archivos")+" añadidos después de la instantánea");
  }
  if (!parts.length) return "";
  return "Aviso: " + parts.join("; ") + ".";
}

function snapshotReasonLabel(reason) {
  return {
    "apertura": "Al abrir Mi Todo",
    "guardado": "Tras guardar cambios",
    "antes-de-restaurar": "Antes de restaurar",
    "manual": "Manual"
  }[reason] || "Automática";
}

function snapshotBytesText(bytes) {
  var value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return "";
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1).replace(".", ",") + " KB";
  return (value / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

/* Programador de instantáneas: la interfaz lo crea una vez tras
   desbloquear y llama a notify("apertura") al abrir y a
   notify("guardado") tras cada guardado correcto. Agrupa ráfagas
   de guardados (debounce) y no crea instantáneas de guardado más
   a menudo que minIntervalMs, para no bloquear la interfaz ni
   llenar el almacenamiento. Nunca traga errores: van a onError
   (la interfaz los muestra) y quedan en lastError().
   opts: { create(reason) -> Promise, onError(error), onCreated(result),
           delayMs (def. 4000), minIntervalMs (def. 5 min),
           now, setTimeoutFn, clearTimeoutFn } — inyectables en pruebas. */
function createAutoSnapshotScheduler(opts) {
  var options = opts || {};
  if (typeof options.create !== "function") throw new Error("Falta la función que crea la instantánea automática.");
  var delayMs = Number.isFinite(options.delayMs) && options.delayMs >= 0 ? options.delayMs : 4000;
  var minIntervalMs = Number.isFinite(options.minIntervalMs) && options.minIntervalMs >= 0 ? options.minIntervalMs : 5 * 60 * 1000;
  var now = typeof options.now === "function" ? options.now : function () { return Date.now(); };
  var setTimer = typeof options.setTimeoutFn === "function" ? options.setTimeoutFn : function (fn, ms) { return setTimeout(fn, ms); };
  var clearTimer = typeof options.clearTimeoutFn === "function" ? options.clearTimeoutFn : function (id) { clearTimeout(id); };
  var timer = null;
  var pendingReason = null;
  var running = false;
  var lastCreatedAt = 0;
  var lastError = null;

  function schedule(ms) {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(function () { timer = null; run(); }, ms);
  }

  function run() {
    if (running || !pendingReason) return Promise.resolve(null);
    var reason = pendingReason;
    pendingReason = null;
    running = true;
    return Promise.resolve()
      .then(function () { return options.create(reason); })
      .then(function (result) {
        running = false;
        if (result && result.created) lastCreatedAt = now();
        if (typeof options.onCreated === "function") options.onCreated(result);
        if (pendingReason) schedule(delayMs);
        return result;
      }, function (error) {
        running = false;
        lastError = error;
        if (typeof options.onError === "function") options.onError(error);
        else console.error("Instantánea automática:", error);
        if (pendingReason) schedule(delayMs);
        return null;
      });
  }

  return Object.freeze({
    notify: function (reason) {
      var valid = ["apertura", "guardado", "antes-de-restaurar", "manual"].includes(reason) ? reason : "guardado";
      // Apertura y manual no esperan al intervalo mínimo; el guardado sí.
      if (valid === "guardado" && lastCreatedAt && now() - lastCreatedAt < minIntervalMs) {
        pendingReason = pendingReason || valid;
        schedule(minIntervalMs - (now() - lastCreatedAt));
        return;
      }
      pendingReason = valid === "guardado" && pendingReason && pendingReason !== "guardado" ? pendingReason : valid;
      schedule(valid === "guardado" ? delayMs : 0);
    },
    flush: function () {
      if (timer !== null) { clearTimer(timer); timer = null; }
      return run();
    },
    cancel: function () {
      if (timer !== null) { clearTimer(timer); timer = null; }
      pendingReason = null;
    },
    pending: function () { return pendingReason !== null || timer !== null || running; },
    lastError: function () { return lastError; }
  });
}

window.MiDiaBackup97 = Object.freeze({
  VERSION: VERSION,
  BACKUP_WARNING_DAYS: BACKUP_WARNING_DAYS,
  SNAPSHOT_SHARE_WARNING_DAYS: SNAPSHOT_SHARE_WARNING_DAYS,
  snapshotShareWarningStatus: snapshotShareWarningStatus,
  snapshotShareWarningCardHtml: snapshotShareWarningCardHtml,
  markSnapshotShared: markSnapshotShared,
  markFilesCopySaved: markFilesCopySaved,
  backupWarningStatus: backupWarningStatus,
  hasUserData: hasUserData,
  backupWarningText: backupWarningText,
  backupWarningCardHtml: backupWarningCardHtml,
  advisorBackupWarning: advisorBackupWarning,
  advisorBackupWarningText: advisorBackupWarningText,
  backupConfirmedAt: backupConfirmedAt,
  markBackupConfirmed: markBackupConfirmed,
  quarantineWarningText: quarantineWarningText,
  quarantineCardHtml: quarantineCardHtml,
  BACKUP_ATTACHMENT_LIMIT_BYTES: BACKUP_ATTACHMENT_LIMIT_BYTES,
  BACKUP_ATTACHMENT_WARN_BYTES: BACKUP_ATTACHMENT_WARN_BYTES,
  BACKUP_ATTACHMENT_LIMIT_COUNT: BACKUP_ATTACHMENT_LIMIT_COUNT,
  attachmentTotals: attachmentTotals,
  planPartialBackup: planPartialBackup,
  partialBackupDeclaration: partialBackupDeclaration,
  mergePartialBackupDeclaration: mergePartialBackupDeclaration,
  sanitizePartialBackupDeclaration: sanitizePartialBackupDeclaration,
  partialBackupWarningText: partialBackupWarningText,
  partialRestoreResultText: partialRestoreResultText,
  autoSnapshotLimitText: autoSnapshotLimitText,
  snapshotRestoreResultText: snapshotRestoreResultText,
  snapshotReasonLabel: snapshotReasonLabel,
  snapshotBytesText: snapshotBytesText,
  createAutoSnapshotScheduler: createAutoSnapshotScheduler,
  /* Expuestos solo para pruebas automatizadas (node --test / node --check). */
  _test: { DATA_COLLECTIONS: DATA_COLLECTIONS, daysSince: daysSince, isoToDays: isoToDays, lastFilesCopy: lastFilesCopy }
});

})();
