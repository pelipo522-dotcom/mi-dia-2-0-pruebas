/* Mi Todo — Viajes: presupuesto del viaje y cuenta atrás (test.96).
   Funciones puras sobre los datos que ya guarda la app, sin escribir
   nada y sin enviar nada a ningún servidor (LOPD: todo local y cifrado,
   como el resto de módulos).
   - tripBudgetSummary(project, transactions): gastos del viaje frente
     a su presupuesto. Suma dos fuentes que ya existen: los gastos
     anotados dentro del propio viaje (project.planItems con
     type "expense", los que se añaden desde "Presupuesto y gastos" en
     Viajes y proyectos) y los movimientos de Gastos vinculados a ese
     viaje con el campo tripId (ver nota sobre el vínculo más abajo).
   - nextTrip(projects, todayIso) / tripCountdownCardHtml(trip): el
     próximo viaje y su cuenta atrás en días.
   - Vista previa de PDF en la tarjeta del viaje (petición de Josemi:
     «que aparezca el PDF previsualizado desde fuera del viaje en
     sí»): selección de los PDF del viaje desde los METADATOS ligeros
     (sin leer ningún adjunto entero), estados de la miniatura
     (cargando / lista / error / demasiado grande), caché en memoria
     con límite y el HTML de la tarjeta. La generación de la imagen
     (descifrar ese único PDF y pintar su primera página con el
     PDF.js empaquetado) vive en app.js, que es quien tiene la clave
     y el DOM; aquí solo va la lógica pura y comprobable.
   NOTA SOBRE EL VÍNCULO gasto ↔ viaje (investigado en app.js):
   - projects YA tiene presupuesto: el esquema (app.js:68) incluye
     ["budget","Presupuesto (€)","number"] y ["start","Fecha de inicio",
     "date"], así que NO hace falta ningún campo nuevo en projects.
   - projectsPage YA suma los gastos de planItems y YA muestra
     presupuesto / gastado / disponible con barra; este módulo
     centraliza ese cálculo y le añade los movimientos de Gastos.
   - transactions NO tiene ningún campo de viaje o proyecto (app.js:59:
     Concepto, Tipo, Importe, Fecha, Categoría, Pagado por, Reparto,
     Mi porcentaje, Notas, Gasto fijo, Pegatina). Por eso se propone el
     vínculo mínimo: un campo nuevo opcional `tripId` en transactions
     que guarda el id del viaje (no su título). Se elige el id y no el
     título porque el título se puede repetir entre viajes y cambia al
     editarlo, mientras que el id es estable y no ambiguo; al ser
     opcional, los movimientos antiguos sin tripId simplemente no se
     vinculan a ningún viaje y nada de lo guardado se rompe. Un gasto
     anotado en el viaje (planItems) y un movimiento de Gastos con el
     mismo tripId son dos registros distintos: no registres el mismo
     gasto en los dos sitios o se contará dos veces.
   - El presupuesto es el coste total previsto del viaje, así que los
     importes se suman completos (sin aplicar el reparto de gastos
     compartidos): si un gasto compartido solo te corresponde en parte,
     anota en el viaje solo tu parte, o deja constancia en Notas. */
