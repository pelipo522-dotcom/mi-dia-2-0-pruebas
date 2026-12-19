/* Mi Todo · Cartelera TV (test.100; arreglo del punto 14 de Josemi)
 * Programación de hoy y mañana de 23 cadenas de la TDT nacional.
 * Fuentes públicas y gratuitas, sin clave:
 *  - PRIMARIA: XMLTV gzip de EPGshare (epgshare01.online), horas en UTC.
 *    No envía CORS: se pide a través de proxies y se descomprime en el
 *    navegador con DecompressionStream. ORDEN DE PROXIES IMPORTANTE:
 *    proxy.cors.dev primero (como en el resto de la app) y AllOrigins
 *    después. Comprobado el 2026-12-19: AllOrigins corta o hace esperar
 *    ~20-25 s con este .gz de 2,6 MB (entregó ~110 KB y cerró; al
 *    reintentar, HTTP 522 tras 20 s), mientras que proxy.cors.dev lo
 *    entregó entero en ~1,6 s. Con AllOrigins primero, la pantalla se
 *    quedaba «descargando» casi medio minuto y parecía que el botón no
 *    iba.
 *  - RESPALDO: XMLTV de EPG_dobleM en GitHub (CORS *, se pide directo,
 *    sin proxies: un proxy cortaría un archivo tan grande). Primero la
 *    versión .xml.gz (6 MB) y, si el navegador no descomprime, la plana
 *    (56 MB; en la red viaja comprimida por GitHub). OJO: el respaldo
 *    NO usa los ids «La.1.es» de la primaria, usa nombres («La 1 HD»,
 *    «Factoría de Ficción»…): sin el mapa de alias CHANNEL_ALIASES el
 *    respaldo parseaba siempre a cero programas y nunca servía.
 *    Horas en +0100; puede traer programas viejos (se filtran por fecha)
 *    y títulos con ruido [COLOR ...]...[/COLOR] (se limpia).
 * La programación nunca se inventa: si ninguna fuente responde, se
 * muestra el error con su nombre y, si hay caché antigua, se enseña
 * marcada como antigua con su fecha y su día. Al abrir se descarga
 * como mucho una vez al día SOLO si la caché de hoy está completa y
 * sana; el botón «Actualizar» fuerza siempre una descarga nueva.
 * La caché solo se marca como «de hoy» tras una descarga y un parseo
 * correctos y completos; una guía incompleta se muestra pero no bloquea
 * el siguiente intento. Paramount Network no trae programas en ninguna
 * fuente: ese canal muestra «Sin datos de programación», nunca datos
 * falsos. Todo local y cifrado (LOPD). Sin confirm() ni prompt(). */
