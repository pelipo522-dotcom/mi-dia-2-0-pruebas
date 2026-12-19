/* Mi Todo — Módulo Formación y cursos.
   Lleva el registro de los cursos: qué curso es, quién lo imparte, cuándo
   empieza y termina, la fecha del examen, si tiene certificado y en qué
   estado está (Pendiente, En curso o Terminado). El estado se puede elegir
   a mano o dejar que se derive solo de las fechas, y el módulo avisa
   cuántos días faltan para cada examen.
   Adjuntos (test.107): a cada curso se le pueden añadir PDF o fotos
   (certificado, temario, matrícula…). No hay almacén nuevo: se reutiliza
   el de adjuntos cifrados de toda la app (db.js, vía las dependencias
   que pasa app.js, como Audiolibro), asociando cada archivo al curso
   con documentId = id del curso en sus metadatos cifrados. El objeto
   curso no cambia, así que los cursos antiguos sin adjuntos funcionan
   igual que antes y la copia parcial declarada de test.106 cuenta estos
   archivos como el resto de adjuntos, sin tocar backup97.js.
   Listar solo lee metadatos del índice ligero (listAllEncryptedAttachments
   en app.js); el contenido de un archivo solo se descifra al generar su
   vista previa cuando entra en pantalla, al abrirlo, descargarlo o
   compartirlo. La miniatura de la primera página del PDF reutiliza el
   generador de Viajes (generateTripPdfThumbnail de app.js, con el PDF.js
   empaquetado) y las funciones puras/caché de trips96.js; la foto se
   previsualiza como en Galería (descifrado perezoso + object URL que se
   revoca al repintar). Abrir y descargar reutilizan el visor y la
   descarga de adjuntos de app.js, con su aviso previo de exportación
   en claro; compartir pide ese mismo aviso antes de salir del cifrado.
   Privacidad (LOPD): todo se hace en este dispositivo; los cursos y sus
   adjuntos se guardan cifrados en IndexedDB como el resto de módulos y
   se borran con el diálogo de confirmación propio de la app. No se
   envía ningún dato a ningún servidor: funciona sin conexión. */
(function(){
"use strict";

var VERSION = 1;
var STATUSES = ["Pendiente", "En curso", "Terminado"];

/* Límites declarados de los adjuntos de un curso:
   - 40 MB por archivo: el mismo límite que ya impone db.js al guardar
     cualquier adjunto cifrado (saveEncryptedAttachment).
   - Vista previa (foto o primera página de PDF) solo hasta 20 MB,
     como en Viajes: generarla obligaría a descifrar el archivo entero
     en memoria en el iPhone. Por encima se avisa y el adjunto se sigue
     pudiendo abrir entero. */
var MAX_ATTACHMENT_BYTES = 40 * 1024 * 1024;
var PREVIEW_MAX_BYTES = 20 * 1024 * 1024;
var ATTACHMENT_ACCEPT = "application/pdf,image/*,.pdf";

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

/* ¿Qué es este archivo/metadato: "pdf", "image" o null? Manda el tipo
   MIME; solo si falta o es genérico se mira la extensión (Archivos de
   iOS a veces entrega el tipo vacío), igual que isPdfAttachment de
   trips96.js. Una foto llamada «x.pdf» con tipo image/png es foto. */
function attachmentKind(meta){
  if (!meta || typeof meta !== "object") return null;
  var type = String(meta.type || "").trim().toLowerCase();
  if (type && type !== "application/octet-stream"){
    if (type === "application/pdf") return "pdf";
    if (type.indexOf("image/") === 0) return "image";
    return null;
  }
  var name = String(meta.name || "").trim();
  if (/\.pdf$/i.test(name)) return "pdf";
  if (/\.(jpe?g|png|gif|webp|heic|heif|avif|bmp|svg)$/i.test(name)) return "image";
  return null;
}

/* Validación previa a guardar: devuelve "" si el archivo vale o el
   motivo visible en español si no. No lee el contenido. */
function validateCourseAttachment(file){
  if (!file || typeof file !== "object") return "No se ha seleccionado ningún archivo.";
  var name = String(file.name || "archivo");
  if (name.length > 255) return "«" + name.slice(0, 60) + "…»: el nombre es demasiado largo (máximo 255 caracteres). Renómbralo y vuelve a intentarlo.";
  var size = Number(file.size);
  if (!Number.isFinite(size) || size < 0) return "«" + name + "» no se puede leer en este navegador.";
  if (size === 0) return "«" + name + "» está vacío (0 bytes) y no se ha adjuntado.";
  if (size > MAX_ATTACHMENT_BYTES) return "«" + name + "» pesa más de 40 MB, el límite por archivo adjunto, y no se ha adjuntado. Reduce su tamaño o divídelo en partes.";
  if (!attachmentKind(file)) return "«" + name + "» no es un PDF ni una foto. En Formación y cursos solo se pueden adjuntar PDF o fotos.";
  return "";
}

/* Cabecera de un PDF de verdad («%PDF-»), como comprueba el generador
   de miniaturas de Viajes: caza un archivo renombrado a .pdf antes de
   guardarlo cifrado. */
function isPdfHeader(bytes){
  if (!bytes || bytes.length < 5) return false;
  return String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]) === "%PDF-";
}

/* Adjuntos de un curso desde los METADATOS del índice ligero (nunca el
   contenido): filtra por documentId = id del curso y ordena por fecha
   de adjunto y nombre, sin modificar la lista recibida. Un curso
   antiguo, sin adjuntos, devuelve simplemente []. */
