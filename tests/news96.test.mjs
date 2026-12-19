import test from "node:test";
import assert from "node:assert/strict";

// news96.js es un script clásico (IIFE) que expone window.MiDiaNews96.
globalThis.window = globalThis.window || {};
await import("../news96.js");
const { MiDiaNews96 } = globalThis.window;

// Titulares totalmente ficticios, solo para probar las funciones puras.
const HEADLINES = [
  { title: "El Málaga gana en casa por dos goles a cero", source: "Diario SUR" },
  { title: "La Junta anuncia nuevas ayudas para el campo andaluz", source: "Europa Press" },
  { title: "El tiempo mejora el fin de semana en toda España", source: "El País" },
  { title: "Abre una nueva biblioteca en el centro de la ciudad", source: "Málaga Hoy" },
  { title: "El turismo bate récords en la Costa del Sol", source: "Google Noticias" },
  { title: "Este sexto titular no debe leerse nunca", source: "elDiario.es" },
];

const CACHE = {
  sections: [
    { key: "malaga", title: "Málaga y provincia", items: [
      { title: "El Málaga gana en casa por dos goles a cero", source: "Diario SUR" },
      { title: "Abre una nueva biblioteca en el centro", source: "Málaga Hoy" },
    ]},
    { key: "andalucia", title: "Andalucía", items: [
      { title: "La Junta anuncia nuevas ayudas para el campo", source: "Europa Press" },
    ]},
    { key: "espana", title: "España", items: [
      { title: "", source: "El País" },
      { title: "El tiempo mejora el fin de semana", source: "El País" },
    ]},
  ],
};

// Síntesis de voz falsa para probar speakHeadlines sin navegador.
class FakeUtterance {
  constructor(text) { this.text = text; }
}
function fakeSpeech() {
  return {
    cancelled: 0,
    spoken: [],
    speaking: false,
    voices: [{ lang: "en-US", name: "English" }, { lang: "es-ES", name: "Español" }],
    cancel() { this.cancelled++; this.speaking = false; },
    speak(u) { this.spoken.push(u); this.speaking = true; },
    getVoices() { return this.voices; },
  };
}

test("expone VERSION, funciones y límite de 5 titulares, y está congelado", () => {
  assert.equal(MiDiaNews96.VERSION, 1);
  assert.equal(MiDiaNews96.MAX_HEADLINES, 5);
  assert.equal(typeof MiDiaNews96.headlinesToSpeechText, "function");
  assert.equal(typeof MiDiaNews96.headlinesFromNewsCache, "function");
  assert.equal(typeof MiDiaNews96.speakHeadlines, "function");
  assert.equal(typeof MiDiaNews96.stopHeadlines, "function");
  assert.equal(typeof MiDiaNews96.listenButtonsHtml, "function");
  assert.ok(Object.isFrozen(MiDiaNews96));
});

test("sin titulares devuelve texto vacío", () => {
  assert.equal(MiDiaNews96.headlinesToSpeechText([]), "");
  assert.equal(MiDiaNews96.headlinesToSpeechText(null), "");
  assert.equal(MiDiaNews96.headlinesToSpeechText([{ title: "   ", source: "Diario SUR" }]), "");
});

test("un titular se convierte en una frase corta con su fuente", () => {
  const text = MiDiaNews96.headlinesToSpeechText([HEADLINES[0]]);
  assert.equal(text, "Estos son los titulares guardados. No consta cuándo se descargaron, así que pueden no ser de hoy. Primero, El Málaga gana en casa por dos goles a cero, de Diario SUR.");
});

test("lee como mucho 5 titulares, en orden y con ordinales", () => {
  const text = MiDiaNews96.headlinesToSpeechText(HEADLINES);
  assert.match(text, /Primero, El Málaga gana/);
  assert.match(text, /Segundo, La Junta anuncia/);
  assert.match(text, /Tercero, El tiempo mejora/);
  assert.match(text, /Cuarto, Abre una nueva biblioteca/);
  assert.match(text, /Quinto, El turismo bate récords/);
  assert.doesNotMatch(text, /sexto titular/);
  assert.doesNotMatch(text, /Sexto/);
});