(function () {
"use strict";

/* ---------- Canales (orden: RTVE → Atresmedia → Mediaset → otras) ---------- */
var TV_CHANNELS = [
  { id: "La.1.es", name: "La 1", group: "RTVE" },
  { id: "La.2.es", name: "La 2", group: "RTVE" },
  { id: "Canal.24.horas.es", name: "24 Horas", group: "RTVE" },
  { id: "Clan.TVE.es", name: "Clan", group: "RTVE" },
  { id: "Teledeporte.es", name: "Teledeporte", group: "RTVE" },
  { id: "Antena.3.es", name: "Antena 3", group: "Atresmedia" },
  { id: "laSexta.es", name: "laSexta", group: "Atresmedia" },
  { id: "Neox.es", name: "Neox", group: "Atresmedia" },
  { id: "Nova.es", name: "Nova", group: "Atresmedia" },
  { id: "Mega.es", name: "Mega", group: "Atresmedia" },
  { id: "Atreseries.es", name: "Atreseries", group: "Atresmedia" },
  { id: "Telecinco.es", name: "Telecinco", group: "Mediaset" },
  { id: "Cuatro.es", name: "Cuatro", group: "Mediaset" },
  { id: "FDF.Telecinco.es", name: "FDF", group: "Mediaset" },
  { id: "Divinity.es", name: "Divinity", group: "Mediaset" },
  { id: "Energy.es", name: "Energy", group: "Mediaset" },
  { id: "Boing.es", name: "Boing", group: "Mediaset" },
  { id: "Be.Mad.es", name: "Be Mad", group: "Mediaset" },
  { id: "DMAX.es", name: "DMAX", group: "Otras" },
  { id: "DKISS.es", name: "DKISS", group: "Otras" },
  { id: "Paramount.Network.es", name: "Paramount Network", group: "Otras" },
  { id: "TRECE.es", name: "TRECE", group: "Otras" },
  { id: "Real.Madrid.TV.es", name: "Real Madrid TV", group: "Otras" }
];
var CHANNEL_IDS = {};
TV_CHANNELS.forEach(function (c) { CHANNEL_IDS[c.id] = c; });

/* Nombres de canal tal como vienen en la guía de respaldo EPG_dobleM
   (verificados contra el archivo real el 2026-12-19) y su id canónico.
   En el respaldo faltan Paramount Network; FDF viene como «Factoría de
   Ficción». Se añaden variantes HD/sin HD por si la fuente cambia el
   nombre: un alias que no aparece en la guía simplemente no casa. */
var CHANNEL_ALIASES = {
  "La 1 HD": "La.1.es", "La 1": "La.1.es",
  "La 2": "La.2.es", "La 2 HD": "La.2.es",
  "24 Horas": "Canal.24.horas.es",
  "Clan": "Clan.TVE.es",
  "Teledeporte": "Teledeporte.es",
  "Antena 3 HD": "Antena.3.es", "Antena 3": "Antena.3.es",
  "La Sexta HD": "laSexta.es", "La Sexta": "laSexta.es", "laSexta": "laSexta.es",
  "Neox": "Neox.es",
  "Nova": "Nova.es",
  "Mega": "Mega.es",
  "Atreseries": "Atreseries.es",
  "Telecinco HD": "Telecinco.es", "Telecinco": "Telecinco.es",
  "Cuatro HD": "Cuatro.es", "Cuatro": "Cuatro.es",
  "Factoría de Ficción": "FDF.Telecinco.es", "FDF": "FDF.Telecinco.es",
  "Divinity": "Divinity.es",
  "Energy": "Energy.es",
  "Boing": "Boing.es",
  "Be Mad": "Be.Mad.es",
  "DMAX": "DMAX.es",
  "DKISS": "DKISS.es",
  "TRECE": "TRECE.es",
  "Real Madrid TV": "Real.Madrid.TV.es"
};
function resolveChannelId(rawId) {
  var id = String(rawId || "").trim();
  if (CHANNEL_IDS[id]) return id;
  return CHANNEL_ALIASES[id] || null;
}

var PRIMARY_URL = "https://epgshare01.online/epgshare01/epg_ripper_ES1.xml.gz";
var BACKUP_GZ_URL = "https://raw.githubusercontent.com/davidmuma/EPG_dobleM/master/EPG_dobleM.xml.gz";
var BACKUP_URL = "https://raw.githubusercontent.com/davidmuma/EPG_dobleM/master/EPG_dobleM.xml";
/* proxy.cors.dev primero, como en sports.js/gas.js/app.js. AllOrigins
   queda como último recurso con un timeout corto: con archivos grandes
   se queda colgado y no merece hacer esperar más. */
var PROXIES = [
  { name: "proxy.cors.dev", prefix: "https://proxy.cors.dev/", timeoutMs: 20000 },
  { name: "AllOrigins", prefix: "https://api.allorigins.win/raw?url=", timeoutMs: 12000 }
];
var BACKUP_GZ_TIMEOUT_MS = 30000;
var BACKUP_PLAIN_TIMEOUT_MS = 45000;
/* Una guía se considera completa si trae programas de al menos estos
   canales (la real trae 22 de 23; Paramount Network nunca trae). Con
   menos, se prueba la otra fuente y, si tampoco completa, se muestra
   lo que haya pero sin marcar la caché como «de hoy». */
var MIN_CHANNELS_WITH_PROGRAMS = 8;
var ERROR_NAME = "Programación no disponible temporalmente";

/* ---------- Funciones puras ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function normalizeText(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'").replace(/&#(\d+);/g, function (_, n) {
      var code = Number(n);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    });
}
/* Quita CDATA, decodifica entidades XML y limpia el ruido [COLOR ...] del
   respaldo. No inventa ni añade texto: solo limpia lo que viene. */
function cleanText(raw) {
  var s = String(raw || "");
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  s = decodeEntities(s);
  s = s.replace(/\[COLOR[^\]]*\]/gi, "").replace(/\[\/COLOR\]/gi, "");
  return s.replace(/\s+/g, " ").trim();
}
/* "20261210203000 +0000" (o "+0100", o sin zona) -> milisegundos UTC.
   La zona se resta: una hora "+0100" es una hora menos en UTC. */
function parseXmltvDate(raw) {
  var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s+([+-])(\d{2})(\d{2}))?$/.exec(String(raw || "").trim());
  if (!m) return null;
  var utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  if (!Number.isFinite(utc)) return null;
  if (m[7]) {
    var offsetMs = (Number(m[8]) * 60 + Number(m[9])) * 60000;
    utc -= (m[7] === "+" ? 1 : -1) * offsetMs;
  }
  return utc;
}
function localDayKey(ms) {
  var d = new Date(ms);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function formatTime(ms) {
  return new Date(ms).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}
function channelById(id) { return CHANNEL_IDS[id] || null; }

/* Parsea un XMLTV (texto plano) y devuelve { channelId: [programas] } con
   solo los 23 canales conocidos (aceptando también los nombres del
   respaldo vía CHANNEL_ALIASES) y solo los días indicados (claves
   locales "AAAA-MM-DD"). Cada programa:
   { id, channel, startMs, stopMs, title, desc }.
   Se usa un parseo por expresiones regulares (sin DOMParser) para que el
   mismo código funcione en el navegador y en los tests de Node. Solo se
   guardan los canales y días pedidos: el resto de la guía (cientos de
   canales) se descarta al parsear y nunca llega a la caché cifrada. */
function parseXmltv(xml, dayKeys) {
  var wanted = {};
  (dayKeys || []).forEach(function (k) { wanted[k] = true; });
  var out = {};
  var seen = {};
  var progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
  var match;
  while ((match = progRe.exec(String(xml || ""))) !== null) {
    var attrs = {};
    var attrRe = /([\w-]+)="([^"]*)"/g, a;
    while ((a = attrRe.exec(match[1])) !== null) attrs[a[1]] = a[2];
    var channel = resolveChannelId(decodeEntities(attrs.channel || ""));
    if (!channel) continue;
    var startMs = parseXmltvDate(attrs.start || "");
    if (startMs === null) continue;
    if (Object.keys(wanted).length && !wanted[localDayKey(startMs)]) continue;
    var stopMs = parseXmltvDate(attrs.stop || "");
    if (stopMs === null || stopMs <= startMs) stopMs = startMs + 3600000;
    var body = match[2] || "";
    var titleM = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body);
    var descM = /<desc[^>]*>([\s\S]*?)<\/desc>/i.exec(body);
    var title = cleanText(titleM ? titleM[1] : "");
    if (!title) continue;
    var dedupeKey = channel + ":" + startMs + ":" + title;
    if (seen[dedupeKey]) continue;
    seen[dedupeKey] = true;
    (out[channel] = out[channel] || []).push({
      id: channel + ":" + startMs,
      channel: channel,
      startMs: startMs,
      stopMs: stopMs,
      title: title,
      desc: cleanText(descM ? descM[1] : "")
    });
  }
  Object.keys(out).forEach(function (id) {
    out[id].sort(function (x, y) { return x.startMs - y.startMs; });
  });
  return out;
}
/* ¿La guía parseada está completa? Cuenta canales con programas y
   programas totales. Completa = al menos MIN_CHANNELS_WITH_PROGRAMS
   canales con algo para los días pedidos. */