function courseAttachments(courseId, metas){
  var list = Array.isArray(metas) ? metas : [];
  return list.filter(function(meta){
    return meta && meta.id && String(meta.documentId || "") === String(courseId || "");
  }).slice().sort(function(a, b){
    var byDate = String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    if (byDate) return byDate;
    return String(a.name || "").localeCompare(String(b.name || ""), "es");
  });
}

function formatAttachmentSize(bytes){
  var size = Number(bytes);
  if (!Number.isFinite(size) || size < 0) return "tamaño desconocido";
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return Math.max(1, Math.round(size / 1024)) + " KB";
  return (size / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
}

/* ---------- Estado y presentación ---------- */
var api = null;
var rootEl = null;
var state = {
  items: [],
  form: { title: "", provider: "", startDate: "", endDate: "", examDate: "", certificate: false, status: "" },
  attachmentsByCourse: {},
  attachmentsStatus: "idle", /* idle | loading | ready | error | unavailable */
  attachmentsError: "",
  attachmentsSignature: "",
  busyCourseId: "",
  notice: null, /* { courseId, text, isError } visible dentro del curso */
  globalNotice: ""
};
var previewStates = {}; /* id de adjunto -> { status, dataUrl?, objectUrl?, message? } */
var previewInFlight = {};
var previewQueue = Promise.resolve();
var previewObserver = null;
var previewGeneration = 0;
var loadGeneration = 0;
var pdfCache = null;

function esc(v){ return api && api.esc ? api.esc(v) : String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function dateFmt(s){
  if (api && api.dateText && s) return api.dateText(s);
  return s || "";
}
function toast(msg){ if (api && api.toast) api.toast(msg); }
function trips(){
  return (typeof window !== "undefined" && window.MiDiaTrips96) || null;
}

function saveItems(list){
  if (api && api.onItems){
    return Promise.resolve(api.onItems(list.slice())).then(function(result){
      if (result === false) throw new Error("No se pudieron guardar los datos cifrados.");
      state.items = list;
      return result;
    });
  }
  state.items = list;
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

/* ---------- Adjuntos: vista previa perezosa y cacheada ---------- */
function getPdfCache(){
  if (!pdfCache){
    var t = trips();
    if (t && typeof t.createPdfPreviewCache === "function") pdfCache = t.createPdfPreviewCache();
  }
  return pdfCache;
}
function pdfCacheKey(meta){
  var t = trips();
  if (t && typeof t.pdfPreviewCacheKey === "function") return t.pdfPreviewCacheKey(meta);
  return [meta && meta.id, meta && meta.size, meta && meta.createdAt, meta && meta.name]
    .map(function(v){ return String(v == null ? "" : v); }).join("|");
}
function pdfInitialState(meta){
  var t = trips();
  if (t && typeof t.pdfPreviewInitialState === "function") return t.pdfPreviewInitialState(meta);
  if (Number(meta && meta.size) > PREVIEW_MAX_BYTES){
    return { status: "too-large", message: "Este PDF pesa más de 20 MB y no se genera su vista previa para no cargar el iPhone. Toca para abrir el adjunto entero." };
  }
  return { status: "loading", message: "Generando vista previa…" };
}
function pdfErrorMessage(error){
  var t = trips();
  if (t && typeof t.pdfPreviewErrorMessage === "function") return t.pdfPreviewErrorMessage(error);
  var name = String((error && error.name) || "");
  var msg = String((error && error.message) || "");
  if (name === "PasswordException" || /password|contraseña/i.test(msg)){
    return "No se pudo generar la vista previa: este PDF está protegido con contraseña. Toca para abrir el adjunto igualmente.";
  }
  if (name === "InvalidPDFException" || /invalid pdf|no pdf header/i.test(msg)){
    return "No se pudo generar la vista previa: este archivo no parece un PDF válido o está dañado. Toca para abrir el adjunto igualmente.";
  }
  return "No se pudo generar la vista previa de este PDF. Toca para abrir el adjunto igualmente.";
}

/* Estado de vista previa de un adjunto: la miniatura de PDF ya
   generada (o su error) sale de la caché en memoria de Viajes; la foto
   solo vive mientras se muestra (su object URL se revoca al repintar,
   como en Galería). */
function attachmentPreviewState(meta){
  if (!meta || !meta.id) return { status: "error", message: "Archivo no válido." };
  if (previewStates[meta.id]) return previewStates[meta.id];
  var kind = attachmentKind(meta);
  if (kind === "pdf"){
    var cache = getPdfCache();
    var cached = cache && cache.get(pdfCacheKey(meta));
    if (cached) return cached;
    return pdfInitialState(meta);
  }
  if (kind === "image"){
    if (Number(meta.size) > PREVIEW_MAX_BYTES){
      return { status: "too-large", message: "Esta foto pesa más de 20 MB y no se muestra su vista previa para no cargar el iPhone. Toca para abrir el adjunto entero." };
    }
    return { status: "loading", message: "Cargando foto…" };
  }
  return { status: "none", message: "" };
}

function thumbInnerHtml(meta, preview){
  var name = String(meta.name || "archivo");
  var kind = attachmentKind(meta);
  if (preview.status === "ready"){
    var src = preview.dataUrl || preview.objectUrl || "";
    if (src.indexOf("data:image/") === 0 || src.indexOf("blob:") === 0){
      var alt = kind === "pdf" ? "Primera página de " + name : name;
      return "<img src=\"" + esc(src) + "\" alt=\"" + esc(alt) + "\">";
    }
  }
  if (preview.status === "error" || preview.status === "too-large"){
    return "<span class=\"trip-pdf-status trip-pdf-status-error\" role=\"status\">" + esc(preview.message || pdfErrorMessage(null)) + "</span>";
  }
  if (preview.status === "loading"){
    return "<span class=\"trip-pdf-status\" role=\"status\">" + esc(preview.message || "Generando vista previa…") + "</span>";
  }
  var icon = kind === "pdf" ? "📄" : (kind === "image" ? "🖼️" : "📎");
  return "<span class=\"trip-pdf-status\" aria-hidden=\"true\" style=\"font-size:34px\">" + icon + "</span>";
}

function attachmentMetaText(meta, preview){
  var kind = attachmentKind(meta);
  var label = kind === "pdf" ? "PDF" : (kind === "image" ? "Foto" : "Archivo");
  var action = preview && preview.status === "ready"
    ? "Toca la vista previa para abrirlo entero"
    : "Toca para abrir el adjunto";
  return label + " · " + formatAttachmentSize(meta.size) + " · " + action;
}

/* Tarjeta de un adjunto: reutiliza las clases de la vista previa de
   PDF de Viajes (trip-pdf-*) para no duplicar CSS. La miniatura es un
   botón que abre el adjunto entero también en estado de error. */
function courseAttachmentHtml(courseId, meta){
  var preview = attachmentPreviewState(meta);
  var kind = attachmentKind(meta);
  var name = String(meta.name || "archivo");
  var icon = kind === "pdf" ? "📄 " : (kind === "image" ? "🖼️ " : "📎 ");
  var needsPreview = (kind === "pdf" || kind === "image") && preview.status === "loading";
  return "<div class=\"trip-pdf-preview" + (preview.status === "error" || preview.status === "too-large" ? " is-error" : "") +
    "\" data-course-attachment=\"" + esc(meta.id) + "\">" +
    "<button type=\"button\" class=\"trip-pdf-thumb\" style=\"border:0;width:100%;cursor:pointer;font:inherit;padding:0\"" +
    " data-course-attachment-open=\"" + esc(meta.id) + "\" data-course-owner=\"" + esc(courseId) + "\"" +
    (needsPreview ? " data-course-preview=\"" + esc(meta.id) + "\" data-preview-kind=\"" + kind + "\"" : "") +
    " aria-label=\"Abrir " + esc(name) + " entero\">" + thumbInnerHtml(meta, preview) + "</button>" +
    "<span class=\"trip-pdf-name\">" + icon + esc(name) + "</span>" +
    "<span class=\"trip-pdf-meta\" data-course-attachment-meta>" + esc(attachmentMetaText(meta, preview)) + "</span>" +
    "<span style=\"display:flex;gap:5px;flex-wrap:wrap\">" +
    "<button type=\"button\" class=\"item-action\" style=\"min-height:44px\" data-course-attachment-open=\"" + esc(meta.id) + "\" data-course-owner=\"" + esc(courseId) + "\">Abrir</button>" +
    "<button type=\"button\" class=\"item-action\" style=\"min-height:44px\" data-course-attachment-download=\"" + esc(meta.id) + "\" data-course-owner=\"" + esc(courseId) + "\">Descargar</button>" +
    "<button type=\"button\" class=\"item-action\" style=\"min-height:44px\" data-course-attachment-share=\"" + esc(meta.id) + "\" data-course-owner=\"" + esc(courseId) + "\">Compartir</button>" +
    "<button type=\"button\" class=\"item-action\" style=\"min-height:44px\" data-course-attachment-delete=\"" + esc(meta.id) + "\" data-course-owner=\"" + esc(courseId) +
    "\" aria-label=\"Eliminar " + esc(name) + " de este curso\">Eliminar</button>" +
    "</span></div>";
}

function attachmentsBlockHtml(item){
  var metas = state.attachmentsByCourse[item.id] || [];
  var busy = state.busyCourseId === item.id;
  var html = "<div class=\"course-attachments\" style=\"margin-top:10px\">" +
    "<div style=\"font-size:11px;font-weight:700;color:var(--muted);margin-bottom:7px\">📎 Archivos del curso" +
    (state.attachmentsStatus === "ready" || metas.length ? " (" + metas.length + ")" : "") + "</div>";
  if (state.attachmentsStatus === "unavailable"){
    html += "<p class=\"muted\" role=\"status\" style=\"font-size:11px;line-height:1.5\">Añadir PDF o fotos no está disponible en esta instalación de Mi Todo. Actualiza la aplicación cuando tengas conexión; tus cursos no se han tocado.</p>";
  } else {
    if (state.attachmentsStatus === "loading" && !metas.length){
      html += "<p class=\"muted\" role=\"status\" style=\"font-size:11px\">Consultando archivos adjuntos…</p>";
    } else if (state.attachmentsStatus === "error" && !metas.length){
      html += "<p role=\"alert\" style=\"font-size:11px;line-height:1.5;color:var(--danger,#b3261e)\">" + esc(state.attachmentsError || "No se pudieron consultar los archivos de este curso.") + "</p>" +
        "<div class=\"toolbar\" style=\"margin:6px 0\"><button type=\"button\" class=\"btn secondary\" data-course-attachments-retry>Reintentar</button></div>";
    } else if (!metas.length){
      html += "<p class=\"muted\" style=\"font-size:11px;line-height:1.5\">Sin PDF ni fotos todavía. Puedes adjuntar el certificado, el temario o la matrícula.</p>";
    }
    if (state.attachmentsStatus === "error" && metas.length){
      html += "<p role=\"alert\" style=\"font-size:11px;line-height:1.5;color:var(--danger,#b3261e)\">" + esc(state.attachmentsError) + " Se muestra la última lista conocida.</p>";
    }
    if (metas.length){
      html += "<div class=\"trip-pdf-grid\">" + metas.map(function(meta){ return courseAttachmentHtml(item.id, meta); }).join("") + "</div>";
    }
    if (state.notice && state.notice.courseId === item.id){
      html += "<p role=\"" + (state.notice.isError ? "alert" : "status") + "\" style=\"font-size:11px;line-height:1.5;margin-top:8px" +
        (state.notice.isError ? ";color:var(--danger,#b3261e)" : "") + "\">" + esc(state.notice.text) + "</p>";
    }
    html += "<div style=\"margin-top:9px;display:grid;gap:5px;justify-items:start\">" +
      "<label class=\"btn secondary\" style=\"display:inline-flex;align-items:center;min-height:44px;cursor:pointer" + (busy ? ";opacity:.6" : "") + "\">" +
      (busy ? "Guardando cifrado…" : "＋ Añadir PDF o foto") +
      "<input type=\"file\" hidden multiple accept=\"" + ATTACHMENT_ACCEPT + "\" data-course-file=\"" + esc(item.id) + "\"" +
      (busy ? " disabled" : "") + " aria-label=\"Añadir PDF o foto al curso " + esc(item.title) + "\"></label>" +
      "<small class=\"muted\" style=\"font-size:10px;line-height:1.5\">PDF o fotos, hasta 40 MB cada uno. Se guardan cifrados en este dispositivo, asociados a este curso.</small></div>";
  }
  return html + "</div>";
}

function itemHtml(item, todayIso){
  var status = courseStatus(item, todayIso);
  var exam = examLine(item, todayIso);
  var dates = [];
  if (item.startDate) dates.push("Inicio: " + esc(dateFmt(item.startDate)));
  if (item.endDate) dates.push("Fin: " + esc(dateFmt(item.endDate)));
  if (item.examDate) dates.push("Examen: " + esc(dateFmt(item.examDate)));
  return "<div class=\"item\" style=\"align-items:flex-start;flex-wrap:wrap\"><div class=\"item-main\" style=\"flex:1 1 180px\"><b>" + esc(item.title) + "</b>" +
    (item.provider ? "<small>" + esc(item.provider) + "</small>" : "") +
    (dates.length ? "<small>" + dates.join(" · ") + "</small>" : "") +
    (exam ? "<small>" + esc(exam) + "</small>" : "") +
    "<div class=\"item-meta\" style=\"display:flex;gap:6px;flex-wrap:wrap;margin-top:7px\">" +
    "<span class=\"pill\">" + esc(status) + "</span>" +
    (item.certificate ? "<span class=\"pill\">🎓 Certificado</span>" : "<span class=\"pill\">Sin certificado</span>") +
    "</div></div>" +
    "<button type=\"button\" class=\"btn secondary\" data-course-share=\"" + esc(item.id) + "\" aria-label=\"Compartir el curso " + esc(item.title) + " por WhatsApp\">💬</button>" +
    "<button type=\"button\" class=\"btn secondary\" data-course-delete=\"" + esc(item.id) + "\" aria-label=\"Eliminar el curso " + esc(item.title) + "\">Eliminar</button>" +
    "<div style=\"flex:1 1 100%;min-width:0\">" + attachmentsBlockHtml(item) + "</div></div>";
}

function revokePhotoPreviews(){
  Object.keys(previewStates).forEach(function(id){
    var preview = previewStates[id];
    if (preview && preview.objectUrl){
      try { URL.revokeObjectURL(preview.objectUrl); } catch (_) {}
      delete previewStates[id];
    }
  });
}

function render(){
  if (!rootEl) return;
  if (previewObserver){ previewObserver.disconnect(); previewObserver = null; }
  revokePhotoPreviews();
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
    (state.globalNotice ? "<p role=\"alert\" style=\"font-size:12px;line-height:1.5;color:var(--danger,#b3261e);margin-bottom:10px\">" + esc(state.globalNotice) + "</p>" : "") +
    (items.length
      ? "<div class=\"list\">" + items.map(function(it){ return itemHtml(it, todayIso); }).join("") + "</div>"
      : "<div class=\"empty\"><b>Sin cursos todavía</b>Añade tu primer curso con el formulario de arriba.</div>") +
    "</section>" +
    "<section class=\"card\"><h3>Sobre tus datos</h3><p class=\"muted\">Tus cursos y sus PDF y fotos se guardan solo en este dispositivo, cifrados como el resto de tus datos. No se envían a ningún servidor. En la copia de seguridad cuentan como el resto de adjuntos: si no caben, la copia parcial lo declara.</p></section>";
  setupPreviewObserver();
}

/* ---------- Adjuntos: carga de metadatos (índice ligero) ---------- */
function attachmentsSignature(grouped, status){
  var parts = [status];
  Object.keys(grouped).sort().forEach(function(courseId){
    grouped[courseId].forEach(function(meta){
      parts.push(courseId + "|" + pdfCacheKey(meta));
    });
  });
  return parts.join(";");
}

async function loadAttachments(){
  if (!api || typeof api.listAttachments !== "function"){
    state.attachmentsStatus = "unavailable";
    return;
  }
  var generation = ++loadGeneration;
  var hadData = state.attachmentsStatus === "ready";
  if (!hadData) state.attachmentsStatus = "loading";
  try {
    /* Solo metadatos: app.js pasa listAllEncryptedAttachments, que lee
       el índice ligero de db.js sin descifrar ningún archivo entero. */
    var metas = await api.listAttachments();
    if (generation !== loadGeneration) return;
    var grouped = {};
    (state.items || []).forEach(function(item){
      grouped[item.id] = courseAttachments(item.id, metas);
    });
    /* Si se está adjuntando a un curso, conservar lo ya añadido en
       local aunque esta consulta empezara antes de guardarlo. */
    if (state.busyCourseId && grouped[state.busyCourseId]){
      var loadedIds = {};
      grouped[state.busyCourseId].forEach(function(meta){ loadedIds[meta.id] = true; });
      (state.attachmentsByCourse[state.busyCourseId] || []).forEach(function(meta){
        if (!loadedIds[meta.id]) grouped[state.busyCourseId].push(meta);
      });
    }
    var cache = getPdfCache();
    if (cache && typeof cache.prune === "function"){
      cache.prune(new Set((Array.isArray(metas) ? metas : []).map(function(meta){ return pdfCacheKey(meta); })));
    }
    var signature = attachmentsSignature(grouped, "ready");
    state.attachmentsByCourse = grouped;
    state.attachmentsStatus = "ready";
    state.attachmentsError = "";
    /* Repintar solo si la lista cambió: montar el módulo en cada
       render de app.js no debe robar el foco del formulario. */
    if (signature !== state.attachmentsSignature){
      state.attachmentsSignature = signature;
      render();
    }
  } catch (error) {
    if (generation !== loadGeneration) return;
    state.attachmentsStatus = "error";
    state.attachmentsError = "No se pudieron consultar los archivos de tus cursos: " +
      ((error && error.message) || "error desconocido") + ". Tus cursos no se han tocado.";
    state.attachmentsSignature = "";
    render();
  }
}

function findAttachment(courseId, attachmentId){
  var metas = state.attachmentsByCourse[courseId] || [];
  for (var i = 0; i < metas.length; i++){
    if (String(metas[i].id) === String(attachmentId)) return metas[i];
  }
  return null;
}

function setNotice(courseId, text, isError){
  state.notice = text ? { courseId: courseId, text: text, isError: !!isError } : null;
}

/* ---------- Adjuntos: vista previa perezosa ---------- */
function updatePreviewNode(meta, preview){
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  var cards = rootEl.querySelectorAll("[data-course-attachment]");
  for (var i = 0; i < cards.length; i++){
    var card = cards[i];
    if (!card.dataset || String(card.dataset.courseAttachment) !== String(meta.id)) continue;
    if (card.classList) card.classList.toggle("is-error", preview.status === "error" || preview.status === "too-large");
    var thumb = typeof card.querySelector === "function" ? card.querySelector(".trip-pdf-thumb") : null;
    if (thumb) thumb.innerHTML = thumbInnerHtml(meta, preview);
    var metaEl = typeof card.querySelector === "function" ? card.querySelector("[data-course-attachment-meta]") : null;
    if (metaEl) metaEl.textContent = attachmentMetaText(meta, preview);
  }
}

async function generatePreview(meta){
  var kind = attachmentKind(meta);
  if (kind === "pdf"){
    var initial = pdfInitialState(meta);
    if (initial.status !== "loading") return initial;
    if (!api || typeof api.pdfThumbnail !== "function"){
      throw new Error("El lector PDF local no está disponible en esta instalación.");
    }
    /* Mismo generador que la tarjeta del viaje: lee y descifra solo
       este adjunto, pinta la primera página con el PDF.js empaquetado
       y devuelve { status, dataUrl } o lanza el error a declarar. */
    return api.pdfThumbnail(meta);
  }
  if (kind === "image"){
    if (Number(meta.size) > PREVIEW_MAX_BYTES){
      return { status: "too-large", message: "Esta foto pesa más de 20 MB y no se muestra su vista previa para no cargar el iPhone. Toca para abrir el adjunto entero." };
    }
    if (!api || typeof api.getAttachment !== "function"){
      throw new Error("No se puede cargar la foto en esta instalación.");
    }
    var item = await api.getAttachment(meta.id);
    if (!item || !item.blob) throw new Error("No se encontró la foto adjunta.");
    var url = URL.createObjectURL(item.blob);
    return { status: "ready", objectUrl: url };
  }
  return { status: "none", message: "" };
}

function requestPreview(meta){
  if (!meta || !meta.id || previewInFlight[meta.id]) return;
  var current = attachmentPreviewState(meta);
  if (current.status !== "loading") return;
  var generation = previewGeneration;
  previewInFlight[meta.id] = true;
  /* De una en una, como en Viajes: nunca descifrar varias vistas
     previas a la vez en el iPhone. */
  previewQueue = previewQueue.then(async function(){
    var preview;
    try {
      preview = await generatePreview(meta);
    } catch (error) {
      var kind = attachmentKind(meta);
      preview = {
        status: "error",
        message: kind === "pdf"
          ? pdfErrorMessage(error)
          : "No se pudo mostrar la foto aquí (formato no compatible o archivo dañado). Toca para abrir el adjunto igualmente."
      };
    }
    delete previewInFlight[meta.id];
    var stillListed = Object.keys(state.attachmentsByCourse).some(function(courseId){
      return !!findAttachment(courseId, meta.id);
    });
    if (generation !== previewGeneration || !stillListed){
      if (preview.objectUrl){ try { URL.revokeObjectURL(preview.objectUrl); } catch (_) {} }
      return;
    }
    if (attachmentKind(meta) === "pdf"){
      var cache = getPdfCache();
      if (cache) cache.set(pdfCacheKey(meta), preview);
    }
    previewStates[meta.id] = preview;
    updatePreviewNode(meta, preview);
  }, function(){ delete previewInFlight[meta.id]; });
}

function setupPreviewObserver(){
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  var thumbs = Array.prototype.slice.call(rootEl.querySelectorAll("[data-course-preview]"));
  if (!thumbs.length) return;
  var pending = [];
  thumbs.forEach(function(thumb){
    var id = thumb.dataset && thumb.dataset.coursePreview;
    var meta = null;
    Object.keys(state.attachmentsByCourse).forEach(function(courseId){
      if (!meta) meta = findAttachment(courseId, id);
    });
    if (meta) pending.push([meta, thumb]);
  });
  if (!pending.length) return;
  if (typeof IntersectionObserver === "function"){
    previewObserver = new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if (!entry.isIntersecting) return;
        if (previewObserver) previewObserver.unobserve(entry.target);
        pending.forEach(function(pair){
          if (pair[1] === entry.target) requestPreview(pair[0]);
        });
      });
    }, { root: null, rootMargin: "240px" });
    pending.forEach(function(pair){ previewObserver.observe(pair[1]); });
  } else {
    pending.forEach(function(pair){ requestPreview(pair[0]); });
  }
}

