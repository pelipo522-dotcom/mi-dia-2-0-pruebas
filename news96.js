/* Mi Día 2.0 — Escuchar las noticias (test.96, item 10).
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

/* ---------- Texto para leer en voz alta ---------- */
/* headlinesToSpeechText(headlines) convierte hasta 5 titulares
   [{ title, source }] en un texto corto para la voz: intro, un
   titular por frase con su ordinal y su fuente si la hay, sin URLs
   ni etiquetas HTML. Devuelve "" si no hay ningún titular válido.
   No modifica los datos recibidos. */
function headlinesToSpeechText(headlines){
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
  var parts = ["Estos son los titulares de hoy."];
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
   [{ title, source }]. Devuelve [] si no hay caché o no hay
   titulares. No modifica los datos recibidos. */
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
  var text = headlinesToSpeechText(headlines);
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
    toastMsg(deps, "Leyendo los titulares…");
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
  headlinesFromNewsCache: headlinesFromNewsCache,
  speakHeadlines: speakHeadlines,
  stopHeadlines: stopHeadlines,
  isSpeaking: isSpeaking,
  listenButtonsHtml: listenButtonsHtml
});

})();
