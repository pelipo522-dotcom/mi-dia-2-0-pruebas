/* Mi Día 2.0 · Cartelera TV (test.100)
 * Programación de hoy y mañana de 23 cadenas de la TDT nacional.
 * Fuentes públicas y gratuitas, sin clave:
 *  - PRIMARIA: XMLTV gzip de EPGshare (epgshare01.online), horas en UTC.
 *    No envía CORS: se pide a través de los proxies que ya usa la app
 *    (AllOrigins primero, proxy.cors.dev como respaldo) y se descomprime
 *    en el navegador con DecompressionStream.
 *  - RESPALDO: XMLTV plano de EPG_dobleM en GitHub (CORS *), horas en
 *    +0100; puede traer programas viejos (se filtran por fecha) y títulos
 *    con ruido [COLOR ...]...[/COLOR] (se limpia).
 * La programación nunca se inventa: si ninguna fuente responde, se muestra
 * el error con su nombre y, si hay caché, se enseña la caché indicando
 * que es antigua. Máximo una descarga al día (se guarda la fecha).
 * Paramount Network está declarado en la fuente primaria pero no trae
 * programas (y falta en el respaldo): ese canal muestra «Sin datos de
 * programación», nunca datos falsos. Todo local y cifrado (LOPD).
 * Sin confirm() ni prompt() nativos. */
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

var PRIMARY_URL = "https://epgshare01.online/epgshare01/epg_ripper_ES1.xml.gz";
var BACKUP_URL = "https://raw.githubusercontent.com/davidmuma/EPG_dobleM/master/EPG_dobleM.xml";
var PROXIES = [
  { name: "AllOrigins", prefix: "https://api.allorigins.win/raw?url=" },
  { name: "proxy.cors.dev", prefix: "https://proxy.cors.dev/" }
];
var FETCH_TIMEOUT_MS = 25000;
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
/* Quita CDATA, decodifica entidades XML y limpia el ruido [COLOR ...] del
   respaldo. No inventa ni añade texto: solo limpia lo que viene. */
function cleanText(raw) {
  var s = String(raw || "");
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  s = s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'").replace(/&#(\d+);/g, function (_, n) {
      var code = Number(n);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    });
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
   solo los 23 canales conocidos y solo los días indicados (claves locales
   "AAAA-MM-DD"). Cada programa: { id, channel, startMs, stopMs, title, desc }.
   Se usa un parseo por expresiones regulares (sin DOMParser) para que el
   mismo código funcione en el navegador y en los tests de Node. */
function parseXmltv(xml, dayKeys) {
  var wanted = {};
  (dayKeys || []).forEach(function (k) { wanted[k] = true; });
  var out = {};
  var progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
  var match;
  while ((match = progRe.exec(String(xml || ""))) !== null) {
    var attrs = {};
    var attrRe = /(\w+)="([^"]*)"/g, a;
    while ((a = attrRe.exec(match[1])) !== null) attrs[a[1]] = a[2];
    var channel = attrs.channel || "";
    if (!CHANNEL_IDS[channel]) continue;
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
    out[id] = (programsByChannel[id] || []).map(function (p) {
      return [p.startMs, p.stopMs, p.title, p.desc || ""];
    });
  });
  return out;
}
function expandPrograms(compact) {
  var out = {};
  Object.keys(compact || {}).forEach(function (id) {
    out[id] = (compact[id] || []).map(function (row) {
      if (!Array.isArray(row) || !Number.isFinite(row[0])) return null;
      return {
        id: id + ":" + row[0], channel: id,
        startMs: row[0], stopMs: Number.isFinite(row[1]) ? row[1] : row[0] + 3600000,
        title: String(row[2] || ""), desc: String(row[3] || "")
      };
    }).filter(Boolean);
  });
  return out;
}
function cacheIsFromToday(cache) {
  return !!cache && cache.fetchedDate === localDayKey(Date.now()) && !!cache.programs;
}

