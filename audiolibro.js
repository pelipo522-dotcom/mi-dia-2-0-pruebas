function plural(n,sing,plur){return Number(n)===1?sing:plur}
/* Mi Todo · Módulo Audiolibro (test.105).
   Sube PDFs (pensado también para decenas de temas de oposiciones) y la
   app los lee en voz alta en español, todo local en el iPhone:
   - El PDF se guarda cifrado como adjunto existente (IndexedDB, ver
     db.js saveEncryptedAttachment) y sus metadatos/posición en la
     colección cifrada data.audiobooks. Nada sale del dispositivo: la
     extracción usa el PDF.js empaquetado, el OCR el Tesseract local
     (document-ocr.js) y la voz es speechSynthesis del sistema.
   - Copia/restauración: la colección entra por defaults() en
     prepareBackup y el PDF viaja como adjunto cifrado. La copia a
     Archivos admite 40 MB de adjuntos totales; si entre la
     biblioteca y el resto de adjuntos (fotos, voz…) se supera, la
     copia se hace igualmente con los datos y los adjuntos que
     caben, declarando qué PDF quedan fuera (copia parcial
     declarada, backup97 planPartialBackup). El aviso de la UI
     cuenta TODOS los adjuntos, no solo la biblioteca. La
     biblioteca se lista desde data.audiobooks y el PDF solo se lee
     al abrirlo/escucharlo (lectura perezosa). Borrado total:
     clearEncryptedAttachments + datos.
   - iOS puede pausar la voz al bloquear la pantalla o cambiar de app:
     aquí pausamos y guardamos la posición al ocultarse la app. */
(function () {
"use strict";

var VERSION = 1;
var MAX_FILE_BYTES = 40 * 1024 * 1024; /* límite del almacén de adjuntos */
var MAX_PAGES = 600;
var MAX_OCR_PAGES = 30; /* límite del OCR local existente */
var MAX_OCR_CHARS = 600000;
var CHUNK_MAX = 220;
var RATES = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

/* ---------- Funciones puras (probadas en tests/audiolibro105) ---------- */

function normalizeSearch(v) {
  return String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

/* Orden natural por número: tema-2 antes que tema-10, con o sin ceros. */
function naturalCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), "es", { numeric: true, sensitivity: "base" });
}

function bookProgress(book) {
  var pages = Number(book && book.pages) || 0;
  var page = Number(book && book.position && book.position.page) || 0;
  if (!pages) return 0;
  return Math.max(0, Math.min(100, Math.round(((page + 1) / pages) * 100)));
}

/* Página inicial del visor de PDF (test.131): la de escucha actual
   si es el documento abierto, o la posición guardada si no. Abrir
   el visor no cambia ni la posición ni el estado de lectura. */
function viewPdfInitialPage(book, selectedId, currentPage) {
  if (book && selectedId === book.id && Number.isFinite(Number(currentPage))) {
    return Math.max(1, Math.floor(Number(currentPage)) + 1);
  }
  var page = book && book.position ? Math.floor(Number(book.position.page) || 0) : 0;
  return Math.max(1, page + 1);
}

function sortBooks(items, mode) {
  var list = (Array.isArray(items) ? items : []).slice();
  if (mode === "recent") list.sort(function (a, b) { return String(b.addedAt || "").localeCompare(String(a.addedAt || "")) || naturalCompare(a.title, b.title); });
  else if (mode === "size") list.sort(function (a, b) { return (Number(b.size) || 0) - (Number(a.size) || 0) || naturalCompare(a.title, b.title); });
  else if (mode === "progress") list.sort(function (a, b) { return bookProgress(b) - bookProgress(a) || naturalCompare(a.title, b.title); });
  else list.sort(function (a, b) { return naturalCompare(a.title, b.title); });
  return list;
}

function filterBooks(items, query) {
  var q = normalizeSearch(query);
  var list = Array.isArray(items) ? items : [];
  if (!q) return list.slice();
  return list.filter(function (b) { return normalizeSearch((b && b.title) + " " + (b && b.fileName)).indexOf(q) >= 0; });
}

function formatBytes(bytes) {
  var n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(0).replace(".", ",") + " KB";
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
  return (n / 1024 / 1024 / 1024).toFixed(2).replace(".", ",") + " GB";
}

/* Aviso de almacenamiento a partir de navigator.storage.estimate().
   Sin estimate (o valores no válidos) se declara, no se inventa. */
function storageWarning(estimate) {
  var usage = Number(estimate && estimate.usage), quota = Number(estimate && estimate.quota);
  if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0 || usage < 0) {
    return { level: "unknown", pct: null, freeBytes: null,
      text: "Este navegador no informa del espacio local disponible, así que no puedo avisarte si se acerca el límite." };
  }
  var pct = Math.round((usage / quota) * 100), free = Math.max(0, quota - usage);
  if (pct >= 95 || free < 50 * 1024 * 1024) return { level: "critical", pct: pct, freeBytes: free,
    text: "⚠️ Almacenamiento local casi lleno: " + pct + " % usado, quedan unos " + formatBytes(free) + ". Borra documentos que no necesites antes de añadir más." };
  if (pct >= 80 || free < 200 * 1024 * 1024) return { level: "warn", pct: pct, freeBytes: free,
    text: "⚠️ El almacenamiento local se acerca a su límite: " + pct + " % usado, quedan unos " + formatBytes(free) + "." };
  return { level: "ok", pct: pct, freeBytes: free,
    text: "Espacio local: " + pct + " % usado, quedan unos " + formatBytes(free) + "." };
}

/* Trocea una página en frases/párrafos cortos para speechSynthesis:
   nunca se manda una página entera de golpe (iOS corta utterances
   largas). Frases muy largas se parten por comas o por palabras. */