function guideCompleteness(programsByChannel) {
  var channels = 0, programs = 0;
  Object.keys(programsByChannel || {}).forEach(function (id) {
    var list = programsByChannel[id] || [];
    if (list.length) channels++;
    programs += list.length;
  });
  return { channels: channels, programs: programs, complete: channels >= MIN_CHANNELS_WITH_PROGRAMS && programs > 0 };
}
/* Programas de un día concreto (clave local "AAAA-MM-DD"), ya ordenados. */
function programsForDay(programsByChannel, channelId, dayKey) {
  var list = (programsByChannel && programsByChannel[channelId]) || [];
  return list.filter(function (p) { return localDayKey(p.startMs) === dayKey; });
}
/* Días con datos en la caché (claves locales ordenadas). */
function availableDays(programsByChannel) {
  var set = {};
  Object.keys(programsByChannel || {}).forEach(function (id) {
    (programsByChannel[id] || []).forEach(function (p) { set[localDayKey(p.startMs)] = true; });
  });
  return Object.keys(set).sort();
}
/* En una lista ordenada: el programa en emisión ahora y el siguiente. */
function nowAndNext(list, nowMs) {
  var now = null, next = null;
  for (var i = 0; i < (list || []).length; i++) {
    var p = list[i];
    if (p.startMs <= nowMs && nowMs < p.stopMs) now = p;
    else if (p.startMs > nowMs && !next) next = p;
  }
  return { now: now, next: next };
}
/* Filtro por canal y búsqueda insensible a acentos (título y descripción). */
function filterChannels(channelList, programsByChannel, dayKey, channelId, query) {
  var q = normalizeText(query || "");
  return channelList.filter(function (c) {
    if (channelId && channelId !== "all" && c.id !== channelId) return false;
    if (!q) return true;
    var list = programsForDay(programsByChannel, c.id, dayKey);
    return list.some(function (p) { return normalizeText(p.title + " " + (p.desc || "")).includes(q); });
  });
}

/* ---------- Caché compacta (en la configuración local cifrada) ---------- */
function compactPrograms(programsByChannel) {
  var out = {};
  Object.keys(programsByChannel || {}).forEach(function (id) {
    if (!CHANNEL_IDS[id]) return;
    out[id] = (programsByChannel[id] || []).filter(function (p) {
      return p && Number.isFinite(p.startMs) && p.title;
    }).map(function (p) {
      /* Descripción recortada: la caché vive cifrada en los ajustes y
         no necesita sinopsis eternas. */
      return [p.startMs, p.stopMs, p.title, String(p.desc || "").slice(0, 400)];
    });
  });
  return out;
}
/* Expande la caché guardada. Tolera cualquier cosa corrupta o de un
   formato viejo (texto, array, filas que no son arrays, canales
   desconocidos, títulos vacíos): lo inválido se descarta y, si no queda
   nada, la caché se trata como inexistente y se vuelve a descargar.
   Nunca debe lanzar: una caché dañada no puede tumbar la pantalla. */
function expandPrograms(compact) {
  var out = {};
  if (!compact || typeof compact !== "object" || Array.isArray(compact)) return out;
  Object.keys(compact).forEach(function (id) {
    if (!CHANNEL_IDS[id] || !Array.isArray(compact[id])) return;
    var seen = {};
    var list = compact[id].map(function (row) {
      if (!Array.isArray(row) || !Number.isFinite(row[0])) return null;
      var title = String(row[2] || "").trim();
      if (!title) return null;
      var key = row[0] + ":" + title;
      if (seen[key]) return null;
      seen[key] = true;
      return {
        id: id + ":" + row[0], channel: id,
        startMs: row[0],
        stopMs: Number.isFinite(row[1]) && row[1] > row[0] ? row[1] : row[0] + 3600000,
        title: title, desc: String(row[3] || "")
      };
    }).filter(Boolean);
    if (list.length) {
      list.sort(function (x, y) { return x.startMs - y.startMs; });
      out[id] = list;
    }
  });
  return out;
}
function cacheHasPrograms(cache) {
  if (!cache || typeof cache !== "object") return false;
  return guideCompleteness(expandPrograms(cache.programs)).programs > 0;
}
/* La caché solo cuenta como «de hoy» si se descargó hoy, quedó marcada
   completa y de verdad contiene programas válidos para hoy o mañana.
   Una caché vacía, corrupta o incompleta con fecha de hoy NO bloquea
   la descarga (ese era el «el botón no va»: antes bastaba la fecha). */