/* ---------- Descarga ---------- */
function fetchWithTimeout(url, timeoutMs, wantBuffer) {
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, timeoutMs || FETCH_TIMEOUT_MS);
  return fetch(url, { signal: controller.signal, cache: "no-store" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return wantBuffer ? response.arrayBuffer() : response.text();
    })
    .finally(function () { clearTimeout(timer); });
}
async function gunzipText(buffer) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Este navegador no puede descomprimir la guía (falta DecompressionStream).");
  }
  var stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}
/* Primaria (.gz) a través de los proxies; si el navegador no descomprime,
   se usa el respaldo plano. Devuelve { xml, source }. */
async function fetchPrimaryXml() {
  var lastError = null;
  for (var i = 0; i < PROXIES.length; i++) {
    var proxy = PROXIES[i];
    var target = proxy.prefix.endsWith("=") ? proxy.prefix + encodeURIComponent(PRIMARY_URL) : proxy.prefix + PRIMARY_URL;
    try {
      var buffer = await fetchWithTimeout(target, FETCH_TIMEOUT_MS, true);
      var xml = await gunzipText(buffer);
      if (!xml || xml.indexOf("<programme") === -1) throw new Error("La guía primaria no trae programas.");
      return { xml: xml, source: "primary" };
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("La guía primaria no respondió.");
}
async function fetchBackupXml() {
  var lastError = null;
  var urls = [BACKUP_URL];
  PROXIES.forEach(function (proxy) {
    urls.push(proxy.prefix.endsWith("=") ? proxy.prefix + encodeURIComponent(BACKUP_URL) : proxy.prefix + BACKUP_URL);
  });
  for (var i = 0; i < urls.length; i++) {
    try {
      var xml = await fetchWithTimeout(urls[i], FETCH_TIMEOUT_MS, false);
      if (!xml || xml.indexOf("<programme") === -1) throw new Error("La guía de respaldo no trae programas.");
      return { xml: xml, source: "backup" };
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("La guía de respaldo no respondió.");
}
function sourceLabel(source) {
  return source === "backup" ? "EPG dobleM (guía pública)" : "EPGshare (guía pública)";
}

/* ---------- Estado del módulo ---------- */
var mountedRoot = null, mountedSettings = {}, persistSettings = null, hooks = {};
var current = { dayKey: "", channel: "all", query: "", expanded: null };
var loadState = "idle"; /* idle | loading | ready | error */
var loadError = "", loadGeneration = 0;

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
    if (/decompressionstream|descomprimir/i.test(m)) return "Este navegador no puede descomprimir la guía de programación.";
    return m;
  }
  var parts = [one(primaryError), one(backupError)].filter(Boolean);
  var unique = parts.filter(function (v, i) { return parts.indexOf(v) === i; });
  return unique.join(" ") || "No se pudo descargar la guía de programación.";
}
function cachePrograms() { return expandPrograms((mountedSettings.cache || {}).programs); }
function cacheDays() { return availableDays(cachePrograms()); }
function selectedDayKey() {
  var days = cacheDays();
  if (current.dayKey && days.indexOf(current.dayKey) !== -1) return current.dayKey;
  if (days.indexOf(todayKey()) !== -1) return todayKey();
  if (days.indexOf(tomorrowKey()) !== -1) return tomorrowKey();
  return todayKey();
}
function statusLine() {
  var cache = mountedSettings.cache || {};
  if (!cache.fetchedAt) return "Todavía no se ha descargado la programación.";
  var when = new Date(cache.fetchedAt).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  var stale = cache.fetchedDate && cache.fetchedDate !== todayKey();
  return "Datos de " + when + " · Fuente: " + sourceLabel(cache.source) + (stale ? " · Caché antigua" : "");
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
    var channel = channelById(p.channel);
    detail = '<div class="tv-program-detail">' +
      (p.desc ? "<p>" + esc(p.desc) + "</p>" : '<p class="muted">Sin descripción en la guía.</p>') +
      (hooks.addToAgenda ? '<button class="btn primary" data-tv-add-agenda="' + esc(p.id) + '">＋ Añadir a Agenda</button>' : "") +
      "</div>";
  }
  return '<article class="tv-program' + (isNow ? " tv-program--now" : "") + '" data-tv-program="' + esc(p.id) + '" title="Toca para ver el detalle">' +
    '<div class="tv-program-time">' + esc(formatTime(p.startMs)) + " – " + esc(formatTime(p.stopMs)) + "</div>" +
    '<div class="tv-program-main"><b>' + esc(p.title) + "</b>" +
    (isNow ? '<span class="pill tv-pill-now">● Ahora</span>' : "") +
    (isNext ? '<span class="pill">A continuación</span>' : "") +
    "</div>" + detail + "</article>";
}
function channelSection(c, dayKey, nowMs) {
  var list = programsForDay(cachePrograms(), c.id, dayKey);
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
  var dayKey = selectedDayKey();
  var nowMs = Date.now();
  var cache = mountedSettings.cache || {};
  var stale = !!cache.fetchedAt && cache.fetchedDate && cache.fetchedDate !== todayKey();

  var head = '<section class="section-head"><div><h2>📺 Cartelera TV</h2><p>Programación de hoy y mañana en la TDT</p></div>' +
    '<button class="btn primary" data-tv-refresh>↻ Actualizar</button></section>';

  var status = '<p class="muted tv-status">' + esc(statusLine()) + "</p>";
  if (stale) status += '<p class="tv-stale">Mostrando la última programación guardada. La fuente no respondió al actualizar.</p>';
  if (loadState === "loading") status += '<p class="muted">Descargando la programación…</p>';
  /* Con error, la lista de canales, el selector Hoy/Mañana y el filtro se
     conservan (cada canal muestra «Sin datos de programación»): solo se
     añade el aviso con el error encima y el botón Reintentar. */
  var errorBanner = "";
  if (loadState === "error") {
    errorBanner = '<section class="card"><div class="empty"><b>' + esc(ERROR_NAME) + '</b>' +
      esc(loadError || "No se pudo descargar la guía de programación. Comprueba la conexión e inténtalo más tarde.") +
      '</div><div class="toolbar"><button class="btn primary" data-tv-refresh>Reintentar</button></div>' +
      '<p class="muted">La programación procede de guías públicas gratuitas. Nunca se muestran horarios inventados.</p></section>';
  }

  var dayButtons = '<div class="tv-day-row" role="group" aria-label="Día">' +
    '<button class="btn ' + (dayKey === todayKey() ? "primary" : "secondary") + '" data-tv-day="' + todayKey() + '">Hoy</button>' +
    '<button class="btn ' + (dayKey === tomorrowKey() ? "primary" : "secondary") + '" data-tv-day="' + tomorrowKey() + '">Mañana</button>' +
    "</div>";
  var controls = '<section class="card tv-controls"><div class="form-grid">' +
    '<div class="field"><label for="tvChannel">Canal</label><select id="tvChannel"><option value="all">Todos los canales (23)</option>' +
    TV_CHANNELS.map(function (c) { return '<option value="' + esc(c.id) + '"' + (current.channel === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") +
    '</select></div>' +
    '<div class="field"><label for="tvSearch">Buscar programa</label><input id="tvSearch" type="search" placeholder="Ej. Telediario, película…" value="' + esc(current.query) + '"></div>' +
    "</div>" + dayButtons + status + "</section>";

  var visible = filterChannels(TV_CHANNELS, cachePrograms(), dayKey, current.channel, current.query);
  var sections = visible.map(function (c) { return channelSection(c, dayKey, nowMs); }).join("");
  if (!visible.length) {
    sections = '<section class="card"><div class="empty"><b>Sin coincidencias</b>Prueba con otro canal o con otra palabra.</div></section>';
  }
  var note = '<p class="muted tv-note">Fuentes: guía EPGshare y, como respaldo, EPG dobleM (guías públicas gratuitas). Los horarios se muestran en la hora local del dispositivo. La programación se descarga como mucho una vez al día.</p>';
  root.innerHTML = head + errorBanner + controls + sections + note;
}

async function saveCache(programsByChannel, source) {
  var now = new Date();
  mountedSettings = Object.assign({}, mountedSettings, {
    cache: {
      fetchedAt: now.toISOString(),
      fetchedDate: localDayKey(now.getTime()),
      source: source,
      programs: compactPrograms(programsByChannel)
    }
  });
  if (persistSettings) await persistSettings(mountedSettings);
}
async function refresh(force) {
  var root = mountedRoot;
  if (!root) return;
  var generation = ++loadGeneration;
  var cache = mountedSettings.cache || {};
  /* Máximo una descarga al día: si la caché es de hoy, no se vuelve a bajar. */
  if (cacheIsFromToday(cache) && !force) { loadState = "ready"; render(); return; }
  if (cacheIsFromToday(cache) && force) {
    if (hooks.toast) hooks.toast("La programación de hoy ya está descargada.");
    loadState = "ready"; render(); return;
  }
  loadState = "loading"; loadError = ""; render();
  var days = [todayKey(), tomorrowKey()];
  try {
    var fetched = await fetchPrimaryXml();
    var parsed = parseXmltv(fetched.xml, days);
    if (!Object.keys(parsed).length) throw new Error("La guía primaria no trae programas de estos canales para hoy y mañana.");
    if (generation !== loadGeneration) return;
    await saveCache(parsed, fetched.source);
    loadState = "ready"; render();
    if (hooks.toast) hooks.toast("Programación actualizada.");
  } catch (primaryError) {
    try {
      var backup = await fetchBackupXml();
      var parsedBackup = parseXmltv(backup.xml, days);
      if (!Object.keys(parsedBackup).length) throw new Error("La guía de respaldo no trae programas de estos canales para hoy y mañana.");
      if (generation !== loadGeneration) return;
      await saveCache(parsedBackup, backup.source);
      loadState = "ready"; render();
      if (hooks.toast) hooks.toast("Programación actualizada desde la guía de respaldo.");
    } catch (backupError) {
      if (generation !== loadGeneration) return;
      loadError = describeTvFailure(primaryError, backupError);
      loadState = "error";
      render();
      if (hooks.toast) hooks.toast(ERROR_NAME + ".");
    }
  }
}

function bind(root) {
  if (root._tvBound) return;
  root._tvBound = true;
  root.addEventListener("click", function (e) {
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
  root.addEventListener("change", function (e) {
    if (e.target && e.target.id === "tvChannel") { current.channel = e.target.value; current.expanded = null; render(); }
  });
  root.addEventListener("input", function (e) {
    if (e.target && e.target.id === "tvSearch") { current.query = e.target.value; current.expanded = null; render(); }
  });
}

async function mount(root, settings, onSave, hooksArg) {
  if (!root) return;
  mountedRoot = root;
  mountedSettings = settings || {};
  persistSettings = onSave || null;
  hooks = hooksArg || {};
  current = { dayKey: "", channel: "all", query: "", expanded: null };
  loadState = "idle"; loadError = "";
  bind(root);
  var cache = mountedSettings.cache || {};
  if (cacheIsFromToday(cache)) { loadState = "ready"; render(); return; }
  if (cache.fetchedAt) { loadState = "ready"; render(); }
  await refresh(false);
}

window.MiDiaTv = Object.freeze({
  mount: mount,
  version: "1.0.0",
  pure: {
    TV_CHANNELS: TV_CHANNELS,
    PRIMARY_URL: PRIMARY_URL,
    BACKUP_URL: BACKUP_URL,
    ERROR_NAME: ERROR_NAME,
    cleanText: cleanText,
    parseXmltvDate: parseXmltvDate,
    parseXmltv: parseXmltv,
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
    cacheIsFromToday: cacheIsFromToday
  }
});
})();
