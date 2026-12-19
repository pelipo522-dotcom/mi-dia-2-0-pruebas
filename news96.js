/* Mi Todo — Escuchar las noticias (test.96, item 10).
   Convierte los titulares de Inicio (data.settings.newsCache, los que
   carga loadNews en app.js) en un texto corto para leer en voz alta
   y los lee con el mismo patrón que advisorSpeak (app.js): la
   síntesis de voz del navegador, idioma es-ES, velocidad del Asesor
   (advisorRate) y cancelando cualquier lectura anterior antes de
   empezar. Botón de parada mientras suena.
   Privacidad (LOPD): los titulares ya están guardados en este
   dispositivo; la lectura se hace con la voz del propio navegador,
   sin enviar nada a ningún servidor. Si no hay titulares o el
   navegador no puede leer, se avisa con un toast visible, nunca en
   silencio. En Safari de iPhone la lectura en voz alta sí funciona
   (lo que no funciona es el dictado). */
(function(){
"use strict";

var VERSION = 1;
var MAX_HEADLINES = 5;
var MAX_TITLE_CHARS = 160;
var VALID_RATES = [0.8, 1, 1.2];
var ORDINALS = ["Primero", "Segundo", "Tercero", "Cuarto", "Quinto"];

function cleanText(value){
  return String(value == null ? "" : value)
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/www\.\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function endSentence(text){
  if (/[.!?…:;]$/.test(text)) return text;
  return text + ".";
}
function truncateTitle(title){
  if (title.length <= MAX_TITLE_CHARS) return title;
  return title.slice(0, MAX_TITLE_CHARS - 1).replace(/\s+\S*$/, "").trim() + "…";
}
function validRate(rate){
  var r = Number(rate);
  return VALID_RATES.indexOf(r) >= 0 ? r : 1;
}
function toastMsg(deps, msg){
  try { if (deps && typeof deps.toast === "function") deps.toast(msg); } catch (e) { /* el aviso es informativo; nunca bloquea la acción */ }
}
function getSpeech(deps){
  if (deps && deps.speech) return deps.speech;
  if (typeof window !== "undefined" && window && window.speechSynthesis) return window.speechSynthesis;
  return null;
}
function getUtteranceCtor(deps){
  if (deps && deps.Utterance) return deps.Utterance;
  if (typeof SpeechSynthesisUtterance !== "undefined") return SpeechSynthesisUtterance;
  return null;
}

/* ---------- Fecha real de los titulares y reloj del dispositivo ----------
   La voz no debe decir «titulares de hoy» si la caché es vieja: quien
   escucha sin mirar la pantalla se lo cree. La intro declara siempre
   cuándo se descargaron (savedAt de la caché) o que no consta.
   Y si un documento del robot viene fechado en el futuro respecto al
   reloj del dispositivo, la causa probable es que ese reloj está
   atrasado: el error lo nombra en español en vez de decir solo
   «archivo viejo o vacío» y caer a los proxies en silencio. */
var CLOCK_SKEW_TOLERANCE_MS = 15 * 60 * 1000;

function savedAtMs(value){
  if (value == null || value === "") return null;
  var n = typeof value === "number" ? value : Date.parse(String(value));
  return Number.isFinite(n) && n > 0 ? n : null;
}
function formatSavedAt(ms){
  try {
    return new Date(ms).toLocaleString("es-ES", {
      weekday: "long", day: "numeric", month: "long",
      hour: "2-digit", minute: "2-digit"
    });
  } catch (e) { return new Date(ms).toISOString(); }
}
function sameLocalDay(a, b){
  var da = new Date(a), db = new Date(b);
  return da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}
/* headlinesIntro(savedAt, nowMs): frase inicial honesta para la voz. */
function headlinesIntro(savedAt, nowMs){
  var saved = savedAtMs(savedAt);
  var now = Number.isFinite(Number(nowMs)) && nowMs != null ? Number(nowMs) : Date.now();
  if (saved === null) {
    return "Estos son los titulares guardados. No consta cuándo se descargaron, así que pueden no ser de hoy.";
  }
  if (saved - now > CLOCK_SKEW_TOLERANCE_MS) {
    return "Estos son los titulares guardados. Su fecha de descarga (" + formatSavedAt(saved) +
      ") es posterior a la hora actual del dispositivo, así que el reloj del dispositivo puede estar atrasado. Comprueba la fecha y la hora en los ajustes del dispositivo.";
  }
  if (sameLocalDay(saved, now)) {
    return "Estos son los titulares de hoy, descargados el " + formatSavedAt(saved) + ".";
  }
  return "Estos son los titulares guardados, descargados el " + formatSavedAt(saved) +
    ". No son de hoy: la última descarga es de esa fecha.";
}

/* robotNewsStatus(doc, nowMs, maxAgeMs): ¿se puede usar el news.json
   del robot? Devuelve { usable, reason, message } con el motivo en
   español. Un generatedAt en el futuro (más allá de la tolerancia de
   15 min por pequeñas diferencias de reloj) nombra el reloj del
   dispositivo como causa probable. Dentro de la tolerancia se acepta
   como fresco, con aviso en message. */
function robotNewsStatus(doc, nowMs, maxAgeMs){
  var now = Number.isFinite(Number(nowMs)) && nowMs != null ? Number(nowMs) : Date.now();
  var maxAge = Number.isFinite(Number(maxAgeMs)) && Number(maxAgeMs) > 0
    ? Number(maxAgeMs) : 6 * 3600000;
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || doc.version !== 1) {
    return { usable: false, reason: "bad-doc",
      message: "El archivo de noticias del robot no tiene el formato esperado." };
  }
  var generatedAt = Date.parse(doc.generatedAt || "");
  if (!Number.isFinite(generatedAt)) {
    return { usable: false, reason: "bad-date",
      message: "El archivo de noticias del robot no trae una fecha válida." };
  }
  var age = now - generatedAt;
  if (age < -CLOCK_SKEW_TOLERANCE_MS) {
    return { usable: false, reason: "clock-behind",
      message: "Las noticias del robot vienen fechadas en el futuro (" + formatSavedAt(generatedAt) +
        ") respecto a este dispositivo. La causa probable es que el reloj del dispositivo está atrasado: comprueba la fecha y la hora en los ajustes del dispositivo. Mientras tanto se intentará con las fuentes directas y se conservarán los titulares guardados con su fecha." };
  }
  if (age >= maxAge) {
    return { usable: false, reason: "stale",
      message: "El archivo de noticias del robot es de hace más de " +
        Math.round(maxAge / 3600000) + " horas (" + formatSavedAt(generatedAt) + ")." };
  }
  var sections = doc.home && doc.home.sections;
  if (!Array.isArray(sections) ||
      !sections.some(function(s){ return Array.isArray(s.items) && s.items.length > 0; })) {
    return { usable: false, reason: "empty",
      message: "El archivo de noticias del robot no trae titulares." };
  }
  return { usable: true, reason: "ok",
    message: age < 0
      ? "Titulares del robot aceptados; su fecha va unos minutos por delante del reloj del dispositivo."
      : "" };
}

/* newsCacheStatus(savedAt, nowMs, refreshAfterMs): edad de la caché y
   si toca refrescar. Una caché fechada en el futuro ya no congela el
   refresco hasta que el reloj la «alcance»: toca refrescar y se
   nombra el reloj como causa probable. */
function newsCacheStatus(savedAt, nowMs, refreshAfterMs){
  var now = Number.isFinite(Number(nowMs)) && nowMs != null ? Number(nowMs) : Date.now();
  var refreshAfter = Number.isFinite(Number(refreshAfterMs)) && Number(refreshAfterMs) > 0
    ? Number(refreshAfterMs) : 60 * 60 * 1000;
  var saved = savedAtMs(savedAt);
  if (saved === null) return { ageMs: null, refreshDue: true, clockSuspect: false, message: "" };
  var age = now - saved;
  if (age < -CLOCK_SKEW_TOLERANCE_MS) {
    return { ageMs: age, refreshDue: true, clockSuspect: true,
      message: "Los titulares guardados están fechados en el futuro (" + formatSavedAt(saved) +
        "). La causa probable es que el reloj del dispositivo está atrasado; comprueba la fecha y la hora en los ajustes del dispositivo." };
  }
  return { ageMs: age, refreshDue: age >= refreshAfter, clockSuspect: false, message: "" };
}

/* ---------- Backoff de noticias sin red ----------
   Sin red, cada render de Inicio puede relanzar la descarga completa
   (robot + 8 fuentes × 2 proxies × 2 intentos): decenas de peticiones
   en segundos que no van a funcionar y gastan batería/datos. Política:
   como mucho UN intento por proxy y fuente (sin bucle de reintentos
   inmediatos) y, si la descarga completa falla, espera creciente
   antes del siguiente intento automático: 30 s, 2 min, 5 min, 15 min,
   30 min y 1 h como máximo. El fallo no se esconde: newsFailureMessage
   da el texto visible con la hora del próximo intento. El botón
   manual «Actualizar noticias» puede saltarse la espera (es una
   decisión de la persona), pero no el límite de intentos por fuente. */
var NEWS_RETRY_DELAYS_MS = [30000, 120000, 300000, 900000, 1800000, 3600000];
var MAX_NEWS_ATTEMPTS_PER_SOURCE = 2; /* uno por proxy, sin repetir */

function newsRetryDelayMs(consecutiveFailures){
  var n = Math.max(1, Math.trunc(Number(consecutiveFailures)) || 1);
  return NEWS_RETRY_DELAYS_MS[Math.min(n - 1, NEWS_RETRY_DELAYS_MS.length - 1)];
}
function nextNewsRetryAt(lastFailureAtMs, consecutiveFailures){
  var last = Number(lastFailureAtMs);
  if (!Number.isFinite(last) || last <= 0) return 0;
  return last + newsRetryDelayMs(consecutiveFailures);
}

/* Cortocircuito persistente (auditoría 4: 46+46 peticiones a proxies
   en 80 s sin red). El backoff de arriba vivía solo en variables de
   app.js: al reabrir la app o el módulo se olvidaba, y cada render
   de Inicio lanzaba un ciclo completo concurrente (robot + fuentes
   × proxies) porque nadie marcaba «ya hay un ciclo en marcha».
   Estado en este módulo, persistido en localStorage SOLO con
   contadores y marcas de tiempo (ningún dato personal, LOPD):
   - registerNewsFailure/Success: lo llaman las rutas de descarga
     (Deportes ya; Inicio vía newsFailureMessage, ver abajo, hasta
     que app.js lo llame directamente).
   - La puerta automática (newsAttemptAllowed/registerNewsAttempt)
     bloquea hasta que pasa el backoff aunque se reabra Inicio o
     Deportes, y concede una «reserva» de 60 s por ciclo: los
     renders concurrentes no lanzan ciclos duplicados.
   - El refresco MANUAL explícito no pasa por esta puerta (app.js
     usa force) o pasa con {manual:true}: nunca se bloquea. */
var NEWS_CIRCUIT_KEY = "mi-todo-news-circuit-v1";
var NEWS_CYCLE_LEASE_MS = 60000;
var newsCircuit = { failures: 0, lastFailureAt: 0, lastAttemptAt: 0, lastSuccessAt: 0 };
var newsCircuitLoaded = false;
var newsCircuitStorage = null; /* inyectable en pruebas */
function newsStorage(){
  if (newsCircuitStorage) return newsCircuitStorage;
  try {
    if (typeof localStorage !== "undefined" && localStorage) return localStorage;
  } catch (e) { /* modo privado sin acceso: queda el estado en memoria */ }
  return null;
}
function loadNewsCircuit(){
  if (newsCircuitLoaded) return newsCircuit;
  newsCircuitLoaded = true;
  try {
    var raw = newsStorage() && newsStorage().getItem(NEWS_CIRCUIT_KEY);
    var parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      ["failures", "lastFailureAt", "lastAttemptAt", "lastSuccessAt"].forEach(function(k){
        var v = Number(parsed[k]);
        if (Number.isFinite(v) && v > 0) newsCircuit[k] = v;
      });
    }
  } catch (e) { /* estado ilegible: se empieza de cero, sin romper nada */ }
  return newsCircuit;
}
function saveNewsCircuit(){
  try {
    var storage = newsStorage();
    if (storage) storage.setItem(NEWS_CIRCUIT_KEY, JSON.stringify(newsCircuit));
  } catch (e) { /* sin persistencia queda el estado en memoria de la sesión */ }
}
function newsNow(nowMs){
  return Number.isFinite(Number(nowMs)) && nowMs != null ? Number(nowMs) : Date.now();
}
function newsCircuitSnapshot(nowMs){
  var circuit = loadNewsCircuit();
  var now = newsNow(nowMs);
  /* Un fallo fechado muy en el futuro delata reloj movido: no debe
     bloquear los intentos hasta que el reloj «alcance» esa fecha. */
  var clockSuspect = circuit.lastFailureAt - now > CLOCK_SKEW_TOLERANCE_MS;
  var nextRetryAt = circuit.failures && !clockSuspect
    ? nextNewsRetryAt(circuit.lastFailureAt, circuit.failures) : 0;
  var leaseUntil = circuit.lastAttemptAt ? circuit.lastAttemptAt + NEWS_CYCLE_LEASE_MS : 0;
  return {
    failures: circuit.failures,
    lastFailureAt: circuit.lastFailureAt,
    lastAttemptAt: circuit.lastAttemptAt,
    lastSuccessAt: circuit.lastSuccessAt,
    nextRetryAt: nextRetryAt,
    blocked: Boolean((nextRetryAt && now < nextRetryAt) ||
      (leaseUntil && now >= circuit.lastAttemptAt && now < leaseUntil &&
       circuit.lastSuccessAt < circuit.lastAttemptAt &&
       circuit.lastFailureAt < circuit.lastAttemptAt))
  };
}
function registerNewsFailure(nowMs){
  var circuit = loadNewsCircuit();
  circuit.failures = Math.min(99, (circuit.failures || 0) + 1);
  circuit.lastFailureAt = newsNow(nowMs);
  saveNewsCircuit();
  return newsCircuitSnapshot(nowMs);
}
function registerNewsSuccess(nowMs){
  var circuit = loadNewsCircuit();
  circuit.failures = 0;
  circuit.lastFailureAt = 0;
  circuit.lastSuccessAt = newsNow(nowMs);
  saveNewsCircuit();
  return newsCircuitSnapshot(nowMs);
}
/* Puerta de un ciclo AUTOMÁTICO: si el cortocircuito está abierto
   (backoff sin cumplir o ciclo ya en marcha) devuelve allowed:false
   con el mensaje visible; si no, reserva el ciclo y permite. Con
   {manual:true} siempre permite (decisión explícita de la persona)
   y también reserva, para que un automático concurrente no duplique. */
function registerNewsAttempt(nowMs, opts){
  var now = newsNow(nowMs);
  var circuit = loadNewsCircuit();
  var manual = Boolean(opts && opts.manual);
  var snapshot = newsCircuitSnapshot(now);
  if (!manual && snapshot.blocked) {
    return { allowed: false, manual: false, nextRetryAt: snapshot.nextRetryAt,
      failures: snapshot.failures,
      message: newsFailureMessage(snapshot.failures, snapshot.lastFailureAt, now) };
  }
  circuit.lastAttemptAt = now;
  saveNewsCircuit();
  return { allowed: true, manual: manual, nextRetryAt: 0, failures: circuit.failures, message: "" };
}
/* ¿Puede lanzarse ahora un intento AUTOMÁTICO de noticias? Es la
   puerta que ya llama app.js antes del ciclo automático de Inicio:
   además de los contadores que le pasan, consulta el cortocircuito
   persistente y, si permite, reserva el ciclo (60 s) para que los
   renders concurrentes no lancen ciclos duplicados a los proxies. */
function newsAttemptAllowed(lastFailureAtMs, consecutiveFailures, nowMs){
  var now = newsNow(nowMs);
  if (consecutiveFailures && now < nextNewsRetryAt(lastFailureAtMs, consecutiveFailures)) {
    return false;
  }
  return registerNewsAttempt(now).allowed;
}
function newsFailureMessage(consecutiveFailures, lastFailureAtMs, nowMs){
  /* Puente con app.js: esta función se llama justo al declarar un
     fallo total de Inicio, así que registra el cortocircuito
     persistente (idempotente para el mismo fallo) hasta que app.js
     llame a registerNewsFailure directamente en su catch. */
  var failures = Math.trunc(Number(consecutiveFailures)) || 0;
  var lastFailure = Number(lastFailureAtMs) || 0;
  if (failures > 0 && lastFailure > 0) {
    var circuit = loadNewsCircuit();
    if (lastFailure > circuit.lastFailureAt || failures > circuit.failures) {
      circuit.failures = Math.max(circuit.failures, failures);
      circuit.lastFailureAt = Math.max(circuit.lastFailureAt, lastFailure);
      saveNewsCircuit();
    }
  }
  var next = nextNewsRetryAt(lastFailureAtMs, consecutiveFailures);
  var when = next ? formatSavedAt(next) : "";
  return "No se han podido actualizar las noticias (sin conexión o fuentes caídas). " +
    "Se conservan los titulares guardados con su fecha. " +
    (when ? "El próximo intento automático será el " + when +
      "; también puedes pulsar «Actualizar noticias» para intentarlo ahora." : "");
}

/* ---------- Texto para leer en voz alta ---------- */
/* headlinesToSpeechText(headlines, opts) convierte hasta 5 titulares
   [{ title, source }] en un texto corto para la voz: intro con la
   fecha real de descarga (opts.savedAt, o el savedAt que adjunta
   headlinesFromNewsCache), un titular por frase con su ordinal y su
   fuente si la hay, sin URLs ni etiquetas HTML. Devuelve "" si no hay
   ningún titular válido. No modifica los datos recibidos. */
function headlinesToSpeechText(headlines, opts){
  var list = Array.isArray(headlines) ? headlines : [];
  var items = [];
  for (var i = 0; i < list.length && items.length < MAX_HEADLINES; i++) {
    var raw = list[i];
    var title = typeof raw === "string" ? raw : (raw && raw.title);
    var source = raw && typeof raw === "object" ? raw.source : "";
    title = truncateTitle(cleanText(title));
    source = cleanText(source);
    if (!title) continue;
    items.push({ title: title, source: source });
  }
  if (!items.length) return "";
  var savedAt = opts && opts.savedAt != null ? opts.savedAt
    : (list && list.savedAt != null ? list.savedAt : null);
  var parts = [headlinesIntro(savedAt, opts && opts.now)];
  for (var j = 0; j < items.length; j++) {
    var sentence = ORDINALS[j] + ", " + items[j].title;
    if (items[j].source) sentence += ", de " + items[j].source;
    parts.push(endSentence(sentence));
  }
  return parts.join(" ");
}

/* ---------- Titulares desde la caché de noticias de la app ---------- */
/* headlinesFromNewsCache(cache) aplana data.settings.newsCache en
   orden (Málaga, Andalucía, España) y devuelve hasta 5 titulares
   [{ title, source }]. La fecha de descarga de la caché (savedAt) viaja
   adjunta a la lista como propiedad no enumerable, para que la voz
   declare la fecha real sin cambiar la forma de los titulares.
   Devuelve [] si no hay caché o no hay titulares. No modifica los
   datos recibidos. */
function headlinesFromNewsCache(cache){
  var sections = (cache && cache.sections) || [];
  var out = [];
  for (var s = 0; s < sections.length && out.length < MAX_HEADLINES; s++) {
    var items = (sections[s] && sections[s].items) || [];
    for (var i = 0; i < items.length && out.length < MAX_HEADLINES; i++) {
      var title = cleanText(items[i] && items[i].title);
      if (!title) continue;
      out.push({ title: title, source: cleanText(items[i].source) });
    }
  }
  if (cache && cache.savedAt != null) {
    try {
      Object.defineProperty(out, "savedAt", { value: cache.savedAt, enumerable: false });
    } catch (e) { /* sin fecha adjunta, la intro dirá que no consta */ }
  }
  return out;
}

/* ---------- Leer y parar ---------- */
/* speakHeadlines(headlines, deps) lee los titulares en voz alta con
   el patrón de advisorSpeak: cancela la lectura anterior, es-ES,
   velocidad deps.rate (0.8, 1 o 1.2; por defecto 1) y voz en español
   si el navegador ofrece una. deps.speech y deps.Utterance solo
   existen para las pruebas automatizadas; en la app se usan los del
   navegador. Devuelve { spoken: true } o { spoken: false, reason }:
   "no-headlines" si no hay titulares, "no-speech" si el navegador
   no puede leer, "error" si la lectura falla. En los tres casos de
   fallo muestra un toast visible. */
function speakHeadlines(headlines, deps){
  deps = deps || {};
  var text = headlinesToSpeechText(headlines, { savedAt: deps.savedAt, now: deps.now });
  if (!text) {
    toastMsg(deps, "No hay titulares para leer.");
    return { spoken: false, reason: "no-headlines" };
  }
  var speech = getSpeech(deps);
  if (!speech) {
    toastMsg(deps, "Este navegador no puede leer en voz alta.");
    return { spoken: false, reason: "no-speech" };
  }
  try {
    speech.cancel();
    var Utter = getUtteranceCtor(deps);
    var utter = Utter ? new Utter(text) : { text: text };
    utter.lang = "es-ES";
    utter.rate = validRate(deps.rate);
    var voices = typeof speech.getVoices === "function" ? (speech.getVoices() || []) : [];
    for (var i = 0; i < voices.length; i++) {
      if (/^es([-_]|$)/i.test(voices[i].lang || "")) { utter.voice = voices[i]; break; }
    }
    speech.speak(utter);
    var knownSavedAt = deps.savedAt != null ? deps.savedAt
      : (headlines && headlines.savedAt != null ? headlines.savedAt : null);
    var intro = headlinesIntro(knownSavedAt, deps.now);
    /* Con fecha conocida y no de hoy, el aviso visible también lo dice;
       sin fecha, la propia voz ya declara que no consta. */
    toastMsg(deps, knownSavedAt != null && !/^Estos son los titulares de hoy/.test(intro)
      ? "Leyendo los titulares guardados. " + intro
      : "Leyendo los titulares…");
    return { spoken: true };
  } catch (err) {
    toastMsg(deps, "No se ha podido leer los titulares: " + ((err && err.message) || "error desconocido"));
    return { spoken: false, reason: "error" };
  }
}

/* stopHeadlines(deps) detiene la lectura en curso (mismo patrón que
   advisorStopSpeech). Devuelve true si había algo que detener. */
function stopHeadlines(deps){
  deps = deps || {};
  var speech = getSpeech(deps);
  if (!speech || typeof speech.cancel !== "function") {
    toastMsg(deps, "Este navegador no puede leer en voz alta.");
    return false;
  }
  try {
    speech.cancel();
    toastMsg(deps, "Lectura detenida.");
    return true;
  } catch (err) {
    toastMsg(deps, "No se ha podido detener la lectura: " + ((err && err.message) || "error desconocido"));
    return false;
  }
}

function isSpeaking(deps){
  var speech = getSpeech(deps || {});
  return !!(speech && speech.speaking);
}

/* ---------- Botones para el widget de noticias de Inicio ---------- */
/* listenButtonsHtml() devuelve los dos botones que el coordinador
   inserta en la barra de herramientas del widget de noticias
   (renderNews, app.js): escuchar y detener. Siempre visibles, como
   el botón "Detener voz" del Asesor: no hace falta re-renderizar
   mientras suena. */
function listenButtonsHtml(){
  return '<button class="btn secondary" data-action="news-listen">🔊 Escuchar titulares</button>' +
    '<button class="btn secondary" data-action="news-stop-speech">■ Detener lectura</button>';
}

window.MiDiaNews96 = Object.freeze({
  VERSION: VERSION,
  MAX_HEADLINES: MAX_HEADLINES,
  headlinesToSpeechText: headlinesToSpeechText,
  headlinesIntro: headlinesIntro,
  headlinesFromNewsCache: headlinesFromNewsCache,
  robotNewsStatus: robotNewsStatus,
  newsCacheStatus: newsCacheStatus,
  newsRetryDelayMs: newsRetryDelayMs,
  nextNewsRetryAt: nextNewsRetryAt,
  newsAttemptAllowed: newsAttemptAllowed,
  newsFailureMessage: newsFailureMessage,
  registerNewsAttempt: registerNewsAttempt,
  registerNewsFailure: registerNewsFailure,
  registerNewsSuccess: registerNewsSuccess,
  newsCircuitSnapshot: newsCircuitSnapshot,
  NEWS_CYCLE_LEASE_MS: NEWS_CYCLE_LEASE_MS,
  MAX_NEWS_ATTEMPTS_PER_SOURCE: MAX_NEWS_ATTEMPTS_PER_SOURCE,
  /* Solo para pruebas: estado limpio y almacenamiento doble. */
  _test: {
    resetNewsCircuit: function(storage){
      newsCircuit = { failures: 0, lastFailureAt: 0, lastAttemptAt: 0, lastSuccessAt: 0 };
      newsCircuitLoaded = false;
      newsCircuitStorage = storage || null;
    }
  },
  speakHeadlines: speakHeadlines,
  stopHeadlines: stopHeadlines,
  isSpeaking: isSpeaking,
  listenButtonsHtml: listenButtonsHtml
});

})();