function cacheIsFromToday(cache, nowMs) {
  if (!cache || typeof cache !== "object" || Array.isArray(cache)) return false;
  var now = nowMs === undefined ? Date.now() : nowMs;
  if (cache.fetchedDate !== localDayKey(now)) return false;
  if (cache.complete === false) return false;
  var days = availableDays(expandPrograms(cache.programs));
  var tomorrow = new Date(now);
  var tomorrowKeyValue = localDayKey(new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate() + 1).getTime());
  return days.indexOf(localDayKey(now)) !== -1 || days.indexOf(tomorrowKeyValue) !== -1;
}

/* ---------- Descarga ---------- */
function fetchWithTimeout(url, timeoutMs, wantBuffer) {
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
  return fetch(url, { signal: controller.signal, cache: "no-store" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return wantBuffer ? response.arrayBuffer() : response.text();
    })
    .finally(function () { clearTimeout(timer); });
}
async function gunzipText(buffer) {
  var bytes = new Uint8Array(buffer || new ArrayBuffer(0));
  if (bytes.length < 2) throw new Error("La guía llegó vacía. Se probará otra vía de descarga.");
  /* Si un proxy devuelve el XML ya descomprimido, se acepta tal cual. */
  if (bytes[0] === 0x3c) return new TextDecoder("utf-8").decode(bytes);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw new Error("La guía llegó en un formato no reconocido (puede que la vía de descarga la haya cortado). Se probará otra vía.");
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Este navegador no puede descomprimir la guía (falta DecompressionStream).");
  }
  try {
    var stream;
    if (typeof Blob !== "undefined" && Blob.prototype && typeof Blob.prototype.stream === "function") {
      stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    } else {
      stream = new Response(buffer).body.pipeThrough(new DecompressionStream("gzip"));
    }
    return await new Response(stream).text();
  } catch (error) {
    throw new Error("La guía llegó cortada o dañada y no se pudo descomprimir. Se probará otra vía de descarga.");
  }
}
function proxyTarget(proxy, url) {
  return proxy.prefix.endsWith("=") ? proxy.prefix + encodeURIComponent(url) : proxy.prefix + url;
}
/* Primaria (.gz) a través de los proxies, en orden. onAttempt avisa de
   cada intento para que la pantalla muestre en qué punto va. */