/* Vaciado al bloquear la app (lo llama clearPrivateViews de app.js,
   como clearTripPdfPreviews): ni miniaturas ni nombres de adjuntos
   sobreviven al bloqueo en memoria. */
function clearAttachmentPreviews(){
  previewGeneration++;
  loadGeneration++;
  if (previewObserver){ previewObserver.disconnect(); previewObserver = null; }
  revokePhotoPreviews();
  previewStates = {};
  previewInFlight = {};
  if (pdfCache) pdfCache.clear();
  state.attachmentsByCourse = {};
  state.attachmentsStatus = "idle";
  state.attachmentsError = "";
  state.attachmentsSignature = "";
  state.busyCourseId = "";
  state.notice = null;
  state.globalNotice = "";
}

/* ---------- Adjuntos: añadir / abrir / descargar / compartir / borrar ---------- */
async function addAttachments(courseId, files){
  var course = (state.items || []).filter(function(x){ return x.id === courseId; })[0];
  if (!course){ toast("Ese curso ya no está en la lista."); return; }
  var list = Array.prototype.slice.call(files || []);
  if (!list.length) return;
  if (state.busyCourseId){
    toast("Espera a que termine de guardarse el archivo anterior.");
    return;
  }
  if (!api || typeof api.saveAttachment !== "function"){
    setNotice(courseId, "Añadir PDF o fotos no está disponible en esta instalación de Mi Todo. Actualiza la aplicación cuando tengas conexión.", true);
    render();
    return;
  }
  state.busyCourseId = courseId;
  setNotice(courseId, "", false);
  render();
  var added = 0, problems = [];
  var existing = (state.attachmentsByCourse[courseId] || []).slice();
  for (var i = 0; i < list.length; i++){
    var file = list[i];
    var invalid = validateCourseAttachment(file);
    if (invalid){ problems.push(invalid); continue; }
    if (existing.some(function(meta){ return meta.name === file.name && Number(meta.size) === Number(file.size); })){
      problems.push("«" + file.name + "» ya está adjunto a este curso con el mismo tamaño; no se ha duplicado.");
      continue;
    }
    try {
      if (attachmentKind(file) === "pdf" && typeof file.slice === "function"){
        var head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
        if (!isPdfHeader(head)){
          problems.push("«" + file.name + "» no parece un PDF válido o está dañado y no se ha adjuntado.");
          continue;
        }
      }
      /* Guardado cifrado asociado al curso: documentId = id del curso,
         en el mismo almacén que el resto de adjuntos (db.js). */
      var meta = await api.saveAttachment(file, courseId);
      if (api && typeof api.indexAttachment === "function"){
        try { await api.indexAttachment(meta.id); }
        catch (_) {
          problems.push("«" + file.name + "» se ha guardado cifrado, pero no se ha podido indexar ahora; se indexará automáticamente al volver a entrar en Formación y cursos.");
        }
      }
      existing.push(meta);
      added++;
    } catch (error) {
      problems.push("«" + file.name + "» no se ha podido adjuntar: " + ((error && error.message) || "error desconocido") + ".");
    }
  }
  existing.sort(function(a, b){
    var byDate = String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    if (byDate) return byDate;
    return String(a.name || "").localeCompare(String(b.name || ""), "es");
  });
  state.attachmentsByCourse[courseId] = existing;
  if (state.attachmentsStatus !== "ready") state.attachmentsStatus = "ready";
  state.attachmentsSignature = attachmentsSignature(state.attachmentsByCourse, "ready");
  state.busyCourseId = "";
  var summary = added
    ? "✅ " + added + (added === 1 ? " archivo adjuntado" : " archivos adjuntados") + " a «" + course.title + "», cifrado" + (added === 1 ? "" : "s") + " en este dispositivo."
    : "";
  setNotice(courseId, [summary].concat(problems).filter(Boolean).join(" "), problems.length > 0 && !added);
  render();
  if (added) toast(added + (added === 1 ? " archivo adjuntado" : " archivos adjuntados") + " al curso.");
  else if (problems.length) toast("No se ha adjuntado ningún archivo. Revisa el aviso en el curso.");
}