(function(){
"use strict";

var VERSION = 1;

/* ---------- Dependencias inyectables (con resguardo local) ---------- */
var deps = {};

function esc(s){
  if (deps.esc) return deps.esc(s);
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function moneyFmt(n){
  if (deps.money) return deps.money(n);
  return Number(n || 0).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
}
function dateFmt(iso){
  if (deps.dateText && iso) return deps.dateText(iso);
  return String(iso || "").slice(0, 10);
}
function todayIso(){
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function round2(n){
  return Math.round(Number(n) * 100) / 100;
}

/* ---------- Fechas ---------- */
/* Día válido "AAAA-MM-DD" como número de días UTC desde 1970-01-01,
   o null si no es válido (misma convención que tickets.js). */
function toDayNumber(iso){
  if (typeof iso !== "string") return null;
  var m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var day = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  var check = new Date(day);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() !== Number(m[2]) - 1 || check.getUTCDate() !== Number(m[3])) return null;
  return Math.floor(day / 86400000);
}

/* Días que faltan desde todayIso hasta dateIso: 0 es hoy, 1 es mañana,
   un número negativo es una fecha ya pasada. null si alguna fecha no
   es válida. */
function daysUntil(dateIso, today){
  var target = toDayNumber(dateIso);
  var from = toDayNumber(today || todayIso());
  if (target === null || from === null) return null;
  return target - from;
}

/* Importe válido para sumar como gasto: número finito mayor que 0.
   Los importes no numéricos, cero o negativos no cuentan como gasto. */
function validExpenseAmount(value){
  var n = Number(value);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
}

/* ---------- 1. Presupuesto del viaje ---------- */
/* tripBudgetSummary(project, transactions) devuelve:
   { budget, spent, remaining, pct, planExpenses, linkedExpenses,
     totalExpenses }
   - budget: el presupuesto del viaje (project.budget) o 0 si no hay.
   - spent: gastos anotados en el viaje (planItems type "expense") +
     movimientos de Gastos con tripId igual al id del viaje.
   - remaining: budget - spent (negativo si se ha superado).
   - pct: porcentaje gastado del presupuesto con un decimal, o null
     cuando el viaje no tiene presupuesto (no se puede calcular).
   - planExpenses / linkedExpenses / totalExpenses: número de gastos
     contados en cada fuente y en total.
   No modifica los datos recibidos. Un proyecto nulo o sin id devuelve
   todo a cero con pct null. */
function tripBudgetSummary(project, transactions){
  var out = { budget: 0, spent: 0, remaining: 0, pct: null,
    planExpenses: 0, linkedExpenses: 0, totalExpenses: 0 };
  if (!project || typeof project !== "object") return out;
  var budget = Number(project.budget);
  out.budget = Number.isFinite(budget) && budget > 0 ? round2(budget) : 0;
  var spent = 0;
  var planItems = Array.isArray(project.planItems) ? project.planItems : [];
  for (var i = 0; i < planItems.length; i++){
    var entry = planItems[i] || {};
    if (entry.type !== "expense") continue;
    var amount = validExpenseAmount(entry.amount);
    if (amount > 0){
      spent += amount;
      out.planExpenses++;
    }
  }
  var projectId = String(project.id || "");
  if (projectId){
    var list = Array.isArray(transactions) ? transactions : [];
    for (var j = 0; j < list.length; j++){
      var tx = list[j] || {};
      if (tx.type !== "Gasto") continue;
      if (String(tx.tripId || "") !== projectId) continue;
      var linked = validExpenseAmount(tx.amount);
      if (linked > 0){
        spent += linked;
        out.linkedExpenses++;
      }
    }
  }
  out.spent = round2(spent);
  out.remaining = round2(out.budget - out.spent);
  out.pct = out.budget > 0 ? Math.round(out.spent / out.budget * 1000) / 10 : null;
  out.totalExpenses = out.planExpenses + out.linkedExpenses;
  return out;
}

/* ---------- 2. Cuenta atrás del viaje ---------- */
/* nextTrip(projects, todayIso): el próximo viaje. Un viaje cuenta
   cuando kind es "Viaje", tiene una fecha de inicio válida hoy o en
   el futuro y su estado no es "Cancelado" ni "Completado". Devuelve
   el viaje con la fecha de inicio más cercana (a igualdad de fecha,
   el primero por título) o null si no hay ningún viaje futuro. Un
   viaje ya empezado no es "próximo": su cuenta atrás ya pasó.
   No modifica los datos recibidos. */
function nextTrip(projects, today){
  var ref = toDayNumber(today || todayIso());
  if (ref === null) return null;
  var list = Array.isArray(projects) ? projects : [];
  var best = null;
  var bestDay = null;
  for (var i = 0; i < list.length; i++){
    var p = list[i] || {};
    if (p.kind !== "Viaje") continue;
    if (p.status === "Cancelado" || p.status === "Completado") continue;
    var start = toDayNumber(p.start);
    if (start === null || start < ref) continue;
    if (best === null || start < bestDay ||
        (start === bestDay && String(p.title || "") < String(best.title || ""))){
      best = p;
      bestDay = start;
    }
  }
  return best;
}

/* Texto de la cuenta atrás: "¡Hoy empieza …!", "Mañana empieza …"
   o "Faltan X días para …". Devuelve "" si no hay fecha válida o
   la fecha ya pasó. */
function countdownText(trip, today){
  if (!trip || typeof trip !== "object") return "";
  var days = daysUntil(trip.start, today);
  if (days === null || days < 0) return "";
  var title = String(trip.title || "tu viaje").trim() || "tu viaje";
  if (days === 0) return "¡Hoy empieza " + title + "!";
  if (days === 1) return "Mañana empieza " + title;
  return "Faltan " + days + " días para " + title;
}

/* ---------- Presentación ---------- */
/* tripCountdownCardHtml(trip, todayIso): tarjeta con la cuenta atrás
   de un viaje concreto. Devuelve "" si no hay viaje, si su fecha no
   es válida o si ya empezó. El botón lleva a Viajes y proyectos. */
function tripCountdownCardHtml(trip, today){
  if (!trip || typeof trip !== "object") return "";
  var days = daysUntil(trip.start, today);
  if (days === null || days < 0) return "";
  var text = countdownText(trip, today);
  var detail = [];
  if (trip.start) detail.push(dateFmt(trip.start));
  if (trip.end) detail.push("hasta " + dateFmt(trip.end));
  if (trip.place) detail.push(String(trip.place));
  var pill = days === 0 ? "¡Hoy!" : days === 1 ? "Mañana" : "En " + days + (days === 1 ? " día" : " días");
  return '<section class="card trip-countdown-card"><div class="section-head"><div><h3>✈️ ' + esc(text) + '</h3>' +
    '<p>' + esc(detail.join(" · ") || "Tu próximo viaje") + '</p></div>' +
    '<span class="pill">' + esc(pill) + '</span></div>' +
    '<div class="toolbar"><button class="btn secondary" data-go="projects">Ver Viajes y proyectos</button></div></section>';
}

/* tripCountdownHomeCard(projects, todayIso): busca el próximo viaje
   y devuelve su tarjeta, o "" si no hay ningún viaje futuro. Es lo
   que llama home() en app.js (mismo patrón que remindersHomeCard). */
function tripCountdownHomeCard(projects, today){
  var trip;
  try { trip = nextTrip(projects, today); }
  catch (e) { return ""; }
  if (!trip) return "";
  try { return tripCountdownCardHtml(trip, today); }
  catch (e) { return ""; }
}

/* tripBudgetHtml(project, transactions): bloque de presupuesto de un
   viaje con la misma estructura y clases que ya usa projectsPage
   (.project-budget y .project-budget-track, sin estilos nuevos).
   Devuelve "" si el viaje no tiene presupuesto ni gastos anotados.
   Si hay gastos pero no presupuesto, muestra lo gastado y avisa de
   que falta fijar el presupuesto. La barra nunca supera el 100 %. */
function tripBudgetHtml(project, transactions){
  var summary;
  try { summary = tripBudgetSummary(project, transactions); }
  catch (e) { return ""; }
  if (!project || typeof project !== "object") return "";
  if (summary.budget <= 0 && summary.spent <= 0) return "";
  var linkedLine = summary.linkedExpenses > 0
    ? '<p class="muted">' + summary.linkedExpenses + (summary.linkedExpenses === 1 ? " movimiento de Gastos vinculado a este viaje" : " movimientos de Gastos vinculados a este viaje") + ' · ' + summary.planExpenses + (summary.planExpenses === 1 ? " gasto anotado en el viaje" : " gastos anotados en el viaje") + '.</p>'
    : "";
  if (summary.budget <= 0){
    return '<div class="project-budget"><div><small>Presupuesto previsto</small><b>Sin presupuesto</b></div><div><small>Gastos anotados</small><b>' + esc(moneyFmt(summary.spent)) + '</b></div><div><small>Disponible</small><b>' + esc(moneyFmt(summary.remaining)) + '</b></div></div>' +
      '<p class="muted">Añade un presupuesto al editar el viaje para ver cuánto te queda.</p>' + linkedLine;
  }
  var width = Math.min(100, summary.pct === null ? 0 : summary.pct);
  var over = summary.remaining < 0;
  return '<div class="project-budget"><div><small>Presupuesto previsto</small><b>' + esc(moneyFmt(summary.budget)) + '</b></div><div><small>Gastos anotados</small><b>' + esc(moneyFmt(summary.spent)) + '</b></div><div><small>Disponible</small><b class="' + (over ? "negative" : "") + '">' + esc(moneyFmt(summary.remaining)) + '</b></div></div>' +
    '<div class="project-budget-track"><span style="width:' + width + '%"></span></div>' +
    (over ? '<p class="muted">Te has pasado del presupuesto por ' + esc(moneyFmt(-summary.remaining)) + '.</p>' : "") + linkedLine;
}

/* ---------- 3. Vista previa de PDF en la tarjeta del viaje ---------- */
/* Límites declarados de la vista previa:
   - Como máximo 3 miniaturas por tarjeta de viaje; si hay más PDF se
     declara cuántos quedan dentro del viaje (sin saturar la tarjeta).
   - No se genera miniatura de un PDF de más de 20 MB: generarla
     obligaría a descifrarlo entero en memoria en el iPhone. Se avisa
     en la tarjeta y el adjunto se sigue pudiendo abrir entero.
   - La miniatura se pinta a 360 px de ancho como máximo (y 520 px de
     alto), suficiente para reconocer la primera página en la tarjeta.
   - La caché en memoria guarda como máximo 24 miniaturas (LRU); no
     se guarda nada en disco ni se envía nada a ningún servidor. */
var PDF_PREVIEW_LIMIT = 3;
var PDF_PREVIEW_MAX_BYTES = 20 * 1024 * 1024;
var PDF_PREVIEW_CACHE_MAX = 24;
var PDF_PREVIEW_WIDTH = 360;
var PDF_PREVIEW_MAX_HEIGHT = 520;

/* ¿Es este metadato de adjunto un PDF? Manda el tipo MIME; solo si
   falta o es genérico se mira la extensión del nombre (Archivos de
   iOS a veces entrega el tipo vacío). Una imagen llamada «x.pdf» con
   tipo image/png NO cuenta como PDF. */
function isPdfAttachment(meta){
  if (!meta || typeof meta !== "object") return false;
  var type = String(meta.type || "").trim().toLowerCase();
  if (type && type !== "application/octet-stream") return type === "application/pdf";
  return /\.pdf$/i.test(String(meta.name || "").trim());
}

/* Identificadores bajo los que puede estar adjunto un archivo del
   viaje: el propio viaje y cada etapa/gasto (planItems). El primero
   es siempre el viaje. */
function tripAttachmentOwnerIds(project){
  if (!project || typeof project !== "object" || !project.id) return [];
  var ids = [String(project.id)];
  var items = Array.isArray(project.planItems) ? project.planItems : [];
  for (var i = 0; i < items.length; i++){
    if (items[i] && items[i].id) ids.push(String(items[i].id));
  }
  return ids;
}

/* selectTripPdfPreviews(project, attachments, limit): de los
   METADATOS de adjuntos (índice ligero de db.js; nunca el contenido)
   elige los PDF de este viaje. Orden: primero los adjuntos directos
   al viaje y después los de etapas/gastos en su orden, y dentro de
   cada grupo por fecha de adjunto y nombre. Devuelve
   { shown, total, hiddenCount } sin modificar los datos recibidos. */
function selectTripPdfPreviews(project, attachments, limit){
  var max = Number.isInteger(limit) && limit > 0 ? limit : PDF_PREVIEW_LIMIT;
  var ownerIds = tripAttachmentOwnerIds(project);
  var rank = {};
  ownerIds.forEach(function(id, i){ if (!(id in rank)) rank[id] = i; });
  var list = Array.isArray(attachments) ? attachments : [];
  var pdfs = list.filter(function(meta){
    return meta && meta.id && String(meta.documentId || "") in rank && isPdfAttachment(meta);
  });
  pdfs.sort(function(a, b){
    var byOwner = rank[String(a.documentId)] - rank[String(b.documentId)];
    if (byOwner) return byOwner;
    var byDate = String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    if (byDate) return byDate;
    return String(a.name || "").localeCompare(String(b.name || ""), "es");
  });
  return {
    shown: pdfs.slice(0, max),
    total: pdfs.length,
    hiddenCount: Math.max(0, pdfs.length - max)
  };
}

/* Clave de caché de una miniatura: si el adjunto se sustituye (mismo
   id, otro tamaño/fecha/nombre) la clave cambia y no se sirve la
   miniatura antigua. */
function pdfPreviewCacheKey(meta){
  if (!meta || typeof meta !== "object") return "";
  return [meta.id, meta.size, meta.createdAt, meta.name]
    .map(function(v){ return String(v == null ? "" : v); }).join("|");
}

/* Caché en memoria LRU de miniaturas ya generadas (o de su error,
   para no reintentar un PDF dañado en cada render). Solo vive en
   memoria: app.js la vacía al bloquear la app y poda las claves de
   adjuntos que ya no existen. */
function createPdfPreviewCache(maxEntries){
  var max = Number.isInteger(maxEntries) && maxEntries > 0 ? maxEntries : PDF_PREVIEW_CACHE_MAX;
  var map = new Map();
  return {
    get: function(key){
      if (!map.has(key)) return undefined;
      var value = map.get(key);
      map.delete(key);
      map.set(key, value);
      return value;
    },
    set: function(key, value){
      if (!key) return;
      if (map.has(key)) map.delete(key);
      map.set(key, value);
      while (map.size > max) map.delete(map.keys().next().value);
    },
    has: function(key){ return map.has(key); },
    delete: function(key){ return map.delete(key); },
    clear: function(){ map.clear(); },
    prune: function(validKeys){
      var valid = validKeys instanceof Set ? validKeys : new Set(validKeys || []);
      Array.from(map.keys()).forEach(function(key){ if (!valid.has(key)) map.delete(key); });
    },
    size: function(){ return map.size; }
  };
}

/* Estado inicial de una miniatura antes de generarla: si el PDF
   supera el límite declarado no se lee ni se descifra; se avisa. */
function pdfPreviewInitialState(meta){
  var size = Number(meta && meta.size);
  if (Number.isFinite(size) && size > PDF_PREVIEW_MAX_BYTES){
    return {
      status: "too-large",
      message: "Este PDF pesa más de 20 MB y no se genera su vista previa en la tarjeta para no cargar el iPhone. Toca para abrir el adjunto entero."
    };
  }
  return { status: "loading", message: "Generando vista previa…" };
}

/* Mensaje visible en español cuando la miniatura no se puede
   generar (protegido, dañado, lector no disponible…). Nunca un
   hueco muerto: el mensaje siempre recuerda que el adjunto se puede
   abrir igualmente tocando la tarjeta. */
function pdfPreviewErrorMessage(error){
  var name = String((error && error.name) || "");
  var msg = String((error && error.message) || "");
  if (name === "PasswordException" || /password|contraseña/i.test(msg)){
    return "No se pudo generar la vista previa: este PDF está protegido con contraseña. Toca para abrir el adjunto igualmente.";
  }
  if (name === "InvalidPDFException" || /invalid pdf|no pdf header|no parece un pdf/i.test(msg)){
    return "No se pudo generar la vista previa: este archivo no parece un PDF válido o está dañado. Toca para abrir el adjunto igualmente.";
  }
  if (/lector pdf|pdf\.js|no está disponible/i.test(msg)){
    return "No se pudo generar la vista previa: el lector PDF local no está disponible en esta instalación. Toca para abrir el adjunto igualmente.";
  }
  if (/^(No se|Este PDF|El PDF)/.test(msg)) return msg;
  return "No se pudo generar la vista previa de este PDF. Toca para abrir el adjunto igualmente.";
}

/* Escala para pintar la primera página como miniatura: ancho
   objetivo con tope de alto, sin ampliar páginas ya pequeñas más de
   lo necesario y con dimensiones enteras de al menos 1 px. */
function pdfThumbnailScale(pageWidth, pageHeight, targetWidth, maxHeight){
  var w = Number(pageWidth), h = Number(pageHeight);
  var tw = Number(targetWidth) > 0 ? Number(targetWidth) : PDF_PREVIEW_WIDTH;
  var mh = Number(maxHeight) > 0 ? Number(maxHeight) : PDF_PREVIEW_MAX_HEIGHT;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  var scale = Math.min(tw / w, mh / h);
  return {
    scale: scale,
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale))
  };
}

function pdfPreviewSizeText(meta){
  var size = Number(meta && meta.size);
  if (!Number.isFinite(size) || size < 0) return "PDF";
  if (size >= 1024 * 1024) return "PDF · " + (size / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
  return "PDF · " + Math.max(1, Math.round(size / 1024)) + " KB";
}

/* HTML de las vistas previas de PDF de un viaje, para la tarjeta de
   la lista (fuera de los desplegables del viaje). selection es lo
   que devuelve selectTripPdfPreviews; statesById mapea id de adjunto
   a { status, dataUrl?, message? }. Cada miniatura es UN botón que
   abre el PDF entero con el mecanismo de adjuntos existente
   (data-preview-attachment, lo atiende app.js), también en estado de
   error. Devuelve "" si el viaje no tiene PDF. */
function tripPdfPreviewsHtml(selection, statesById){
  var shown = selection && Array.isArray(selection.shown) ? selection.shown : [];
  if (!shown.length) return "";
  var states = statesById || {};
  var cards = shown.map(function(meta){
    var state = states[meta.id] || pdfPreviewInitialState(meta);
    var name = String(meta.name || "documento.pdf");
    var thumb;
    if (state.status === "ready" && typeof state.dataUrl === "string" &&
        state.dataUrl.indexOf("data:image/") === 0){
      thumb = '<img src="' + esc(state.dataUrl) + '" alt="Primera página de ' + esc(name) + '">';
    } else if (state.status === "error" || state.status === "too-large"){
      thumb = '<span class="trip-pdf-status trip-pdf-status-error" role="status">' +
        esc(state.message || pdfPreviewErrorMessage(null)) + "</span>";
    } else {
      thumb = '<span class="trip-pdf-status" role="status">Generando vista previa…</span>';
    }
    var metaText = state.status === "ready"
      ? pdfPreviewSizeText(meta) + " · Toca para abrirlo entero"
      : pdfPreviewSizeText(meta) + " · Toca para abrir el adjunto";
    return '<button type="button" class="trip-pdf-preview' +
      (state.status === "error" || state.status === "too-large" ? " is-error" : "") +
      '" data-preview-attachment="' + esc(meta.id) +
      '" data-trip-pdf-preview="' + esc(meta.id) +
      '" data-trip-pdf-state="' + esc(state.status || "loading") +
      '" aria-label="Abrir el PDF ' + esc(name) + ' entero">' +
      '<span class="trip-pdf-thumb">' + thumb + "</span>" +
      '<span class="trip-pdf-name">📄 ' + esc(name) + "</span>" +
      '<span class="trip-pdf-meta">' + esc(metaText) + "</span></button>";
  }).join("");
  var hidden = Number(selection.hiddenCount) || 0;
  var note = hidden > 0
    ? '<p class="muted trip-pdf-more">Y ' + hidden + (hidden === 1 ? " PDF más" : " PDF más") +
      " dentro del viaje (en la tarjeta se muestran como máximo " + PDF_PREVIEW_LIMIT + " vistas previas).</p>"
    : "";
  return '<div class="trip-pdf-head">📄 PDF del viaje</div>' +
    '<div class="trip-pdf-grid">' + cards + "</div>" + note;
}

/* ---------- Configuración (la llama app.js al arrancar) ---------- */
function configure(opts){
  deps = opts || {};
}

window.MiDiaTrips96 = Object.freeze({
  VERSION: VERSION,
  configure: configure,
  tripBudgetSummary: tripBudgetSummary,
  nextTrip: nextTrip,
  daysUntil: daysUntil,
  countdownText: countdownText,
  tripCountdownCardHtml: tripCountdownCardHtml,
  tripCountdownHomeCard: tripCountdownHomeCard,
  tripBudgetHtml: tripBudgetHtml,
  PDF_PREVIEW_LIMIT: PDF_PREVIEW_LIMIT,
  PDF_PREVIEW_MAX_BYTES: PDF_PREVIEW_MAX_BYTES,
  PDF_PREVIEW_CACHE_MAX: PDF_PREVIEW_CACHE_MAX,
  PDF_PREVIEW_WIDTH: PDF_PREVIEW_WIDTH,
  PDF_PREVIEW_MAX_HEIGHT: PDF_PREVIEW_MAX_HEIGHT,
  isPdfAttachment: isPdfAttachment,
  tripAttachmentOwnerIds: tripAttachmentOwnerIds,
  selectTripPdfPreviews: selectTripPdfPreviews,
  pdfPreviewCacheKey: pdfPreviewCacheKey,
  createPdfPreviewCache: createPdfPreviewCache,
  pdfPreviewInitialState: pdfPreviewInitialState,
  pdfPreviewErrorMessage: pdfPreviewErrorMessage,
  pdfThumbnailScale: pdfThumbnailScale,
  tripPdfPreviewsHtml: tripPdfPreviewsHtml
});

})();