test("sin fuente no añade «de», y quita URLs y etiquetas HTML", () => {
  const text = MiDiaNews96.headlinesToSpeechText([
    { title: "Titular sin fuente" },
    { title: "Mira esto https://ejemplo.test/noticia y <b>negrita</b> al final", source: "Diario SUR" },
  ]);
  assert.equal(text, "Estos son los titulares guardados. No consta cuándo se descargaron, así que pueden no ser de hoy. Primero, Titular sin fuente. Segundo, Mira esto y negrita al final, de Diario SUR.");
});

test("recorta los titulares muy largos y no modifica los datos", () => {
  const long = { title: "Palabra ".repeat(40), source: "Diario SUR" };
  const before = JSON.stringify([long]);
  const text = MiDiaNews96.headlinesToSpeechText([long]);
  assert.match(text, /…/);
  assert.ok(text.length < long.title.length);
  assert.equal(JSON.stringify([long]), before);
});

test("headlinesFromNewsCache aplana las secciones en orden, hasta 5, y salta los vacíos", () => {
  const out = MiDiaNews96.headlinesFromNewsCache(CACHE);
  assert.deepEqual(out, [
    { title: "El Málaga gana en casa por dos goles a cero", source: "Diario SUR" },
    { title: "Abre una nueva biblioteca en el centro", source: "Málaga Hoy" },
    { title: "La Junta anuncia nuevas ayudas para el campo", source: "Europa Press" },
    { title: "El tiempo mejora el fin de semana", source: "El País" },
  ]);
  assert.deepEqual(MiDiaNews96.headlinesFromNewsCache(null), []);
  assert.deepEqual(MiDiaNews96.headlinesFromNewsCache({}), []);
});

test("speakHeadlines lee en español, cancela lo anterior y elige voz es-ES", () => {
  const speech = fakeSpeech();
  const toasts = [];
  const res = MiDiaNews96.speakHeadlines(HEADLINES.slice(0, 2), {
    speech, Utterance: FakeUtterance, rate: 1.2, toast: (m) => toasts.push(m),
  });
  assert.deepEqual(res, { spoken: true });
  assert.equal(speech.cancelled, 1);
  assert.equal(speech.spoken.length, 1);
  const utter = speech.spoken[0];
  assert.equal(utter.lang, "es-ES");
  assert.equal(utter.rate, 1.2);
  assert.equal(utter.voice.lang, "es-ES");
  assert.match(utter.text, /Primero, El Málaga gana/);
  assert.deepEqual(toasts, ["Leyendo los titulares…"]);
});

test("speakHeadlines usa velocidad 1 por defecto y rechaza velocidades no válidas", () => {
  const speech = fakeSpeech();
  MiDiaNews96.speakHeadlines(HEADLINES.slice(0, 1), { speech, Utterance: FakeUtterance, rate: 2.5 });
  assert.equal(speech.spoken[0].rate, 1);
});

test("speakHeadlines avisa con toast si no hay titulares o el navegador no puede leer", () => {
  const toasts = [];
  const noHeadlines = MiDiaNews96.speakHeadlines([], { speech: fakeSpeech(), Utterance: FakeUtterance, toast: (m) => toasts.push(m) });
  assert.deepEqual(noHeadlines, { spoken: false, reason: "no-headlines" });
  // En Node no hay window.speechSynthesis: sin speech inyectado no se puede leer.
  const noSpeech = MiDiaNews96.speakHeadlines(HEADLINES.slice(0, 1), { toast: (m) => toasts.push(m) });
  assert.deepEqual(noSpeech, { spoken: false, reason: "no-speech" });
  assert.deepEqual(toasts, ["No hay titulares para leer.", "Este navegador no puede leer en voz alta."]);
});

test("stopHeadlines cancela la lectura y avisa; sin voz devuelve false", () => {
  const speech = fakeSpeech();
  const toasts = [];
  speech.speaking = true;
  assert.equal(MiDiaNews96.stopHeadlines({ speech, toast: (m) => toasts.push(m) }), true);
  assert.equal(speech.cancelled, 1);
  assert.deepEqual(toasts, ["Lectura detenida."]);
  assert.equal(MiDiaNews96.stopHeadlines({ toast: (m) => toasts.push(m) }), false);
  assert.equal(toasts[1], "Este navegador no puede leer en voz alta.");
});

test("listenButtonsHtml devuelve el botón de escuchar y el de parada", () => {
  const html = MiDiaNews96.listenButtonsHtml();
  assert.match(html, /data-action="news-listen"/);
  assert.match(html, /Escuchar titulares/);
  assert.match(html, /data-action="news-stop-speech"/);
  assert.match(html, /Detener lectura/);
});