async function openAttachment(courseId, attachmentId){
  try {
    if (!api || typeof api.openAttachment !== "function"){
      throw new Error("El visor de adjuntos no está disponible en esta instalación.");
    }
    /* Visor existente de app.js (previewAttachment): foto, PDF en
       iframe, OCR local y descarga desde el propio visor. */
    await api.openAttachment(attachmentId);
  } catch (error) {
    var text = "No se pudo abrir el archivo: " + ((error && error.message) || "error desconocido") + ".";
    setNotice(courseId, text, true);
    render();
    toast(text);
  }
}

async function downloadCourseAttachment(courseId, attachmentId){
  try {
    if (!api || typeof api.downloadAttachment !== "function"){
      throw new Error("La descarga de adjuntos no está disponible en esta instalación.");
    }
    /* Descarga existente de app.js: pide antes el aviso de exportación
       en claro y solo entonces descifra y descarga el archivo. */
    await api.downloadAttachment(attachmentId);
  } catch (error) {
    var text = "No se pudo descargar el archivo: " + ((error && error.message) || "error desconocido") + ".";
    setNotice(courseId, text, true);
    render();
    toast(text);
  }
}

async function shareCourseAttachment(courseId, attachmentId){
  var meta = findAttachment(courseId, attachmentId);
  var name = meta ? String(meta.name || "archivo") : "archivo";
  try {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function"){
      setNotice(courseId, "Este navegador no permite compartir archivos desde Mi Todo. Usa «Descargar» para guardar «" + name + "» en Archivos y compartirlo desde ahí.", true);
      render();
      return;
    }
    if (!api || typeof api.confirmPlainExport !== "function" || typeof api.getAttachment !== "function"){
      throw new Error("Compartir adjuntos no está disponible en esta instalación.");
    }
    /* Compartir saca el archivo del cifrado: mismo aviso previo de
       exportación en claro que al descargar. */
    if (!(await api.confirmPlainExport("este archivo adjunto"))){
      toast("Compartir cancelado. No se ha generado ningún archivo en claro.");
      return;
    }
    var item = await api.getAttachment(attachmentId);
    if (!item || !item.blob) throw new Error("Archivo no encontrado.");
    var file = new File([item.blob], item.name || name, { type: item.type || (meta && meta.type) || "application/octet-stream" });
    if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [file] })){
      setNotice(courseId, "Este navegador no permite compartir este archivo desde Mi Todo. Usa «Descargar» para guardarlo en Archivos y compartirlo desde ahí.", true);
      render();
      return;
    }
    await navigator.share({ files: [file], title: file.name });
    toast("Archivo compartido.");
  } catch (error) {
    if (error && error.name === "AbortError"){
      toast("Compartir cancelado.");
      return;
    }
    var text = "No se pudo compartir «" + name + "»: " + ((error && error.message) || "error desconocido") + ". Puedes usar «Descargar».";
    setNotice(courseId, text, true);
    render();
    toast(text);
  }
}