function chunkText(text, maxLen) {
  var max = Number(maxLen) > 40 ? Number(maxLen) : CHUNK_MAX;
  var clean = String(text || "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim();
  if (!clean) return [];
  var chunks = [], current = "";
  function push() { if (current.trim()) chunks.push(current.trim()); current = ""; }
  function addPiece(piece) {
    var p = piece.trim();
    if (!p) return;
    if (p.length > max) {
      push();
      var rest = p;
      while (rest.length > max) {
        var cut = Math.max(rest.lastIndexOf(", ", max), rest.lastIndexOf("; ", max), rest.lastIndexOf(": ", max));
        if (cut < max * 0.4) cut = rest.lastIndexOf(" ", max);
        if (cut <= 0) cut = max;
        chunks.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1).trim();
      }
      if (rest) current = rest;
      return;
    }
    if (current && (current.length + 1 + p.length) > max) push();
    current = current ? current + " " + p : p;
  }
  clean.split(/\n{2,}|\n/).forEach(function (paragraph) {
    var sentences = paragraph.match(/[^.!?…]+(?:[.!?…]+["»”')\]]*)?/g) || [];
    sentences.forEach(addPiece);
    push(); /* cada párrafo empieza trozo nuevo: pausa natural */
  });
  push();
  return chunks;
}

/* Texto de una página desde los items de PDF.js (str + hasEOL). */
function pageTextFromItems(items) {
  var out = "";
  (Array.isArray(items) ? items : []).forEach(function (item) {
    if (!item || typeof item.str !== "string") return;
    out += item.str + (item.hasEOL ? "\n" : " ");
  });
  return out
    .replace(/([a-záéíóúñ])-\n([a-záéíóúñ])/gi, "$1$2") /* palabra partida con guion */
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* Frases (chunks) por página y en todo el documento. Sirve para
   declarar en el reproductor que la cita es solo la frase actual
   de la página, no el documento entero. */
function chunkStats(pagesText) {
  var before = [], total = 0;
  (Array.isArray(pagesText) ? pagesText : []).forEach(function (page) {
    before.push(total);
    total += chunkText(page).length;
  });
  return { total: total, before: before };
}

function progressFromStats(stats, page, chunk, finished) {
  if (finished) return 100;
  if (!stats || !stats.total) return 0;
  var done = (stats.before[Math.max(0, Math.floor(Number(page) || 0))] || 0) +
    Math.max(0, Math.floor(Number(chunk) || 0));
  return Math.max(0, Math.min(100, Math.round((Math.min(done, stats.total) / stats.total) * 100)));
}

/* Progreso de lectura por frases ya leídas (polish107): antes el
   reproductor calculaba el % por página, así que un PDF de una
   sola página marcaba 100 % antes de escuchar nada y parecía que
   el texto mostrado era todo el documento ya leído. La frase
   actual aún no cuenta como leída; al terminar, 100 %. */
function readingProgress(pagesText, page, chunk, finished) {
  return progressFromStats(chunkStats(pagesText), page, chunk, finished);
}

function hasReadableText(pagesText) {
  var letters = 0;
  (Array.isArray(pagesText) ? pagesText : []).forEach(function (t) {
    letters += (String(t || "").match(/[a-záéíóúñü]/gi) || []).length;
  });
  return letters >= 30;
}

/* El OCR existente devuelve "[Página N]\n<texto>" por página. */
function parseOcrPages(text, totalPages) {
  var pages = [];
  var total = Math.max(0, Number(totalPages) || 0);
  for (var i = 0; i < total; i++) pages.push("");
  var parts = String(text || "").split(/\[Página (\d+)\]\s*\n?/);
  /* parts: [antes, num, texto, num, texto, ...] */
  if (parts.length < 3) {
    if (total > 0 && String(text || "").trim()) pages[0] = String(text).trim();
    return pages;
  }
  for (var j = 1; j + 1 < parts.length; j += 2) {
    var idx = Number(parts[j]) - 1;
    if (idx >= 0 && idx < total) pages[idx] = String(parts[j + 1] || "").trim();
  }
  return pages;
}

function spanishVoices(voices) {
  return (Array.isArray(voices) ? voices : []).filter(function (v) {
    return /^es([-_]|$)/i.test(String((v && v.lang) || ""));
  });
}

/* Voz elegida: la guardada si sigue existiendo; si no, es-ES; si no,
   la primera en español. null = no hay ninguna voz en español. */
function pickVoice(voices, preferredUri) {
  var es = spanishVoices(voices);
  if (!es.length) return null;
  if (preferredUri) {
    var saved = es.find(function (v) { return (v.voiceURI || v.name) === preferredUri; });
    if (saved) return saved;
  }
  return es.find(function (v) { return /^es[-_]ES$/i.test(String(v.lang || "")); }) || es[0];
}


function voiceRegionLabel(lang) {
  var code = String(lang || "").replace("_", "-").toLowerCase();
  var map = {
    "es-es": "España", "es-mx": "México", "es-us": "Estados Unidos",
    "es-ar": "Argentina", "es-cl": "Chile", "es-co": "Colombia",
    "es-pe": "Perú", "es-ve": "Venezuela", "es-419": "Latinoamérica"
  };
  return map[code] || code;
}
function voiceLabel(v) {
  var name = String((v && v.name) || "Voz en español");
  var known = {
    "Mónica": "femenina", "Monica": "femenina", "Paulina": "femenina",
    "Marisol": "femenina", "Lucía": "femenina", "Lucia": "femenina",
    "Jorge": "masculina", "Diego": "masculina", "Carlos": "masculina",
    "Juan": "masculina"
  };
  var first = name.split(/[\s(]/)[0];
  return name + " · " + voiceRegionLabel(v && v.lang) + (known[first] ? " · " + known[first] : "");
}
function clampRate(rate) {
  var r = Number(rate);
  return RATES.indexOf(r) >= 0 ? r : 1;
}

/* Posición guardada -> posición válida para el texto actual. Si la
   página guardada no tiene texto, avanza a la siguiente con texto. */
function restorePosition(book, pagesText) {
  var pages = Array.isArray(pagesText) ? pagesText : [];
  if (!pages.length) return { page: 0, chunk: 0 };
  var pos = (book && book.position) || {};
  var page = Math.max(0, Math.min(pages.length - 1, Math.floor(Number(pos.page) || 0)));
  var chunk = Math.max(0, Math.floor(Number(pos.chunk) || 0));
  function chunksAt(p) { return chunkText(pages[p]); }
  if (!chunksAt(page).length) {
    var found = -1;
    for (var i = page + 1; i < pages.length; i++) if (chunksAt(i).length) { found = i; break; }
    if (found < 0) for (var k = page - 1; k >= 0; k--) if (chunksAt(k).length) { found = k; break; }
    if (found < 0) return { page: page, chunk: 0 };
    return { page: found, chunk: 0 };
  }
  return { page: page, chunk: Math.min(chunk, chunksAt(page).length - 1) };
}

function pdfErrorMessage(error) {
  var name = String((error && error.name) || ""), msg = String((error && error.message) || "");
  if (name === "PasswordException" || /password/i.test(msg)) {
    return "Este PDF está protegido con contraseña. Desbloquéalo primero y vuelve a añadirlo.";
  }
  if (name === "InvalidPDFException" || /invalid pdf|no pdf header/i.test(msg)) {
    return "Este archivo no parece un PDF válido o está dañado. No se ha guardado.";
  }
  if (/^(El PDF|El lector|Este PDF|Este archivo|No se|La |Selecciona)/.test(msg)) return msg;
  return "No se pudo leer este PDF (puede estar dañado o usar un formato no compatible). No se ha guardado.";
}

function speechErrorMessage(code) {
  var map = {
    "not-allowed": "El sistema no ha permitido iniciar la voz. Toca de nuevo «Escuchar».",
    "audio-busy": "La salida de audio está ocupada por otra app. Espera un momento y reinténtalo.",
    "network": "La voz del sistema ha fallado (error de red de la voz). Reinténtalo; tu posición está guardada.",
    "synthesis-unavailable": "La voz en español no está disponible ahora mismo en este dispositivo.",
    "language-unavailable": "No hay una voz en español instalada en este dispositivo. Revisa Ajustes de iOS › Accesibilidad › Contenido leído › Voces.",
    "voice-unavailable": "La voz elegida ya no está disponible. Elige otra voz en español."
  };
  return map[String(code || "")] || "La lectura se ha detenido por un error de la voz del sistema. Tu posición está guardada; pulsa «Escuchar» para seguir.";
}

/* Aviso de copia contando TODOS los adjuntos (test.106, BQ-2):
   antes solo contaba la biblioteca, así que 25 MB de temas + 20 MB
   de fotos rompían la copia sin aviso previo útil. totals viene de
   backup97 attachmentTotals (metadatos del índice ligero, sin leer
   archivos); sin totals se declara que solo se cuenta la
   biblioteca. La copia ya no muere por la biblioteca: si no cabe
   todo, será parcial declarada. */
var BACKUP_LIMIT_BYTES = 40 * 1024 * 1024;
var BACKUP_WARN_BYTES = 30 * 1024 * 1024;

function attachmentBackupWarning(libraryBytes, libraryCount, totals) {
  var library = Math.max(0, Number(libraryBytes) || 0);
  var count = Math.max(0, Number(libraryCount) || 0);
  var hasTotals = !!(totals && Number.isFinite(Number(totals.totalBytes)));
  var total = hasTotals ? Math.max(0, Number(totals.totalBytes) || 0) : library;
  var other = hasTotals
    ? Math.max(0, Number(totals.otherBytes != null ? totals.otherBytes : total - library) || 0)
    : 0;
  var base = "Tu biblioteca ocupa " + formatBytes(library) + " en " + count+" "+plural(count,"documento","documentos")+"" +
    (hasTotals
      ? "; todos tus adjuntos (biblioteca, fotos, voz y documentos) ocupan " + formatBytes(total) +
        (other > 0 ? ", de los que " + formatBytes(other) + " no son de Audiolibro" : "") + ". "
      : " (aún no se ha podido contar el resto de adjuntos). ");
  if (total > BACKUP_LIMIT_BYTES) {
    return { level: "partial", totalBytes: total, libraryBytes: library, otherBytes: other,
      text: base + "⚠️ Una copia cifrada a Archivos admite " + formatBytes(BACKUP_LIMIT_BYTES) +
        " de adjuntos: se creará igualmente con todos tus datos y los adjuntos que quepan, y los PDF de Audiolibro que queden fuera se declararán antes de crearla y dentro de la propia copia. Tus datos nunca se quedan sin copia por la biblioteca." };
  }
  if (total > BACKUP_WARN_BYTES) {
    return { level: "warn", totalBytes: total, libraryBytes: library, otherBytes: other,
      text: base + "⚠️ Te acercas al límite de " + formatBytes(BACKUP_LIMIT_BYTES) +
        " de adjuntos por copia a Archivos; si lo superas, la copia será parcial declarada (datos siempre dentro, algunos PDF fuera y declarados)." };
  }
  return { level: "ok", totalBytes: total, libraryBytes: library, otherBytes: other,
    text: base + "Los PDF entran en la copia de seguridad cifrada como adjuntos (límite: " +
      formatBytes(BACKUP_LIMIT_BYTES) + " de adjuntos en total por copia)." };
}

function validatePdfMeta(file) {
  if (!file) return "No se ha seleccionado ningún archivo.";
  var name = String(file.name || "");
  if (!/\.pdf$/i.test(name) && file.type !== "application/pdf") return "«" + name + "» no es un PDF. Solo se pueden añadir archivos PDF.";
  if (!Number.isFinite(file.size) || file.size <= 0) return "«" + name + "» está vacío. No se ha guardado.";
  if (file.size > MAX_FILE_BYTES) return "«" + name + "» pesa " + formatBytes(file.size) + " y supera el límite de 40 MB por documento. No se ha guardado.";
  return "";
}

function titleFromFileName(name) {
  return String(name || "Documento").replace(/\.pdf$/i, "").trim() || "Documento";
}

/* Caché de texto extraído con límite y expulsión LRU (auditoría 4):
   antes textCache acumulaba el texto de todos los libros abiertos o
   añadidos en lote (72 temas) hasta cerrar la app. Ahora guarda como
   máximo TEXT_CACHE_MAX_BOOKS libros y TEXT_CACHE_MAX_CHARS
   caracteres en total; al superarlos expulsa el menos usado
   recientemente. Un libro cuyo texto solo ya supere el límite de
   caracteres no se cachea (se relee al abrirlo), pero el que se está
   escuchando sigue en state.pagesText. Solo memoria, no se guarda. */
var TEXT_CACHE_MAX_BOOKS = 3;
var TEXT_CACHE_MAX_CHARS = 2000000;
function pagesTextChars(pagesText) {
  return (Array.isArray(pagesText) ? pagesText : []).reduce(function (sum, page) {
    return sum + String(page || "").length;
  }, 0);
}
function createTextCache(maxBooks, maxChars) {
  var limitBooks = Number.isSafeInteger(maxBooks) && maxBooks > 0 ? maxBooks : TEXT_CACHE_MAX_BOOKS;
  var limitChars = Number.isSafeInteger(maxChars) && maxChars > 0 ? maxChars : TEXT_CACHE_MAX_CHARS;
  var entries = new Map(); /* id -> {pagesText, chars}; orden = uso reciente */
  var totalChars = 0;
  function evict() {
    while (entries.size > limitBooks || totalChars > limitChars) {
      var oldest = entries.keys().next();
      if (oldest.done) break;
      totalChars -= entries.get(oldest.value).chars;
      entries.delete(oldest.value);
    }
  }
  return {
    get: function (id) {
      var entry = entries.get(id);
      if (!entry) return null;
      entries.delete(id); entries.set(id, entry); /* promover a reciente */
      return entry.pagesText;
    },
    set: function (id, pagesText) {
      var chars = pagesTextChars(pagesText);
      if (chars > limitChars) { this.delete(id); return false; }
      var previous = entries.get(id);
      if (previous) { totalChars -= previous.chars; entries.delete(id); }
      entries.set(id, { pagesText: pagesText, chars: chars });
      totalChars += chars;
      evict();
      return entries.has(id);
    },
    delete: function (id) {
      var entry = entries.get(id);
      if (entry) { totalChars -= entry.chars; entries.delete(id); }
      return !!entry;
    },
    has: function (id) { return entries.has(id); },
    clear: function () { entries.clear(); totalChars = 0; },
    keys: function () { return Array.from(entries.keys()); },
    size: function () { return entries.size; },
    chars: function () { return totalChars; },
    maxBooks: limitBooks,
    maxChars: limitChars
  };
}

/* ---------- Estado del módulo ---------- */

var api = null, rootEl = null;
var state = {
  items: [], query: "", sort: "natural",
  selectedId: null, pagesText: null, page: 0, chunk: 0,
  playing: false, finished: false,
  status: "", error: "", busy: "", progress: null,
  storage: null, attachmentTotals: null, wakeStatus: "", cancelRequested: false,
  ocrController: null
};
var textCache = createTextCache(); /* LRU acotada: máx. 3 libros / ~2 M caracteres */
var chunkStatsCache = { pagesText: null, stats: null }; /* frases del documento abierto */
var generation = 0; /* invalida callbacks de utterances canceladas */
var wakeLock = null;
var globalBound = false;

function esc(v) {
  if (api && typeof api.esc === "function") return api.esc(v);
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function toast(msg) { if (api && typeof api.toast === "function") api.toast(msg); }
function selectedBook() { return state.items.find(function (b) { return b.id === state.selectedId; }) || null; }
function chunksOf(page) { return state.pagesText ? chunkText(state.pagesText[page]) : []; }
/* Sin recalcular las frases de todo el documento en cada frase. */
function currentChunkStats() {
  if (chunkStatsCache.pagesText !== state.pagesText) {
    chunkStatsCache = { pagesText: state.pagesText, stats: chunkStats(state.pagesText) };
  }
  return chunkStatsCache.stats;
}

async function persist() {
  if (!api || typeof api.onItems !== "function") return false;
  try { return await api.onItems(state.items.slice()) !== false; }
  catch (e) { return false; }
}

/* Guardado de posición agrupado (auditoría 4): cada persist()
   clona y cifra todos los datos, así que guardar al empezar cada
   frase eran cientos de guardados completos por tema. Durante la
   lectura la posición se actualiza en memoria al instante y se
   persiste como mucho cada POSITION_SAVE_INTERVAL_MS; al pausar,
   detener, ocultar la app, bloquear o salir del módulo se guarda
   de inmediato (flushPositionSave), así que no se pierde el punto
   en esos casos. Si iOS mata la app sin aviso, se puede retomar
   unas frases antes (declarado en el reproductor). */
var POSITION_SAVE_INTERVAL_MS = 15000;
var positionSaveTimer = null;
var positionDirty = false;
var lastPositionSaveAt = 0;

async function savePosition() {
  if (positionSaveTimer) { clearTimeout(positionSaveTimer); positionSaveTimer = null; }
  var book = selectedBook();
  if (!book) { positionDirty = false; return; }
  book.position = { page: state.page, chunk: state.chunk };
  book.lastReadAt = new Date().toISOString();
  positionDirty = false;
  lastPositionSaveAt = Date.now();
  if (!(await persist())) {
    positionDirty = true;
    state.error = "No se ha podido guardar tu posición de lectura. Si cierras la app, puede que retomes desde un punto anterior.";
    renderPlayer();
  }
}
function flushPositionSave() {
  if (positionSaveTimer) { clearTimeout(positionSaveTimer); positionSaveTimer = null; }
  var book = selectedBook();
  if (book) book.position = { page: state.page, chunk: state.chunk };
  if (!positionDirty && !book) return Promise.resolve();
  return savePosition().catch(function (error) {
    state.error = "No se ha podido guardar tu posición de lectura: " +
      ((error && error.message) || "error desconocido") + ".";
    renderPlayer();
  });
}
function schedulePositionSave() {
  var book = selectedBook();
  if (!book) return;
  book.position = { page: state.page, chunk: state.chunk };
  book.lastReadAt = new Date().toISOString();
  positionDirty = true;
  var elapsed = Date.now() - lastPositionSaveAt;
  if (elapsed >= POSITION_SAVE_INTERVAL_MS) {
    flushPositionSave();
    return;
  }
  if (positionSaveTimer) return;
  positionSaveTimer = setTimeout(function () {
    positionSaveTimer = null;
    if (positionDirty) flushPositionSave();
  }, POSITION_SAVE_INTERVAL_MS - elapsed);
  if (positionSaveTimer && positionSaveTimer.unref) positionSaveTimer.unref();
}

/* ---------- Extracción de texto local (PDF.js empaquetado) ---------- */

async function extractPdfText(blob, onProgress) {
  if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function") {
    throw new Error("El lector PDF local no está disponible en esta instalación. Actualiza la aplicación cuando tengas conexión.");
  }
  var bytes = new Uint8Array(await blob.arrayBuffer());
  var head = String.fromCharCode.apply(null, Array.from(bytes.slice(0, 5)));
  if (head.indexOf("%PDF-") !== 0) {
    var invalid = new Error("invalid pdf"); invalid.name = "InvalidPDFException"; throw invalid;
  }
  if (window.pdfjsLib.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      new URL("./vendor/pdfjs/pdf.worker.min.js", document.baseURI).href;
  }
  var task = window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true });
  var doc = null;
  try {
    doc = await task.promise;
    var total = doc.numPages;
    if (!Number.isInteger(total) || total < 1) throw new Error("El PDF no contiene páginas legibles. No se ha guardado.");
    if (total > MAX_PAGES) throw new Error("El PDF tiene " + total + " páginas y supera el límite de " + MAX_PAGES + " por documento. Divídelo y vuelve a añadirlo.");
    var pages = [];
    for (var n = 1; n <= total; n++) {
      if (state.cancelRequested) throw new DOMException("Operación cancelada.", "AbortError");
      var page = await doc.getPage(n);
      var content = await page.getTextContent();
      pages.push(pageTextFromItems(content && content.items));
      if (page.cleanup) page.cleanup();
      if (typeof onProgress === "function") onProgress(n, total);
    }
    return pages;
  } catch (error) {
    if (error && error.name === "AbortError") throw error;
    throw new Error(pdfErrorMessage(error));
  } finally {
    try { if (doc && doc.destroy) await doc.destroy(); } catch (_) {}
    try { if (task && task.destroy) await task.destroy(); } catch (_) {}
  }
}

/* ---------- Wake Lock (con degradación declarada) ---------- */

async function requestWakeLock() {
  if (!("wakeLock" in navigator) || typeof navigator.wakeLock.request !== "function") {
    state.wakeStatus = "Este navegador no permite mantener la pantalla encendida (Wake Lock no disponible): la pantalla puede apagarse y pausar la lectura.";
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    state.wakeStatus = "Pantalla mantenida encendida mientras lees (Wake Lock activo).";
    wakeLock.addEventListener("release", function () { wakeLock = null; });
  } catch (_) {
    state.wakeStatus = "No se ha podido mantener la pantalla encendida (Wake Lock denegado): si la pantalla se bloquea, la lectura se pausará y guardaremos tu posición.";
  }
}
async function releaseWakeLock() {
  try { if (wakeLock) await wakeLock.release(); } catch (_) {}
  wakeLock = null;
}

/* ---------- Voz ---------- */

function synth() { return ("speechSynthesis" in window) ? window.speechSynthesis : null; }
function currentVoices() { var s = synth(); return s && typeof s.getVoices === "function" ? (s.getVoices() || []) : []; }

function stopSpeech() {
  generation++;
  var s = synth();
  if (s) { try { s.cancel(); } catch (_) {} }
  state.playing = false;
  releaseWakeLock().catch(function (error) {
    if (typeof console !== "undefined" && console.error) console.error("Wake Lock de Audiolibro:", error);
  });
}

function speakCurrent() {
  var book = selectedBook(), s = synth();
  if (!book || !state.pagesText) return;
  if (!s || typeof SpeechSynthesisUtterance !== "function") {
    state.error = "Este navegador no puede leer en voz alta (speechSynthesis no disponible). Prueba con Safari actualizado.";
    state.playing = false; renderPlayer(); return;
  }
  var chunks = chunksOf(state.page);
  if (!chunks.length) { advancePage(1, true); return; }
  if (state.chunk >= chunks.length) { advancePage(1, true); return; }
  var voices = currentVoices(), voice = pickVoice(voices, book.voiceURI || "");
  if (voices.length && !voice) {
    state.error = speechErrorMessage("language-unavailable");
    state.playing = false; renderPlayer(); return;
  }
  state.error = "";
  state.finished = false;
  state.playing = true;
  var gen = ++generation;
  var utter = new SpeechSynthesisUtterance(chunks[state.chunk]);
  utter.lang = voice ? voice.lang : "es-ES";
  if (voice) utter.voice = voice;
  utter.rate = clampRate(book.rate);
  utter.onend = function () {
    if (gen !== generation || !state.playing) return;
    var now = chunksOf(state.page);
    if (state.chunk + 1 < now.length) { state.chunk++; schedulePositionSave(); renderPlayer(); speakCurrent(); }
    else advancePage(1, true);
  };
  utter.onerror = function (event) {
    if (gen !== generation) return;
    var code = event && event.error;
    if (code === "canceled" || code === "interrupted") return; /* cancelación nuestra */
    state.playing = false;
    releaseWakeLock().catch(function () {});
    state.error = speechErrorMessage(code);
    flushPositionSave();
    renderPlayer();
  };
  schedulePositionSave();
  renderPlayer();
  requestWakeLock().then(renderPlayer).catch(function (error) {
    if (typeof console !== "undefined" && console.error) console.error("Wake Lock de Audiolibro:", error);
  });
  try { s.speak(utter); }
  catch (_) {
    state.playing = false;
    state.error = speechErrorMessage("");
    renderPlayer();
  }
}

function advancePage(delta, keepPlaying) {
  if (!state.pagesText) return;
  var wasPlaying = keepPlaying && state.playing;
  stopSpeech();
  var next = state.page + delta;
  /* Salta páginas sin texto en la dirección del avance. */
  while (next >= 0 && next < state.pagesText.length && !chunksOf(next).length) next += delta > 0 ? 1 : -1;
  if (next < 0) { state.page = 0; state.chunk = 0; state.status = "Estás en la primera página con texto."; }
  else if (next >= state.pagesText.length) {
    state.finished = true;
    state.status = "🏁 Has llegado al final del documento.";
    var book = selectedBook();
    if (book) { state.page = Math.max(0, state.pagesText.length - 1); state.chunk = 0; }
  } else { state.page = next; state.chunk = 0; state.status = ""; }
  if (wasPlaying && !state.finished) schedulePositionSave();
  else flushPositionSave();
  renderPlayer();
  if (wasPlaying && !state.finished) speakCurrent();
}

async function pauseReading(message) {
  stopSpeech();
  await flushPositionSave();
  if (message) state.status = message;
  renderPlayer();
}

/* ---------- Biblioteca: añadir / abrir / borrar / OCR ---------- */

async function refreshStorage() {
  if (navigator.storage && typeof navigator.storage.estimate === "function") {
    try { state.storage = storageWarning(await navigator.storage.estimate()); }
    catch (_) { state.storage = storageWarning(null); }
  } else state.storage = storageWarning(null);
  /* Totales de TODOS los adjuntos para el aviso de copia: los da
     app.js desde los metadatos del índice ligero (sin leer
     archivos). Si falla, el aviso declara que solo cuenta la
     biblioteca en vez de inventar la cifra. */
  if (api && typeof api.attachmentTotals === "function") {
    try { state.attachmentTotals = await api.attachmentTotals(); }
    catch (_) { state.attachmentTotals = null; }
  } else if (api && api.attachmentTotals && typeof api.attachmentTotals === "object") {
    state.attachmentTotals = api.attachmentTotals;
  }
  var node = rootEl && rootEl.querySelector("[data-audiobook-storage]");
  if (node && state.storage) {
    node.textContent = state.storage.text;
    node.className = "audiobook-storage level-" + state.storage.level;
  }
  var warningNode = rootEl && rootEl.querySelector("[data-audiobook-backup-warning]");
  if (warningNode) {
    var libraryBytes = state.items.reduce(function (sum, b) { return sum + (Number(b.size) || 0); }, 0);
    warningNode.textContent = attachmentBackupWarning(
      libraryBytes, state.items.length, state.attachmentTotals).text;
  }
}

async function addFiles(files) {
  var list = Array.from(files || []);
  if (!list.length) return;
  state.busy = "add"; state.cancelRequested = false; state.error = "";
  var added = 0, problems = [];
  for (var i = 0; i < list.length; i++) {
    var file = list[i];
    if (state.cancelRequested) { problems.push("Añadido cancelado: " + (list.length - i === 1 ? "queda 1 archivo" : "quedan " + (list.length - i) + " archivos") + " sin procesar."); break; }
    var invalid = validatePdfMeta(file);
    if (invalid) { problems.push(invalid); continue; }
    var title = titleFromFileName(file.name);
    if (state.items.some(function (b) { return b.title === title && Number(b.size) === file.size; })) {
      problems.push("«" + title + "» ya está en tu biblioteca con el mismo tamaño; no se ha duplicado.");
      continue;
    }
    if (state.storage && state.storage.freeBytes != null && state.storage.freeBytes < file.size * 1.2) {
      problems.push("No queda espacio local suficiente para «" + title + "» (" + formatBytes(file.size) + "). Libera espacio y reinténtalo.");
      continue;
    }
    try {
      state.progress = { label: "Leyendo «" + title + "» (" + (i + 1) + " de " + list.length + ")…", pct: 0 };
      render();
      var pagesText = await extractPdfText(file, function (n, total) {
        state.progress = { label: "Extrayendo texto de «" + title + "»: página " + n + " de " + total, pct: Math.round((n / total) * 100) };
        updateProgressNode();
      });
      var readable = hasReadableText(pagesText);
      var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "audiobook-" + Date.now() + "-" + i;
      state.progress = { label: "Guardando cifrado «" + title + "» en tu dispositivo…", pct: 100 };
      updateProgressNode();
      var meta = await api.saveAttachment(file, id);
      /* Indexado incremental (índice ligero de metadatos): así el
         primer listado tras añadir los 72 temas no tiene que
         indexarlos todos de golpe. Si falla, el PDF está guardado
         igual y se indexará al listar; se declara, no se calla. */
      if (typeof api.indexAttachment === "function") {
        try { await api.indexAttachment(meta.id); }
        catch (_) {
          problems.push("«" + title + "» se ha guardado, pero no se ha podido indexar ahora; se indexará automáticamente al abrir la biblioteca.");
        }
      }
      var book = {
        id: id, title: title, fileName: file.name, size: file.size,
        attachmentId: meta.id, pages: pagesText.length,
        source: readable ? "texto" : "sin-texto",
        position: { page: 0, chunk: 0 }, rate: 1, voiceURI: "",
        addedAt: new Date().toISOString(), lastReadAt: ""
      };
      state.items.push(book);
      if (!(await persist())) {
        state.items = state.items.filter(function (b) { return b.id !== id; });
        try { await api.deleteAttachment(meta.id); } catch (_) {}
        problems.push("No se ha podido guardar «" + title + "» en los datos cifrados. No se ha añadido.");
        continue;
      }
      if (readable) textCache.set(id, pagesText);
      added++;
      if (!readable) problems.push("«" + title + "» parece escaneado (sin texto): ábrelo y pulsa «Reconocer texto (OCR)» para poder escucharlo.");
    } catch (error) {
      if (error && error.name === "AbortError") { problems.push("Añadido cancelado."); break; }
      problems.push("«" + title + "»: " + pdfErrorMessage(error));
    }
  }
  state.busy = ""; state.progress = null;
  state.status = added ? ("✅ " + added+" "+plural(added,"PDF","PDF")+""+" "+plural(added,"añadido","añadidos")+" a tu biblioteca, cifrados en este dispositivo.") : "";
  state.error = problems.join(" ");
  await refreshStorage();
  render();
  if (added) toast(added+" "+plural(added,"PDF","PDF")+""+" "+plural(added,"añadido","añadidos")+" a Audiolibro.");
}

async function openBook(id) {
  var book = state.items.find(function (b) { return b.id === id; });
  if (!book) { state.error = "No se encuentra ese documento en tu biblioteca."; render(); return; }
  if (state.selectedId !== id) await pauseReading("");
  state.selectedId = id; state.error = ""; state.status = ""; state.finished = false;
  if (book.source === "ocr" && Array.isArray(book.ocrPages)) {
    state.pagesText = book.ocrPages;
  } else if (textCache.get(id)) {
    state.pagesText = textCache.get(id);
  } else if (book.source === "sin-texto") {
    state.pagesText = null;
  } else {
    state.busy = "extract"; state.cancelRequested = false;
    state.progress = { label: "Extrayendo el texto de «" + book.title + "» en tu dispositivo…", pct: 0 };
    render();
    try {
      var attachment = await api.getAttachment(book.attachmentId);
      if (!attachment || !attachment.blob) throw new Error("No se encuentra el PDF guardado de «" + book.title + "». Puede que una restauración no lo incluyera; vuelve a añadirlo.");
      var pagesText = await extractPdfText(attachment.blob, function (n, total) {
        state.progress = { label: "Extrayendo texto: página " + n + " de " + total, pct: Math.round((n / total) * 100) };
        updateProgressNode();
      });
      if (!hasReadableText(pagesText)) {
        book.source = "sin-texto"; book.pages = pagesText.length;
        state.pagesText = null;
        await persist();
      } else {
        state.pagesText = pagesText;
        textCache.set(id, pagesText);
        if (book.pages !== pagesText.length) { book.pages = pagesText.length; await persist(); }
      }
    } catch (error) {
      state.pagesText = null;
      state.error = (error && error.name === "AbortError")
        ? "Extracción cancelada. Pulsa «Abrir» cuando quieras reintentarlo."
        : pdfErrorMessage(error);
    }
    state.busy = ""; state.progress = null;
  }
  if (state.pagesText) {
    var pos = restorePosition(book, state.pagesText);
    state.page = pos.page; state.chunk = pos.chunk;
    if (pos.page > 0 || pos.chunk > 0) {
      state.status = "Sigues donde lo dejaste: página " + (pos.page + 1) + " de " + state.pagesText.length + ".";
    }
  }
  render();
  var player = rootEl && rootEl.querySelector("[data-audiobook-player]");
  if (player && player.scrollIntoView) player.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* «Ver PDF» (test.131): abre el PDF original ya guardado cifrado en
   el visor de la app (app.js, PDF.js empaquetado). No se pausa la
   voz ni se toca la posición: el visor es una capa y al volver se
   sigue exactamente donde se estaba. */
async function viewBookPdf(id) {
  var book = state.items.find(function (b) { return b.id === id; });
  if (!book) { state.error = "No se encuentra ese documento en tu biblioteca."; render(); return; }
  if (!api || typeof api.viewPdf !== "function") {
    state.error = "El visor de PDF no está disponible en esta instalación. Actualiza la aplicación cuando tengas conexión y vuelve a intentarlo.";
    render(); return;
  }
  state.error = "";
  try {
    await api.viewPdf({
      attachmentId: book.attachmentId,
      title: book.title,
      initialPage: viewPdfInitialPage(book, state.selectedId, state.page)
    });
  } catch (error) {
    state.error = "No se ha podido abrir el visor de PDF de «" + book.title + "»: " +
      ((error && error.message) || "error desconocido") + ". Tu posición de escucha no se ha tocado.";
    render();
  }
}

async function deleteBook(id) {
  var book = state.items.find(function (b) { return b.id === id; });
  if (!book) return;
  var ok = await api.confirm(
    "¿Borrar «" + book.title + "» (" + formatBytes(book.size) + ") de tu biblioteca? Se eliminará el PDF cifrado de este dispositivo y su posición de lectura. No se puede deshacer.",
    "Borrar documento", "Borrar");
  if (!ok) return;
  if (state.selectedId === id) { stopSpeech(); state.selectedId = null; state.pagesText = null; }
  var previous = state.items.slice();
  state.items = state.items.filter(function (b) { return b.id !== id; });
  if (!(await persist())) {
    state.items = previous;
    state.error = "No se ha podido borrar «" + book.title + "». Sigue en tu biblioteca.";
    render(); return;
  }
  textCache.delete(id);
  try { await api.deleteAttachment(book.attachmentId); }
  catch (_) {
    state.error = "«" + book.title + "» se ha quitado de la biblioteca, pero no se ha podido eliminar su archivo cifrado. Se borrará con el borrado total de datos.";
    render(); return;
  }
  state.status = "🗑️ «" + book.title + "» borrado de este dispositivo.";
  await refreshStorage();
  render();
  toast("Documento borrado.");
}

async function runOcr() {
  var book = selectedBook();
  if (!book) return;
  if (!window.MiDiaOCR || typeof window.MiDiaOCR.recognize !== "function") {
    state.error = "El OCR local no está disponible en esta instalación. Actualiza la aplicación cuando tengas conexión.";
    renderPlayer(); return;
  }
  if (book.pages > MAX_OCR_PAGES) {
    state.error = "Este PDF tiene " + book.pages + " páginas y el OCR local admite hasta " + MAX_OCR_PAGES + " por documento. Divídelo en partes de " + MAX_OCR_PAGES + " páginas o menos y añade cada parte.";
    renderPlayer(); return;
  }
  var ok = await api.confirm(
    "«" + book.title + "» parece escaneado. El reconocimiento de texto (OCR) se hace en tu dispositivo, sin enviar el PDF a ningún servidor, pero es lento: puede tardar varios minutos según las páginas. Puedes cancelarlo. ¿Empezar?",
    "Reconocer texto (OCR local)", "Empezar OCR");
  if (!ok) return;
  state.busy = "ocr"; state.error = "";
  state.ocrController = (typeof AbortController === "function") ? new AbortController() : null;
  state.progress = { label: "Preparando OCR local…", pct: 0 };
  render();
  try {
    var attachment = await api.getAttachment(book.attachmentId);
    if (!attachment || !attachment.blob) throw new Error("No se encuentra el PDF guardado. Vuelve a añadirlo.");
    var file = new File([attachment.blob], book.fileName || (book.title + ".pdf"), { type: "application/pdf" });
    var result = await window.MiDiaOCR.recognize(file, {
      signal: state.ocrController ? state.ocrController.signal : undefined,
      onProgress: function (info) {
        state.progress = {
          label: String((info && info.status) || "Reconociendo texto en tu dispositivo…"),
          pct: Math.round(Math.max(0, Math.min(1, Number(info && info.progress) || 0)) * 100)
        };
        updateProgressNode();
      }
    });
    var pages = parseOcrPages(result && result.text, book.pages);
    if (!hasReadableText(pages)) {
      state.error = "El OCR no ha encontrado texto legible en «" + book.title + "». Puede ser un escaneo de baja calidad o contener solo imágenes; no se puede leer en voz alta.";
    } else if (pages.join("").length > MAX_OCR_CHARS) {
      state.error = "El texto reconocido es demasiado largo para guardarlo con seguridad. Divide el PDF y reconoce cada parte.";
    } else {
      book.source = "ocr"; book.ocrPages = pages;
      if (!(await persist())) {
        book.source = "sin-texto"; delete book.ocrPages;
        state.error = "Se reconoció el texto, pero no se ha podido guardar cifrado. Reinténtalo.";
      } else {
        state.pagesText = pages;
        var pos = restorePosition(book, pages);
        state.page = pos.page; state.chunk = pos.chunk;
        state.status = "✅ Texto reconocido en tu dispositivo. Ya puedes escucharlo; se guarda cifrado para no repetir el OCR.";
      }
    }
  } catch (error) {
    state.error = (error && error.name === "AbortError")
      ? "OCR cancelado. El PDF sigue en tu biblioteca; puedes reintentarlo cuando quieras."
      : ("No se ha podido reconocer el texto: " + ((error && error.message) || "error desconocido") + ". El PDF sigue en tu biblioteca.");
  }
  state.busy = ""; state.progress = null; state.ocrController = null;
  render();
}

/* ---------- Render ---------- */

function updateProgressNode() {
  if (!rootEl || !state.progress) return;
  var label = rootEl.querySelector("[data-audiobook-progress-label]");
  var bar = rootEl.querySelector("[data-audiobook-progress-bar]");
  if (label) label.textContent = state.progress.label;
  if (bar) bar.style.width = state.progress.pct + "%";
}

function progressHtml() {
  if (!state.progress) return "";
  return '<div class="audiobook-progress" aria-live="polite"><p data-audiobook-progress-label>' +
    esc(state.progress.label) + '</p><div class="audiobook-progress-track"><div class="audiobook-progress-bar" data-audiobook-progress-bar style="width:' +
    state.progress.pct + '%"></div></div>' +
    (state.busy ? '<button type="button" class="btn secondary" data-audiobook-cancel>Cancelar</button>' : "") +
    "</div>";
}

function playerHtml() {
  var book = selectedBook();
  if (!book) {
    return '<section class="card audiobook-player" data-audiobook-player><h3>🎧 Reproductor</h3>' +
      '<p class="muted">Añade un PDF con el botón de arriba o pulsa «Escuchar» en un documento de tu biblioteca. ' +
      'Recordará por dónde ibas aunque cierres la app.</p>' + messagesHtml() + '</section>';
  }
  var voices = spanishVoices(currentVoices());
  var allVoices = currentVoices();
  var voiceOptions = '<option value="">Automática (voz en español del sistema)</option>' + voices.map(function (v) {
    var value = v.voiceURI || v.name;
    return '<option value="' + esc(value) + '"' + (book.voiceURI === value ? " selected" : "") + ">" +
      esc(voiceLabel(v)) + "</option>";
  }).join("");
  var head = '<div class="section-head"><div><h3>🎧 ' + esc(book.title) + "</h3><p>" +
    formatBytes(book.size) + " · " + book.pages+" "+plural(book.pages,"página","páginas")+"" +
    (book.source === "ocr" ? " · texto reconocido con OCR local" : book.source === "sin-texto" ? " · sin texto (escaneado)" : "") +
    "</p></div></div>";
  if (book.source === "sin-texto" || !state.pagesText) {
    return '<section class="card audiobook-player" data-audiobook-player>' + head +
      (state.busy ? progressHtml() :
        '<p>Este PDF no trae texto seleccionable (parece escaneado), así que no se puede leer tal cual.</p>' +
        '<p class="muted">Puedes reconocer el texto con el OCR local de tu dispositivo (hasta ' + MAX_OCR_PAGES +
        ' páginas por documento). Es lento y puede tardar varios minutos, pero el PDF no sale de tu dispositivo.</p>' +
        '<button type="button" class="btn primary" data-audiobook-ocr>🔎 Reconocer texto (OCR local, lento)</button>') +
      messagesHtml() + "</section>";
  }
  var chunks = chunksOf(state.page);
  var currentText = chunks[state.chunk] || "";
  var stats = currentChunkStats();
  var pct = progressFromStats(stats, state.page, state.chunk, state.finished);
  return '<section class="card audiobook-player" data-audiobook-player>' + head +
    '<p class="audiobook-position" aria-live="polite">Página <b>' + (state.page + 1) + "</b> de " + book.pages +
    (chunks.length ? " · frase " + (state.chunk + 1) + " de " + chunks.length + " en esta página" : " · página sin texto") +
    " · " + stats.total + (stats.total === 1 ? " frase" : " frases") + " en el documento" +
    " · " + pct + " % leído (frases leídas, no páginas)</p>" +
    '<div class="audiobook-progress-track" aria-hidden="true"><div class="audiobook-progress-bar" style="width:' + pct + '%"></div></div>' +
    (currentText ? '<p class="muted">Frase actual (extracto de la página; se lee frase a frase):</p>' +
      '<blockquote class="audiobook-current">' + esc(currentText) + "</blockquote>" : "") +
    '<div class="audiobook-controls">' +
      '<button type="button" class="btn secondary" data-audiobook-prev aria-label="Página anterior">⏮ Página</button>' +
      (state.playing
        ? '<button type="button" class="btn primary audiobook-main-btn" data-audiobook-pause>⏸ Pausar</button>'
        : '<button type="button" class="btn primary audiobook-main-btn" data-audiobook-play>▶ ' +
          (state.finished ? "Escuchar de nuevo" : (state.page > 0 || state.chunk > 0 ? "Seguir escuchando" : "Escuchar")) + "</button>") +
      '<button type="button" class="btn secondary" data-audiobook-stop aria-label="Detener y volver al principio de la página">⏹</button>' +
      '<button type="button" class="btn secondary" data-audiobook-next aria-label="Página siguiente">Página ⏭</button>' +
    "</div>" +
    '<div class="form-grid audiobook-settings">' +
      '<div class="field"><label for="audiobookRate">Velocidad</label><select id="audiobookRate" data-audiobook-rate>' +
        RATES.map(function (r) {
          return '<option value="' + r + '"' + (clampRate(book.rate) === r ? " selected" : "") + ">" +
            String(r).replace(".", ",") + "×</option>";
        }).join("") + "</select></div>" +
      '<div class="field"><label for="audiobookVoice">Voz en español</label><select id="audiobookVoice" data-audiobook-voice>' +
        voiceOptions + "</select>" +
        (allVoices.length && !voices.length
          ? '<small class="audiobook-error">⚠️ No hay ninguna voz en español instalada en este dispositivo. Descárgala en Ajustes del iPhone → Accesibilidad → Contenido leído → Voces → Español.</small>'
          : voices.length <= 1
            ? '<small class="muted">Tu dispositivo ofrece ' + voices.length + " voz en español. Para descargar más voces: Ajustes del iPhone → Accesibilidad → Contenido leído → Voces → Español; las que descargues aparecerán aquí.</small>"
            : "") +
      "</div>" +
      '<div class="field"><label for="audiobookGoPage">Ir a la página</label><div class="audiobook-gopage">' +
        '<input id="audiobookGoPage" data-audiobook-gopage-input type="number" inputmode="numeric" min="1" max="' + book.pages + '" placeholder="1–' + book.pages + '">' +
        '<button type="button" class="btn secondary" data-audiobook-gopage>Ir</button></div></div>' +
    "</div>" +
    (state.wakeStatus ? '<p class="muted audiobook-wake">' + esc(state.wakeStatus) + "</p>" : "") +
    '<p class="muted">Al pausar y reanudar se repite la frase actual. Si bloqueas la pantalla o cambias de app, iOS puede pausar la voz: guardamos tu posición para seguir donde ibas. ' +
    'La posición se guarda al pausar, ocultar o bloquear la app y, mientras escuchas, cada pocos segundos; si iOS cierra la app sin aviso, puede que retomes unas frases antes. Solo se lee el texto dentro del área visible de cada página: si un PDF trae texto que se sale de la página, ese texto no se ve en el PDF y tampoco se leerá aquí.</p>' +
    messagesHtml() + "</section>";
}

function messagesHtml() {
  return (state.status ? '<p class="audiobook-status" aria-live="polite">' + esc(state.status) + "</p>" : "") +
    (state.error ? '<p class="audiobook-error" role="alert">⚠️ ' + esc(state.error) + "</p>" : "");
}

function libraryListHtml() {
  var visible = sortBooks(filterBooks(state.items, state.query), state.sort);
  if (!state.items.length) {
    return '<div class="empty"><b>Tu biblioteca está vacía</b>Pulsa «Añadir PDF» y elige uno o varios documentos (por ejemplo, los temas de las oposiciones). Se guardarán cifrados en este dispositivo.</div>';
  }
  if (!visible.length) return '<div class="empty"><b>Sin coincidencias</b>Ningún documento coincide con «' + esc(state.query) + "».</div>";
  return '<div class="list audiobook-list">' + visible.map(function (book) {
    var pos = book.position || { page: 0, chunk: 0 };
    var meta = [formatBytes(book.size), book.pages + " pág.",
      book.source === "sin-texto" ? "sin texto · necesita OCR" : book.source === "ocr" ? "OCR local" : "",
      (pos.page > 0 || pos.chunk > 0) ? "vas por la pág. " + (pos.page + 1) + " de " + (book.pages || "?") : "sin empezar"
    ].filter(Boolean).join(" · ");
    return '<article class="item audiobook-item' + (book.id === state.selectedId ? " is-selected" : "") + '">' +
      '<div class="item-main"><b>' + esc(book.title) + "</b><small>" + esc(meta) + "</small></div>" +
      '<div class="item-controls">' +
        '<button type="button" class="btn ' + (book.id === state.selectedId ? "secondary" : "primary") + '" data-audiobook-open="' + esc(book.id) + '">' +
          (book.id === state.selectedId ? "Abierto" : "🎧 Escuchar") + "</button>" +
        '<button type="button" class="btn secondary" data-audiobook-view-pdf="' + esc(book.id) + '" aria-label="Ver PDF de ' + esc(book.title) + '">👁 Ver PDF</button>' +
        '<button type="button" class="item-action" data-audiobook-delete="' + esc(book.id) + '" aria-label="Borrar ' + esc(book.title) + '">🗑️ Borrar</button>' +
      "</div></article>";
  }).join("") + "</div>";
}

function render() {
  if (!rootEl) return;
  var totalBytes = state.items.reduce(function (sum, b) { return sum + (Number(b.size) || 0); }, 0);
  rootEl.innerHTML =
    '<div class="section-head"><div><h2>Audiolibro</h2>' +
    "<p>Sube un PDF y Mi Todo te lo lee en voz alta en español, sin que salga de tu dispositivo.</p></div>" +
    '<label class="btn primary audiobook-add" for="audiobookPicker">＋ Añadir PDF</label></div>' +
    '<input id="audiobookPicker" type="file" accept="application/pdf,.pdf" multiple hidden>' +
    '<section class="card audiobook-privacy"><h3>🔒 Privado y local</h3>' +
    "<p>El PDF no sale de tu dispositivo: se guarda cifrado en este dispositivo, el texto se extrae aquí y la voz es la del sistema. " +
    "Puedes añadir varios PDF de golpe (por ejemplo, tema-01…tema-72): la biblioteca se ordena por número. " +
    "Con «Ver PDF» en cada documento de Mi biblioteca abres el PDF original en el visor de la app (páginas y zoom), empezando por tu página de escucha y sin perderla al volver.</p>" +
    '<p data-audiobook-storage class="audiobook-storage' + (state.storage ? " level-" + state.storage.level : "") + '">' +
      esc(state.storage ? state.storage.text : "Comprobando el espacio local…") + "</p>" +
    '<p class="muted" data-audiobook-backup-warning>' +
    esc(attachmentBackupWarning(totalBytes, state.items.length, state.attachmentTotals).text) +
    "</p>" + progressHtml() + "</section>" +
    playerHtml() +
    '<section class="card"><div class="section-head"><div><h3>📚 Mi biblioteca</h3><p>' +
      state.items.length+" "+plural(state.items.length,"documento","documentos")+" · " + formatBytes(totalBytes) + "</p></div></div>" +
    '<div class="audiobook-toolbar">' +
      '<input class="search-input" type="search" data-audiobook-search placeholder="Buscar por nombre (ej. tema 12)…" ' +
        'aria-label="Buscar en la biblioteca" autocomplete="off" value="' + esc(state.query) + '">' +
      '<select data-audiobook-sort aria-label="Ordenar la biblioteca">' +
        [["natural", "Nombre (orden natural)"], ["recent", "Añadidos recientes"], ["size", "Tamaño"], ["progress", "Progreso"]]
          .map(function (pair) {
            return '<option value="' + pair[0] + '"' + (state.sort === pair[0] ? " selected" : "") + ">" + pair[1] + "</option>";
          }).join("") +
      "</select></div>" +
    '<div data-audiobook-list>' + libraryListHtml() + "</div></section>";
}

function renderPlayer() {
  if (!rootEl) return;
  var node = rootEl.querySelector("[data-audiobook-player]");
  if (!node) { render(); return; }
  var wrapper = document.createElement("div");
  wrapper.innerHTML = playerHtml();
  node.replaceWith(wrapper.firstElementChild);
  var list = rootEl.querySelector("[data-audiobook-list]");
  if (list) list.innerHTML = libraryListHtml();
}

/* ---------- Eventos ---------- */

async function onClick(event) {
  var t = event.target && event.target.closest ? event.target.closest(
    "[data-audiobook-open],[data-audiobook-view-pdf],[data-audiobook-delete],[data-audiobook-play],[data-audiobook-pause]," +
    "[data-audiobook-stop],[data-audiobook-prev],[data-audiobook-next],[data-audiobook-gopage]," +
    "[data-audiobook-ocr],[data-audiobook-cancel]") : null;
  if (!t) return;
  if (t.hasAttribute("data-audiobook-cancel")) {
    state.cancelRequested = true;
    if (state.ocrController) state.ocrController.abort();
    if (window.MiDiaOCR && state.busy === "ocr") window.MiDiaOCR.cancel();
    state.status = "Cancelando…";
    updateProgressNode();
    return;
  }
  if (t.hasAttribute("data-audiobook-open")) { await openBook(t.getAttribute("data-audiobook-open")); return; }
  if (t.hasAttribute("data-audiobook-view-pdf")) { await viewBookPdf(t.getAttribute("data-audiobook-view-pdf")); return; }
  if (t.hasAttribute("data-audiobook-delete")) { await deleteBook(t.getAttribute("data-audiobook-delete")); return; }
  if (t.hasAttribute("data-audiobook-ocr")) { await runOcr(); return; }
  if (t.hasAttribute("data-audiobook-play")) {
    if (state.finished) { state.page = 0; state.chunk = 0; state.finished = false; }
    state.status = "";
    speakCurrent();
    return;
  }
  if (t.hasAttribute("data-audiobook-pause")) { await pauseReading("⏸ Pausado. Tu posición está guardada."); return; }
  if (t.hasAttribute("data-audiobook-stop")) {
    stopSpeech(); state.chunk = 0; state.finished = false;
    await savePosition();
    state.status = "⏹ Detenido al principio de la página " + (state.page + 1) + ".";
    renderPlayer(); return;
  }
  if (t.hasAttribute("data-audiobook-prev")) { advancePage(-1, state.playing); return; }
  if (t.hasAttribute("data-audiobook-next")) { advancePage(1, state.playing); return; }
  if (t.hasAttribute("data-audiobook-gopage")) {
    var input = rootEl.querySelector("[data-audiobook-gopage-input]");
    var book = selectedBook();
    var target = Math.floor(Number(input && input.value));
    if (!book || !Number.isFinite(target) || target < 1 || target > book.pages) {
      state.error = "Escribe una página entre 1 y " + (book ? book.pages : 1) + ".";
      renderPlayer(); return;
    }
    var wasPlaying = state.playing;
    stopSpeech();
    state.page = target - 1; state.chunk = 0; state.finished = false; state.error = "";
    if (!chunksOf(state.page).length) {
      state.status = "La página " + target + " no tiene texto; al escuchar se saltará a la siguiente con texto.";
    }
    await savePosition();
    renderPlayer();
    if (wasPlaying) speakCurrent();
  }
}

function onInput(event) {
  var t = event.target;
  if (t && t.matches && t.matches("[data-audiobook-search]")) {
    state.query = t.value || "";
    var list = rootEl.querySelector("[data-audiobook-list]");
    if (list) list.innerHTML = libraryListHtml(); /* sin perder el foco */
  }
}

async function onChange(event) {
  var t = event.target;
  if (!t || !t.matches) return;
  if (t.id === "audiobookPicker") {
    var files = Array.from(t.files || []);
    t.value = "";
    await addFiles(files);
    return;
  }
  if (t.matches("[data-audiobook-sort]")) {
    state.sort = t.value;
    var list = rootEl.querySelector("[data-audiobook-list]");
    if (list) list.innerHTML = libraryListHtml();
    return;
  }
  var book = selectedBook();
  if (!book) return;
  if (t.matches("[data-audiobook-rate]")) {
    book.rate = clampRate(t.value);
    await persist();
    if (state.playing) { stopSpeech(); speakCurrent(); }
    return;
  }
  if (t.matches("[data-audiobook-voice]")) {
    book.voiceURI = t.value || "";
    await persist();
    if (state.playing) { stopSpeech(); speakCurrent(); }
  }
}

function pauseReadingSafely(message) {
  pauseReading(message).catch(function (error) {
    state.error = "No se ha podido pausar y guardar tu posición: " +
      ((error && error.message) || "error desconocido") + ".";
    if (typeof console !== "undefined" && console.error) console.error("Audiolibro:", error);
    renderPlayer();
  });
}

function bindGlobals() {
  if (globalBound) return;
  globalBound = true;
  window.addEventListener("mi-todo:stop-speech", function () {
    if (state.playing) pauseReadingSafely("⏸ Pausado al bloquear Mi Todo. Tu posición está guardada.");
    else if (positionDirty) flushPositionSave();
  });
  var s = synth();
  if (s && typeof s.addEventListener === "function") {
    s.addEventListener("voiceschanged", function () {
      if (rootEl && rootEl.isConnected && state.selectedId) renderPlayer();
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && state.playing) {
      /* Bloqueo de pantalla / cambio de app: pausar y guardar ya
         (sin debounce), sin seguir leyendo un documento privado
         con la app oculta. */
      pauseReadingSafely("⏸ Pausado al salir de la app. Tu posición está guardada; pulsa «Seguir escuchando» al volver.");
    } else if (document.visibilityState === "hidden" && positionDirty) {
      flushPositionSave();
    }
  });
}

/* ---------- Montaje (lo llama app.js) ---------- */

function mount(root, opts) {
  api = opts || {};
  rootEl = root;
  rootEl.classList.add("audiobook-root");
  state.items = Array.isArray(api.items) ? api.items.slice() : [];
  if (state.selectedId && !selectedBook()) {
    stopSpeech();
    state.selectedId = null; state.pagesText = null;
  }
  if (!rootEl._audiobookBound) {
    rootEl.addEventListener("click", onClick);
    rootEl.addEventListener("input", onInput);
    rootEl.addEventListener("change", onChange);
    rootEl._audiobookBound = true;
  }
  bindGlobals();
  render();
  refreshStorage().catch(function (error) {
    if (typeof console !== "undefined" && console.error) console.error("Audiolibro (almacenamiento):", error);
  });
  /* Si se sale del módulo mientras lee, al desmontarse el nodo se
     detiene la voz y se guarda la posición (sin seguir en segundo plano). */
  if (state.playing) {
    var check = setInterval(function () {
      if (!state.playing || (rootEl && rootEl.isConnected)) {
        if (!state.playing) clearInterval(check);
        return;
      }
      clearInterval(check);
      pauseReadingSafely("");
    }, 1000);
  }
}

window.MiDiaAudiolibro = Object.freeze({
  VERSION: VERSION,
  mount: mount,
  chunkText: chunkText,
  naturalCompare: naturalCompare,
  sortBooks: sortBooks,
  filterBooks: filterBooks,
  formatBytes: formatBytes,
  storageWarning: storageWarning,
  pageTextFromItems: pageTextFromItems,
  chunkStats: chunkStats,
  readingProgress: readingProgress,
  hasReadableText: hasReadableText,
  parseOcrPages: parseOcrPages,
  spanishVoices: spanishVoices,
  pickVoice: pickVoice, voiceLabel: voiceLabel,
  clampRate: clampRate,
  restorePosition: restorePosition,
  bookProgress: bookProgress,
  viewPdfInitialPage: viewPdfInitialPage,
  pdfErrorMessage: pdfErrorMessage,
  speechErrorMessage: speechErrorMessage,
  validatePdfMeta: validatePdfMeta,
  titleFromFileName: titleFromFileName,
  attachmentBackupWarning: attachmentBackupWarning,
  createTextCache: createTextCache,
  TEXT_CACHE_MAX_BOOKS: TEXT_CACHE_MAX_BOOKS,
  TEXT_CACHE_MAX_CHARS: TEXT_CACHE_MAX_CHARS,
  POSITION_SAVE_INTERVAL_MS: POSITION_SAVE_INTERVAL_MS,
  BACKUP_LIMIT_BYTES: BACKUP_LIMIT_BYTES,
  MAX_FILE_BYTES: MAX_FILE_BYTES,
  MAX_OCR_PAGES: MAX_OCR_PAGES
});

})();