async function fetchPrimaryXml(onAttempt) {
  var lastError = null;
  for (var i = 0; i < PROXIES.length; i++) {
    var proxy = PROXIES[i];
    if (onAttempt) onAttempt(i);
    try {
      var buffer = await fetchWithTimeout(proxyTarget(proxy, PRIMARY_URL), proxy.timeoutMs, true);
      var xml = await gunzipText(buffer);
      if (!xml || xml.indexOf("<programme") === -1) throw new Error("La guía principal no trae programas.");
      return { xml: xml, source: "primary" };
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("La guía principal no respondió.");
}
/* Respaldo directo desde GitHub (CORS *): primero el .gz y, si el
   navegador no descomprime o falla, el XML plano. Sin proxies: con un
   archivo de este tamaño los proxies lo cortan. */
async function fetchBackupXml(onAttempt) {
  var lastError = null;
  if (onAttempt) onAttempt(0);
  try {
    var buffer = await fetchWithTimeout(BACKUP_GZ_URL, BACKUP_GZ_TIMEOUT_MS, true);
    var xmlGz = await gunzipText(buffer);
    if (!xmlGz || xmlGz.indexOf("<programme") === -1) throw new Error("La guía de respaldo no trae programas.");
    return { xml: xmlGz, source: "backup" };
  } catch (error) { lastError = error; }
  if (onAttempt) onAttempt(1);
  try {
    var xml = await fetchWithTimeout(BACKUP_URL, BACKUP_PLAIN_TIMEOUT_MS, false);
    if (!xml || xml.indexOf("<programme") === -1) throw new Error("La guía de respaldo no trae programas.");
    return { xml: xml, source: "backup" };
  } catch (error) { lastError = error; }
  throw lastError || new Error("La guía de respaldo no respondió.");
}
function sourceLabel(source) {
  return source === "backup" ? "EPG dobleM (guía pública)" : "EPGshare (guía pública)";
}

/* ---------- Estado del módulo ---------- */
var mountedRoot = null, mountedSettings = {}, persistSettings = null, hooks = {};
var current = { dayKey: "", channel: "all", query: "", expanded: null };
var loadState = "idle"; /* idle | loading | ready | error */
var loadError = "", loadPhase = "", loadGeneration = 0;
var saveWarning = "", cacheWasDamaged = false;

function todayKey() { return localDayKey(Date.now()); }
/* Mañana por calendario local, nunca sumando 86400000 ms: el día del
   cambio a horario de invierno dura 25 h y entre las 00:00 y la 01:00
   del 25-10-2026 «mañana» devolvería hoy. Acepta un instante opcional
   (milisegundos) para poder probarla. */
function tomorrowKey(nowMs) {
  var d = new Date(nowMs === undefined ? Date.now() : nowMs);
  return localDayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
}
/* Traduce un fallo de descarga a español claro. Los mensajes propios del
   módulo ya están en español y se conservan; los errores crudos del
   navegador o de la red («Failed to fetch», «NetworkError», «HTTP 503»…)
   se traducen a una frase comprensible, sin jerga técnica en inglés y
   sin el prefijo «Respaldo:». Si los dos fallos dicen lo mismo, se
   muestra una sola vez. */
function describeTvFailure(primaryError, backupError) {
  function one(error) {
    var m = String((error && error.message) || "");
    if (!m) return "";
    if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) return "No se pudo conectar con las guías de programación. Comprueba la conexión a Internet e inténtalo más tarde.";
    if (/abort|timeout|timed out/i.test(m)) return "La descarga tardó demasiado y se canceló. Inténtalo más tarde.";
    var http = /^HTTP (\d+)/.exec(m);
    if (http) return "La guía respondió con un error (HTTP " + http[1] + "). Inténtalo más tarde.";
    if (/decompressionstream|descomprimir/i.test(m) && !/cortada|dañada/i.test(m)) return "Este navegador no puede descomprimir la guía de programación.";
    if (/unexpected end|invalid|corrupt|truncated|gzip/i.test(m)) return "La guía llegó cortada o dañada. Inténtalo más tarde.";
    return m;
  }
  var parts = [one(primaryError), one(backupError)].filter(Boolean);
  var unique = parts.filter(function (v, i) { return parts.indexOf(v) === i; });
  return unique.join(" ") || "No se pudo descargar la guía de programación.";
}
function currentCache() {
  var cache = mountedSettings && mountedSettings.cache;
  return cache && typeof cache === "object" && !Array.isArray(cache) ? cache : {};
}
function cachePrograms() { return expandPrograms(currentCache().programs); }
function cacheDays() { return availableDays(cachePrograms()); }
function selectedDayKey() {
  /* Día elegido a mano con Hoy/Mañana: se respeta aunque no tenga datos
     (cada canal dirá «Sin datos de programación»). */
  if (current.dayKey) return current.dayKey;
  var days = cacheDays();
  if (days.indexOf(todayKey()) !== -1) return todayKey();
  if (days.indexOf(tomorrowKey()) !== -1) return tomorrowKey();
  /* Caché antigua sin hoy ni mañana: se muestra el día guardado más
     reciente (marcado como antiguo), no una pantalla vacía de hoy. */
  var past = days.filter(function (d) { return d < todayKey(); });
  if (past.length) return past[past.length - 1];
  if (days.length) return days[0];
  return todayKey();
}
function dayLabel(dayKey) {
  var parts = String(dayKey || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some(function (n) { return !Number.isFinite(n); })) return dayKey;
  return new Date(parts[0], parts[1] - 1, parts[2])
    .toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}
function statusLine() {
  var cache = currentCache();
  if (!cache.fetchedAt || !cacheHasPrograms(cache)) return "Todavía no se ha descargado la programación.";
  var fetched = new Date(cache.fetchedAt);
  if (!Number.isFinite(fetched.getTime())) return "Hay una programación guardada sin fecha válida.";
  var when = fetched.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  var stale = cache.fetchedDate && cache.fetchedDate !== todayKey();
  return "Datos de " + when + " · Fuente: " + sourceLabel(cache.source) +
    (stale ? " · Caché antigua" : "") +
    (cache.complete === false ? " · Guía incompleta" : "");
}
function findProgram(id) {
  var programs = cachePrograms();
  var found = null;
  Object.keys(programs).forEach(function (cid) {
    (programs[cid] || []).forEach(function (p) { if (p.id === id) found = p; });
  });
  return found;
}

function programRow(p, marks) {
  var isNow = marks.now && marks.now.id === p.id;
  var isNext = marks.next && marks.next.id === p.id;
  var expanded = current.expanded === p.id;
  var detail = "";
  if (expanded) {
    detail = '<div class="tv-program-detail">' +
      (p.desc ? "<p>" + esc(p.desc) + "</p>" : '<p class="muted">Sin descripción en la guía.</p>') +
      (hooks.addToAgenda ? '<button type="button" class="btn primary" data-tv-add-agenda="' + esc(p.id) + '">＋ Añadir a Agenda</button>' : "") +
      "</div>";
  }
  return '<article class="tv-program' + (isNow ? " tv-program--now" : "") + '" data-tv-program="' + esc(p.id) + '" role="button" tabindex="0" aria-expanded="' + (expanded ? "true" : "false") + '" title="Toca para ver el detalle">' +
    '<div class="tv-program-time">' + esc(formatTime(p.startMs)) + " – " + esc(formatTime(p.stopMs)) + "</div>" +
    '<div class="tv-program-main"><b>' + esc(p.title) + "</b>" +
    (isNow ? '<span class="pill tv-pill-now">● Ahora</span>' : "") +
    (isNext ? '<span class="pill">A continuación</span>' : "") +
    "</div>" + detail + "</article>";
}
function channelSection(c, dayKey, nowMs, programs) {
  var list = programsForDay(programs, c.id, dayKey);
  var q = normalizeText(current.query || "");
  if (q) list = list.filter(function (p) { return normalizeText(p.title + " " + (p.desc || "")).includes(q); });
  var marks = dayKey === todayKey() ? nowAndNext(list, nowMs) : { now: null, next: null };
  var body;
  if (!list.length && !q) body = '<p class="muted tv-no-data">Sin datos de programación.</p>';
  else if (!list.length) body = '<p class="muted tv-no-data">Sin coincidencias en este canal.</p>';
  else body = '<div class="tv-program-list">' + list.map(function (p) { return programRow(p, marks); }).join("") + "</div>";
  return '<section class="card tv-channel"><div class="section-head"><div><h3>' + esc(c.name) + '</h3><p>' + esc(c.group) + (list.length ? " · " + list.length + (list.length === 1 ? " programa" : " programas") : "") + "</p></div>" +
    (marks.now ? '<span class="pill tv-pill-now">● En emisión</span>' : "") +
    "</div>" + body + "</section>";
}
function render() {
  var root = mountedRoot;
  if (!root) return;
  /* Al re-renderizar por teclear en el buscador no se debe perder el
     foco ni el cursor (en el iPhone eso cortaba la búsqueda a la
     primera letra). */
  var focusId = "", selectionStart = null;
  if (typeof document !== "undefined" && document.activeElement && root.contains && root.contains(document.activeElement)) {
    focusId = document.activeElement.id || "";
    if (focusId === "tvSearch" && typeof document.activeElement.selectionStart === "number") {
      selectionStart = document.activeElement.selectionStart;
    }
  }
  var programs = cachePrograms();
  var dayKey = selectedDayKey();
  var nowMs = Date.now();
  var cache = currentCache();
  var hasCache = cacheHasPrograms(cache);
  var stale = hasCache && cache.fetchedDate && cache.fetchedDate !== todayKey();
  var showingOldDay = hasCache && dayKey !== todayKey() && dayKey !== tomorrowKey();
  var loading = loadState === "loading";

  var head = '<section class="section-head"><div><h2>📺 Cartelera TV</h2><p>Programación de hoy y mañana en la TDT</p></div>' +
    '<button type="button" class="btn primary tv-refresh-btn" data-tv-refresh' +
    (loading ? ' disabled aria-disabled="true"' : "") + ">" +
    (loading ? "Actualizando…" : "↻ Actualizar") + "</button></section>";

  var status = '<p class="muted tv-status">' + esc(statusLine()) + "</p>";
  if (loading) {
    status += '<p class="tv-loading" role="status" aria-live="polite">⏳ ' +
      esc(loadPhase || "Actualizando la programación…") +
      (hasCache ? " Mientras tanto se muestra la programación guardada." : "") + "</p>";
  } else if (stale || showingOldDay) {
    status += '<p class="tv-stale">' +
      (loadState === "error"
        ? "No se pudo actualizar. Se muestra la última programación guardada"
        : "Se muestra la programación guardada") +
      (showingOldDay ? " del " + esc(dayLabel(dayKey)) : "") +
      " (caché antigua). Pulsa «Actualizar» para reintentarlo.</p>";
  }
  if (saveWarning) status += '<p class="tv-error" role="alert">' + esc(saveWarning) + "</p>";
  /* Con error, la lista de canales, el selector Hoy/Mañana y el filtro se
     conservan (cada canal muestra «Sin datos de programación» o la caché
     antigua): solo se añade el aviso con el error encima y Reintentar. */
  var errorBanner = "";
  if (loadState === "error") {
    errorBanner = '<section class="card tv-error-card"><div class="empty"><b>' + esc(ERROR_NAME) + '</b>' +
      esc(loadError || "No se pudo descargar la guía de programación. Comprueba la conexión e inténtalo más tarde.") +
      '</div><div class="toolbar"><button type="button" class="btn primary tv-refresh-btn" data-tv-refresh>Reintentar</button></div>' +
      '<p class="muted">La programación procede de guías públicas gratuitas. Nunca se muestran horarios inventados.</p></section>';
  }

  var dayButtons = '<div class="tv-day-row" role="group" aria-label="Día">' +
    '<button type="button" class="btn ' + (dayKey === todayKey() ? "primary" : "secondary") + '" data-tv-day="' + todayKey() + '">Hoy</button>' +
    '<button type="button" class="btn ' + (dayKey === tomorrowKey() ? "primary" : "secondary") + '" data-tv-day="' + tomorrowKey() + '">Mañana</button>' +
    "</div>";
  var controls = '<section class="card tv-controls"><div class="form-grid">' +
    '<div class="field"><label for="tvChannel">Canal</label><select id="tvChannel"><option value="all">Todos los canales (23)</option>' +
    TV_CHANNELS.map(function (c) { return '<option value="' + esc(c.id) + '"' + (current.channel === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") +
    '</select></div>' +
    '<div class="field"><label for="tvSearch">Buscar programa</label><input id="tvSearch" type="search" placeholder="Ej. Telediario, película…" value="' + esc(current.query) + '"></div>' +
    "</div>" + dayButtons + status + "</section>";

  var visible = filterChannels(TV_CHANNELS, programs, dayKey, current.channel, current.query);
  var sections = visible.map(function (c) { return channelSection(c, dayKey, nowMs, programs); }).join("");
  if (!visible.length) {
    sections = '<section class="card"><div class="empty"><b>Sin coincidencias</b>Prueba con otro canal o con otra palabra.</div></section>';
  }
  var note = '<p class="muted tv-note">Fuentes: guía EPGshare y, como respaldo, EPG dobleM (guías públicas gratuitas). Los horarios se muestran en la hora local del dispositivo. Al abrir, la programación se descarga como mucho una vez al día si la guardada está completa; el botón «Actualizar» fuerza siempre una descarga nueva.</p>';
  root.innerHTML = head + errorBanner + controls + sections + note;

  if (focusId && root.querySelector) {
    var el = root.querySelector("#" + focusId);
    if (el && el.focus) {
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      if (selectionStart !== null && el.setSelectionRange) {
        try { el.setSelectionRange(selectionStart, selectionStart); } catch (e) { /* sin cursor que restaurar */ }
      }
    }
  }
}

/* Guarda la guía descargada. La copia en memoria se actualiza siempre
   (para poder mostrarla aunque falle el guardado cifrado); si guardar
   falla se avisa en pantalla, pero los programas no se pierden. */
async function saveCache(programsByChannel, source, complete) {
  var now = new Date();
  mountedSettings = Object.assign({}, mountedSettings, {
    cache: {
      fetchedAt: now.toISOString(),
      fetchedDate: localDayKey(now.getTime()),
      source: source,
      complete: complete !== false,
      programs: compactPrograms(programsByChannel)
    }
  });
  cacheWasDamaged = false;
  if (!persistSettings) return true;
  try {
    await persistSettings(mountedSettings);
    return true;
  } catch (error) {
    saveWarning = "La programación se descargó y se muestra, pero no se pudo guardar en el dispositivo (" +
      String((error && error.message) || "error de guardado") +
      "). Al cerrar la app habrá que descargarla de nuevo.";
    return false;
  }
}
function setPhase(generation, text) {
  if (generation !== loadGeneration) return;
  loadPhase = text;
  render();
}
async function refresh(force) {
  if (!mountedRoot) return;
  if (loadState === "loading") return; /* ya hay una descarga en marcha */
  var generation = ++loadGeneration;
  /* Al abrir, máximo una descarga al día si la caché de hoy está sana y
     completa. El botón (force) salta siempre esta comprobación. */
  if (!force && cacheIsFromToday(currentCache())) {
    loadState = "ready"; loadError = ""; render(); return;
  }
  loadState = "loading"; loadError = ""; saveWarning = "";
  loadPhase = "Actualizando la programación… Descargando la guía principal.";
  render();
  var days = [todayKey(), tomorrowKey()];
  var candidates = [];
  var primaryError = null, backupError = null;

  try {
    var fetched = await fetchPrimaryXml(function (attempt) {
      if (attempt > 0) setPhase(generation, "Actualizando la programación… Probando otra vía de descarga para la guía principal.");
    });
    var parsed = parseXmltv(fetched.xml, days);
    var check = guideCompleteness(parsed);
    if (!check.programs) throw new Error("La guía principal no trae programas de estos canales para hoy y mañana.");
    candidates.push({ programs: parsed, source: fetched.source, check: check });
  } catch (error) { primaryError = error; }

  if (generation !== loadGeneration) return;
  var best = candidates[0] || null;
  if (!best || !best.check.complete) {
    setPhase(generation, best
      ? "Actualizando la programación… La guía principal vino incompleta; probando la guía de respaldo."
      : "Actualizando la programación… La guía principal no respondió; probando la guía de respaldo.");
    try {
      var backup = await fetchBackupXml(function (attempt) {
        if (attempt > 0) setPhase(generation, "Actualizando la programación… Probando la guía de respaldo en formato plano (puede tardar).");
      });
      var parsedBackup = parseXmltv(backup.xml, days);
      var checkBackup = guideCompleteness(parsedBackup);
      if (!checkBackup.programs) throw new Error("La guía de respaldo no trae programas de estos canales para hoy y mañana.");
      candidates.push({ programs: parsedBackup, source: backup.source, check: checkBackup });
    } catch (error) { backupError = error; }
  }
  if (generation !== loadGeneration) return;

  /* Mejor candidata: la completa si la hay; si no, la que traiga más
     canales (y, en empate, la principal, que va primero). */
  candidates.sort(function (x, y) {
    if (x.check.complete !== y.check.complete) return x.check.complete ? -1 : 1;
    return y.check.channels - x.check.channels;
  });
  best = candidates[0] || null;

  if (best) {
    await saveCache(best.programs, best.source, best.check.complete);
    if (generation !== loadGeneration) return;
    current.dayKey = "";
    if (best.check.complete) {
      loadState = "ready"; loadError = "";
      render();
      if (hooks.toast) hooks.toast(saveWarning ? "Programación actualizada, pero no se pudo guardar." : "Programación actualizada.");
    } else {
      /* Se muestra lo descargado, pero la caché queda marcada incompleta
         para que el próximo intento vuelva a descargar. */
      loadState = "error";
      loadError = "La guía descargada vino incompleta (solo " + best.check.channels +
        " de 23 canales con programas para hoy y mañana). Se muestra lo que llegó; pulsa «Reintentar» para volver a intentarlo.";
      render();
      if (hooks.toast) hooks.toast("Programación incompleta. Pulsa Reintentar.");
    }
    return;
  }

  loadError = describeTvFailure(primaryError, backupError);
  if (cacheWasDamaged) {
    loadError += " La copia guardada en el dispositivo estaba dañada o vacía, así que no se puede mostrar.";
  }
  loadState = "error";
  render();
  if (hooks.toast) hooks.toast(ERROR_NAME + ".");
}

function bind(root) {
  if (root._tvBound) return;
  root._tvBound = true;
  root.addEventListener("click", function (e) {
    if (!e.target || typeof e.target.closest !== "function") return;
    var refreshBtn = e.target.closest("[data-tv-refresh]");
    if (refreshBtn) { refresh(true); return; }
    var dayBtn = e.target.closest("[data-tv-day]");
    if (dayBtn) { current.dayKey = dayBtn.dataset.tvDay; current.expanded = null; render(); return; }
    var addBtn = e.target.closest("[data-tv-add-agenda]");
    if (addBtn) {
      var p = findProgram(addBtn.dataset.tvAddAgenda);
      if (!p) return;
      if (hooks.addToAgenda) {
        var channel = channelById(p.channel);
        hooks.addToAgenda({
          id: p.id, title: p.title, desc: p.desc,
          channelId: p.channel, channelName: channel ? channel.name : p.channel,
          dateKey: localDayKey(p.startMs), time: formatTime(p.startMs), endTime: formatTime(p.stopMs)
        });
      }
      return;
    }
    var row = e.target.closest("[data-tv-program]");
    if (row) {
      current.expanded = current.expanded === row.dataset.tvProgram ? null : row.dataset.tvProgram;
      render();
    }
  });
  root.addEventListener("keydown", function (e) {
    if (!e.target || typeof e.target.closest !== "function") return;
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("[data-tv-add-agenda]") || e.target.closest("[data-tv-refresh]") || e.target.closest("[data-tv-day]")) return;
    var row = e.target.closest("[data-tv-program]");
    if (!row) return;
    e.preventDefault();
    current.expanded = current.expanded === row.dataset.tvProgram ? null : row.dataset.tvProgram;
    render();
  });
  root.addEventListener("change", function (e) {
    if (e.target && e.target.id === "tvChannel") { current.channel = e.target.value; current.expanded = null; render(); }
  });
  root.addEventListener("input", function (e) {
    if (e.target && e.target.id === "tvSearch") { current.query = e.target.value; current.expanded = null; render(); }
  });
}

async function mount(root, settings, onSave, hooksArg) {
  if (!root) return;
  /* Si ya hay una descarga en marcha (p. ej. la app re-renderizó la
     vista), se engancha a ella en vez de empezar otra: reiniciar la
     descarga en cada render era otra forma de no ver nunca programas. */
  if (loadState === "loading") {
    mountedRoot = root;
    persistSettings = onSave || persistSettings;
    hooks = hooksArg || hooks;
    bind(root);
    render();
    return;
  }
  mountedRoot = root;
  mountedSettings = settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {};
  persistSettings = onSave || null;
  hooks = hooksArg || {};
  current = { dayKey: "", channel: "all", query: "", expanded: null };
  loadState = "idle"; loadError = ""; loadPhase = ""; saveWarning = "";
  var cache = currentCache();
  cacheWasDamaged = !!(cache.fetchedAt || cache.programs) && !cacheHasPrograms(cache);
  bind(root);
  if (cacheIsFromToday(cache)) { loadState = "ready"; render(); return; }
  /* Con caché antigua se pinta enseguida (marcada como antigua) y se
     actualiza en segundo plano; sin caché, refresh pinta el estado
     «Actualizando…» desde el primer momento. */
  if (cacheHasPrograms(cache)) { loadState = "ready"; render(); }
  await refresh(false);
}

window.MiDiaTv = Object.freeze({
  mount: mount,
  version: "1.1.0",
  pure: {
    TV_CHANNELS: TV_CHANNELS,
    CHANNEL_ALIASES: CHANNEL_ALIASES,
    PRIMARY_URL: PRIMARY_URL,
    BACKUP_URL: BACKUP_URL,
    BACKUP_GZ_URL: BACKUP_GZ_URL,
    PROXIES: PROXIES,
    ERROR_NAME: ERROR_NAME,
    cleanText: cleanText,
    parseXmltvDate: parseXmltvDate,
    parseXmltv: parseXmltv,
    guideCompleteness: guideCompleteness,
    resolveChannelId: resolveChannelId,
    programsForDay: programsForDay,
    availableDays: availableDays,
    nowAndNext: nowAndNext,
    filterChannels: filterChannels,
    localDayKey: localDayKey,
    todayKey: todayKey,
    tomorrowKey: tomorrowKey,
    describeTvFailure: describeTvFailure,
    formatTime: formatTime,
    channelById: channelById,
    normalizeText: normalizeText,
    compactPrograms: compactPrograms,
    expandPrograms: expandPrograms,
    cacheHasPrograms: cacheHasPrograms,
    cacheIsFromToday: cacheIsFromToday
  }
});
})();