async function deleteCourseAttachment(courseId, attachmentId){
  var meta = findAttachment(courseId, attachmentId);
  var name = meta ? String(meta.name || "archivo") : "este archivo";
  try {
    if (!api || typeof api.confirm !== "function" || typeof api.deleteAttachment !== "function"){
      throw new Error("Borrar adjuntos no está disponible en esta instalación.");
    }
    var ok = await api.confirm(
      "¿Eliminar «" + name + "» de este curso? Se borrará el archivo cifrado de este dispositivo y no se podrá deshacer.",
      "Eliminar archivo adjunto", "Eliminar");
    if (!ok) return;
    await api.deleteAttachment(attachmentId);
    state.attachmentsByCourse[courseId] = (state.attachmentsByCourse[courseId] || [])
      .filter(function(m){ return String(m.id) !== String(attachmentId); });
    state.attachmentsSignature = attachmentsSignature(state.attachmentsByCourse, "ready");
    if (previewStates[attachmentId] && previewStates[attachmentId].objectUrl){
      try { URL.revokeObjectURL(previewStates[attachmentId].objectUrl); } catch (_) {}
    }
    delete previewStates[attachmentId];
    var cache = getPdfCache();
    if (cache && meta) cache.delete(pdfCacheKey(meta));
    setNotice(courseId, "🗑️ «" + name + "» eliminado de este curso.", false);
    render();
    toast("Archivo eliminado del curso.");
  } catch (error) {
    var text = "No se pudo eliminar «" + name + "»: " + ((error && error.message) || "error desconocido") + ". Sigue adjunto al curso.";
    setNotice(courseId, text, true);
    render();
    toast(text);
  }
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
  if (!t) return;
  var courseFile = t.dataset && t.dataset.courseFile;
  if (courseFile){
    var files = t.files ? Array.prototype.slice.call(t.files) : [];
    t.value = "";
    addAttachments(courseFile, files);
    return;
  }
  if (!t.id) return;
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
    var known = state.attachmentsByCourse[id] || [];
    var attachmentText = state.attachmentsStatus === "ready"
      ? (known.length
          ? " Se eliminarán también sus " + known.length + (known.length === 1 ? " archivo adjunto cifrado" : " archivos adjuntos cifrados") + "."
          : "")
      : " Se eliminarán también sus archivos adjuntos cifrados, si los tiene.";
    var ok = api.confirm
      ? await api.confirm("¿Eliminar el curso «" + item.title + "»?" + attachmentText + " Esta acción no se puede deshacer.", "Eliminar curso")
      : true;
    if (!ok) return;
    var list = (state.items || []).filter(function(x){ return x.id !== id; });
    await saveItems(list);
    /* Sin huérfanos: tras guardar la lista sin el curso se borran sus
       adjuntos cifrados (deleteEncryptedDocumentAttachments en app.js,
       desde el índice ligero, sin leerlos enteros), como al borrar una
       etapa/gasto de un viaje. Si la limpieza falla se declara: el
       curso ya no está, pero ningún archivo queda en silencio. */
    var cleanupError = "";
    try {
      if (api && typeof api.deleteCourseAttachments === "function"){
        await api.deleteCourseAttachments(id);
      } else if (api && typeof api.deleteAttachment === "function" && known.length){
        for (var i = 0; i < known.length; i++) await api.deleteAttachment(known[i].id);
      } else if (known.length || state.attachmentsStatus !== "ready"){
        throw new Error("la limpieza de adjuntos no está disponible en esta instalación");
      }
    } catch (error) {
      cleanupError = (error && error.message) || "error desconocido";
    }
    known.forEach(function(meta){
      if (previewStates[meta.id] && previewStates[meta.id].objectUrl){
        try { URL.revokeObjectURL(previewStates[meta.id].objectUrl); } catch (_) {}
      }
      delete previewStates[meta.id];
      var cache = getPdfCache();
      if (cache) cache.delete(pdfCacheKey(meta));
    });
    delete state.attachmentsByCourse[id];
    state.attachmentsSignature = attachmentsSignature(state.attachmentsByCourse, state.attachmentsStatus === "ready" ? "ready" : state.attachmentsStatus);
    if (state.notice && state.notice.courseId === id) state.notice = null;
    state.globalNotice = cleanupError
      ? "El curso «" + item.title + "» se ha eliminado, pero no se pudieron limpiar todos sus archivos adjuntos cifrados (" + cleanupError + "). Siguen en este dispositivo y se borrarán con el borrado total de datos; haz una copia cifrada si quieres conservarlos."
      : "";
    toast(cleanupError
      ? "Curso eliminado; no se pudieron limpiar todos sus archivos adjuntos."
      : "Curso eliminado: " + item.title + ".");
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

/* Una foto que el navegador no sabe decodificar (p. ej. HEIC en un
   navegador sin soporte) no deja un hueco roto: se declara y el
   adjunto se sigue pudiendo abrir entero. */
function onPreviewImgError(e){
  var img = e.target;
  if (!img || img.tagName !== "IMG" || !img.closest) return;
  var card = img.closest("[data-course-attachment]");
  if (!card || !card.dataset) return;
  var id = card.dataset.courseAttachment;
  var meta = null;
  Object.keys(state.attachmentsByCourse).forEach(function(courseId){
    if (!meta) meta = findAttachment(courseId, id);
  });
  if (!meta || attachmentKind(meta) !== "image") return;
  if (previewStates[id] && previewStates[id].objectUrl){
    try { URL.revokeObjectURL(previewStates[id].objectUrl); } catch (_) {}
  }
  previewStates[id] = {
    status: "error",
    message: "No se pudo mostrar la foto aquí (formato no compatible o archivo dañado). Toca para abrir el adjunto igualmente."
  };
  updatePreviewNode(meta, previewStates[id]);
}

function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest(
    "[data-course-add],[data-course-share],[data-course-delete]," +
    "[data-course-attachment-open],[data-course-attachment-download]," +
    "[data-course-attachment-share],[data-course-attachment-delete]," +
    "[data-course-attachments-retry]") : null;
  if (!t) return;
  if (t.hasAttribute("data-course-add")) { addCourse(); return; }
  if (t.hasAttribute("data-course-attachments-retry")) {
    state.attachmentsStatus = "loading";
    state.attachmentsSignature = "";
    render();
    loadAttachments();
    return;
  }
  if (t.hasAttribute("data-course-attachment-open")) {
    openAttachment(t.getAttribute("data-course-owner"), t.getAttribute("data-course-attachment-open"));
    return;
  }
  if (t.hasAttribute("data-course-attachment-download")) {
    downloadCourseAttachment(t.getAttribute("data-course-owner"), t.getAttribute("data-course-attachment-download"));
    return;
  }
  if (t.hasAttribute("data-course-attachment-share")) {
    shareCourseAttachment(t.getAttribute("data-course-owner"), t.getAttribute("data-course-attachment-share"));
    return;
  }
  if (t.hasAttribute("data-course-attachment-delete")) {
    deleteCourseAttachment(t.getAttribute("data-course-owner"), t.getAttribute("data-course-attachment-delete"));
    return;
  }
  if (t.hasAttribute("data-course-delete")) { deleteCourse(t.getAttribute("data-course-delete")); }
  if (t.hasAttribute("data-course-share")) { shareCourse(t.getAttribute("data-course-share")); }
}

/* ---------- Montaje (lo llama app.js, como con Lotería y Tarot) ----------
   Dependencias de adjuntos que pasa app.js (la clave de datos nunca
   sale de app.js, igual que en Audiolibro): saveAttachment(file,
   courseId), listAttachments() de solo metadatos, getAttachment(id),
   deleteAttachment(id), deleteCourseAttachments(courseId),
   indexAttachment(id), openAttachment(id), downloadAttachment(id),
   pdfThumbnail(meta) y confirmPlainExport(texto). Sin ellas el módulo
   sigue funcionando y declara que adjuntar no está disponible. */
function mount(root, deps){
  api = deps || {};
  rootEl = root;
  rootEl.classList.add("courses-root");
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  state.form = { title: "", provider: "", startDate: "", endDate: "", examDate: "", certificate: false, status: "" };
  if (typeof api.listAttachments !== "function"){
    state.attachmentsStatus = "unavailable";
  } else if (state.attachmentsStatus === "idle" || state.attachmentsStatus === "unavailable"){
    state.attachmentsStatus = "loading";
    state.attachmentsSignature = "";
  }
  if (!rootEl._coursesBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl.addEventListener("error", onPreviewImgError, true);
    rootEl._coursesBound = true;
  }
  render();
  loadAttachments();
}

window.MiDiaCourses = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  courseStatus: courseStatus,
  daysUntilExam: daysUntilExam,
  localTodayIso: localTodayIso,
  MAX_ATTACHMENT_BYTES: MAX_ATTACHMENT_BYTES,
  PREVIEW_MAX_BYTES: PREVIEW_MAX_BYTES,
  ATTACHMENT_ACCEPT: ATTACHMENT_ACCEPT,
  attachmentKind: attachmentKind,
  validateCourseAttachment: validateCourseAttachment,
  isPdfHeader: isPdfHeader,
  courseAttachments: courseAttachments,
  formatAttachmentSize: formatAttachmentSize,
  courseAttachmentHtml: courseAttachmentHtml,
  attachmentPreviewState: attachmentPreviewState,
  clearAttachmentPreviews: clearAttachmentPreviews
});

})();