/* Tanda de voz para estudiar oposiciones (test.142), aprobada
   por Josemi el 2026-12-24: 1 examen oral, 2 dictado corregido
   al momento y 8 repaso en el coche. Solo datos ficticios; la
   voz y el reconocimiento se simulan, nunca se usa un micrófono
   real en las pruebas. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../quiz.js");
const Quiz = globalThis.window.MiDiaQuiz;
const quizSrc = readFileSync(new URL("../quiz.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const release = readFileSync(
  new URL("../preview-release.txt", import.meta.url), "utf8");

function fakeStorage(seed) {
  const data = { ...(seed || {}) };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}
const fakeSecurity = {
  encryptLocalJson: async (value, purpose, key) => ({
    fake: true, purpose, key,
    body: Buffer.from(JSON.stringify(value), "utf8").toString("base64")
  }),
  decryptLocalJson: async (envelope, purpose, key) => {
    assert.equal(envelope.purpose, purpose);
    assert.equal(envelope.key, key);
    return JSON.parse(Buffer.from(envelope.body, "base64").toString("utf8"));
  }
};
function fakeRoot() {
  const handlers = {};
  return {
    innerHTML: "",
    classList: { add() {} },
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector() { return null; },
    _handlers: handlers,
    click(attrs) {
      const el = { getAttribute: (k) => (k in attrs ? attrs[k] : null) };
      handlers.click({ target: { closest: () => el } });
    },
    change(id, value, checked) {
      handlers.change({ target: { id, value, checked: !!checked } });
    },
    input(id, value) { handlers.input({ target: { id, value } }); }
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const COMPLETOS = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19,
  20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53,
  54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72];

/* Voz simulada: registra lo leído y termina cada fragmento. */
const spoken = [];
class FakeUtterance {
  constructor(text) { this.text = text; }
}
function installFakeVoice() {
  spoken.length = 0;
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
  globalThis.window.speechSynthesis = {
    getVoices: () => [{ name: "Mónica", lang: "es-ES",
      voiceURI: "monica-ficticia" }],
    speak(utter) {
      spoken.push(utter.text);
      if (utter.onend) utter.onend();
    },
    cancel() {}, pause() {}, resume() {},
    addEventListener() {}
  };
}
function uninstallFakeVoice() {
  delete globalThis.window.speechSynthesis;
  delete globalThis.window.SpeechRecognition;
  delete globalThis.window.webkitSpeechRecognition;
  delete globalThis.SpeechSynthesisUtterance;
}

test("examen oral: pregunta de desarrollo de temas completos", () => {
  const pick = Quiz.pickOral(0, () => 0);
  assert.equal(pick.tema, 1);
  assert.equal(pick.index, 0);
  assert.ok(pick.pregunta.q.length > 10);
  assert.ok(pick.pregunta.points.length >= 3);
  const delTema = Quiz.pickOral(63, () => 0.99);
  assert.equal(delTema.tema, 63);
  assert.ok(delTema.index >= 0 && delTema.index < 20);
  assert.equal(Quiz.pickOral(3, () => 0), null,
    "tema no recibido: sin pregunta inventada");
});

test("dictado: frases de resúmenes y palabras con explicación", () => {
  const frases = Quiz.dictadoPool("frases", 0);
  assert.ok(frases.length >= 300, "banco amplio de frases: " +
    frases.length);
  for (const item of frases) {
    assert.ok(COMPLETOS.includes(item.tema));
    assert.ok(!/\d/.test(item.texto), "sin cifras ambiguas");
    assert.ok(item.texto.length >= 45 && item.texto.length <= 150);
    assert.match(item.explicacion, /tal como consta en tu resumen/);
    assert.match(item.id, /^dic-f-\d+-\d+$/);
  }
  const soloTema1 = Quiz.dictadoPool("frases", 1);
  assert.ok(soloTema1.length > 0);
  assert.ok(soloTema1.every((i) => i.tema === 1));
  assert.equal(Quiz.dictadoPool("frases", 3).length, 0);
  const palabras = Quiz.dictadoPool("palabras", 0);
  assert.ok(palabras.length >= 40);
  for (const item of palabras) {
    assert.match(item.texto, /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}$/);
    assert.ok(item.explicacion.length > 10);
  }
  const item = Quiz.pickDictado("palabras", 0, () => 0, null);
  const otro = Quiz.pickDictado("palabras", 0, () => 0, item.id);
  assert.notEqual(otro.id, item.id, "no repite el dictado anterior");
});

test("dictado: corrección al momento con tipo de diferencia", () => {
  assert.equal(Quiz.corregirDictado("El médico llegó ayer.",
    "el médico llegó ayer").correcto, true,
    "mayúscula inicial y punto final no penalizan");
  const tildes = Quiz.corregirDictado("El médico llegó ayer.",
    "El medico llego ayer.");
  assert.equal(tildes.correcto, false);
  assert.deepEqual(tildes.diferencias.map((d) => d.tipo),
    ["tilde", "tilde"]);
  assert.equal(tildes.diferencias[0].esperada, "médico");
  const falta = Quiz.corregirDictado("Una frase de prueba más.",
    "Una frase de prueba.");
  assert.equal(falta.diferencias.at(-1).tipo, "falta");
  const sobra = Quiz.corregirDictado("Una frase.",
    "Una frase larga.");
  assert.equal(sobra.diferencias.at(-1).tipo, "sobra");
  const puntuacion = Quiz.corregirDictado("Vino, vio y venció.",
    "Vino vio y venció.");
  assert.equal(puntuacion.diferencias[0].tipo, "puntuacion");
  assert.equal(Quiz.corregirDictado("Algo.", "").correcto, false);
});

test("coche: solo test de temas completos y comandos de voz", () => {
  const items = Quiz.cocheItems(0, 10, () => 0.5);
  assert.equal(items.length, 10);
  for (const q of items) {
    assert.ok(COMPLETOS.includes(q.topic));
    assert.ok(q.id.startsWith("op" + q.topic + "p-"));
    assert.equal(q.options.length, 4);
  }
  assert.equal(Quiz.cocheItems(1, 20).length, 20);
  assert.ok(Quiz.cocheItems(1, 20).every((q) => q.topic === 1));
  assert.deepEqual(Quiz.cocheItems(3, 10), []);
  assert.equal(Quiz.comandoVoz("Siguiente, por favor"), "siguiente");
  assert.equal(Quiz.comandoVoz("dime la respuesta"), "respuesta");
  assert.equal(Quiz.comandoVoz("repite"), "repite");
  assert.equal(Quiz.comandoVoz("para"), "para");
  assert.equal(Quiz.comandoVoz("el tema es precioso"), "");
  assert.equal(Quiz.reconocimientoCtor({}), null);
  assert.equal(typeof Quiz.reconocimientoCtor(
    { webkitSpeechRecognition: function () {} }), "function");
});

test("actualización desde test.140: datos intactos, voz opcional",
  async () => {
    const guardado140 = {
      v: 2,
      temas: { 1: { seen: 12, correct: 9, seconds: 600,
        last: "2026-12-23T10:00:00.000Z" } },
      simulacros: [{ date: "2026-12-23T10:00:00.000Z",
        kind: "simulacro", label: "Ficticio", correct: 40, total: 50,
        temas: [1, 2], minutes: 60, auto: false }],
      glosarioSabidas: ["gl1d-0"],
      ortografia: { vistas: 20, aciertos: 15, falladas: ["orto-3"] },
      comentario: { "manrique-copla-iii": { 0: "bien" } },
      diario: { "2026-12-23": { preguntas: 12, aciertos: 9,
        segundos: 600, actividad: 2, temas: [1] } },
      objetivo: { preguntas: 10, minutos: 15 },
      ahorcado: { partidas: 3, ganadas: 2, perdidas: 1 },
      desarrollo: { "1-0": { puntos: [0, 2], total: 4, nota: 5,
        date: "2026-12-23T10:00:00.000Z", segundos: 300 } }
    };
    const normalizado = Quiz.normalizeStudyData(guardado140);
    assert.ok(!("voz" in normalizado),
      "sin actividad de voz no se añade el campo nuevo");
    assert.deepEqual(normalizado.temas, guardado140.temas);
    assert.deepEqual(normalizado.desarrollo["1-0"].puntos, [0, 2]);
    assert.deepEqual(normalizado.ortografia, guardado140.ortografia);
    assert.deepEqual(normalizado.diario, guardado140.diario);

    let data = Quiz.recordVozOral(guardado140, 1, 0, [0, 1, 3],
      "2026-12-24T12:00:00.000Z");
    data = Quiz.recordDictado(data, "dic-f-1-1", false,
      "2026-12-24T12:01:00.000Z");
    data = Quiz.recordDictado(data, "dic-f-1-1", true,
      "2026-12-24T12:02:00.000Z");
    data = Quiz.recordCoche(data, 10, "2026-12-24T12:03:00.000Z");
    assert.deepEqual(data.voz.oral["1-0"].puntos, [0, 1, 3]);
    assert.equal(data.voz.oral["1-0"].nota, 7.5);
    assert.deepEqual(data.voz.dictado,
      { vistas: 2, aciertos: 1, falladas: [] });
    assert.deepEqual(data.voz.coche, { sesiones: 1, preguntas: 10 });
    assert.deepEqual(data.temas, guardado140.temas,
      "lo anterior sigue intacto tras registrar voz");
    assert.deepEqual(data.desarrollo["1-0"].puntos, [0, 2],
      "la autoevaluación oral no pisa la de desarrollo escrito");
    assert.ok(!JSON.stringify(data.voz).includes("transcripcion"),
      "nunca se guarda transcripción");

    const sucio = Quiz.normalizeStudyData({ v: 2, temas: {}, voz: {
      oral: { "3-0": { puntos: [0] }, "1-99": { puntos: [0] },
        "1-0": { puntos: [0, 99, 0], date: "2026-12-24" } },
      dictado: { vistas: 2, aciertos: 9,
        falladas: ["dic-f-1-1", "basura", "dic-f-1-1"] },
      coche: { sesiones: 1, preguntas: 10 } } });
    assert.deepEqual(Object.keys(sucio.voz.oral), ["1-0"]);
    assert.deepEqual(sucio.voz.oral["1-0"].puntos, [0]);
    assert.equal(sucio.voz.dictado.aciertos, 2);
    assert.deepEqual(sucio.voz.dictado.falladas, ["dic-f-1-1"]);

    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity),
      true);
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.deepEqual(leido.data.voz, data.voz);
    assert.deepEqual(leido.data.temas, guardado140.temas);
  });

test("interfaz: oral sin reconocimiento, declarado y autoevaluado",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      for (const titulo of ["🎙️ Examen oral",
          "✍️ Dictado corregido al momento", "🚗 Repaso en el coche"]) {
        assert.ok(root.innerHTML.includes(titulo), titulo);
      }
      assert.ok(root.innerHTML.includes(
        "si bloqueas la pantalla o cambias de app, iOS puede pausar la voz"));
      assert.ok(root.innerHTML.includes(
        "Este navegador no ofrece reconocimiento de voz"),
        "sin reconocimiento se declara, no falla en silencio");
      root.click({ "data-quiz-action": "oral-start" });
      assert.ok(spoken.join(" ").includes("Examen oral. Tema"),
        "la pregunta se lee en voz alta");
      assert.ok(root.innerHTML.includes("Tu turno: responde en voz alta"));
      assert.ok(root.innerHTML.includes(
        "Responder sin transcripción"));
      root.click({ "data-quiz-action": "oral-sin-transcripcion" });
      root.click({ "data-quiz-action": "oral-terminar" });
      assert.ok(root.innerHTML.includes("Respuesta modelo"));
      assert.ok(root.innerHTML.includes(
        "Marca los puntos clave que hayas dicho"));
      root.change("quizOralPunto0", "", true);
      root.click({ "data-quiz-action": "oral-escuchar-puntos" });
      assert.ok(spoken.join(" ").includes("Puntos clave"));
      root.click({ "data-quiz-action": "oral-guardar" });
      assert.ok(root.innerHTML.includes(
        "Autoevaluación oral guardada cifrada"));
      assert.ok(root.innerHTML.includes(
        "La transcripción no se ha guardado"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("interfaz: oral con reconocimiento simulado y borrado",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    class FakeRecognition {
      start() {
        const result = [{ transcript:
          "Respuesta ficticia de prueba" }];
        result.isFinal = true;
        this.onresult({ resultIndex: 0, results: [result] });
      }
      abort() {}
    }
    globalThis.window.webkitSpeechRecognition = FakeRecognition;
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      assert.ok(root.innerHTML.includes(
        "podría procesar el audio fuera de la app"),
        "se declara antes de usar el reconocimiento del sistema");
      root.click({ "data-quiz-action": "oral-start" });
      root.click({ "data-quiz-action": "oral-reconocer" });
      assert.ok(root.innerHTML.includes(
        "Respuesta ficticia de prueba"));
      assert.ok(root.innerHTML.includes(
        "solo en esta pantalla"));
      root.click({ "data-quiz-action": "oral-borrar-transcripcion" });
      assert.ok(!root.innerHTML.includes(
        "Respuesta ficticia de prueba"));
      assert.ok(root.innerHTML.includes("Transcripción borrada"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("interfaz: dictado dictado, escrito y corregido al momento",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      root.change("quizDictadoTipo", "palabras");
      root.click({ "data-quiz-action": "dictado-start" });
      const dictado = spoken.join(" ");
      const m = dictado.match(/Escribe la palabra\. (\S+)\. Repito\./);
      assert.ok(m, "la palabra se dicta en voz alta: " + dictado);
      const palabra = m[1];
      assert.ok(!root.innerHTML.includes("«" + palabra + "»"),
        "el texto no se muestra antes de corregir");
      root.click({ "data-quiz-action": "dictado-corregir" });
      assert.ok(root.innerHTML.includes("Escribe primero el dictado"),
        "sin texto se avisa y no se registra fallo");
      const sinTilde = palabra.normalize("NFD")
        .replace(/[̀-ͯ]/g, "");
      root.input("quizDictadoEscrito", sinTilde);
      root.click({ "data-quiz-action": "dictado-corregir" });
      assert.ok(root.innerHTML.includes("Texto dictado:"));
      assert.ok(root.innerHTML.includes("«" + palabra + "»"));
      assert.ok(root.innerHTML.includes("Corregido"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("interfaz: coche pregunta, pausa, respuesta y avance solo",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      assert.ok(root.innerHTML.includes(
        "no hay comandos hablados"),
        "sin reconocimiento se declara y avanza solo");
      root.click({ "data-quiz-action": "coche-start" });
      assert.ok(spoken.join(" ").includes("Repaso en el coche"));
      assert.ok(spoken.join(" ").includes("Pregunta 1 de 10"));
      assert.ok(spoken.join(" ").includes("Opción a."));
      assert.ok(root.innerHTML.includes(
        "Piensa tu respuesta"));
      root.click({ "data-quiz-action": "coche-pausa" });
      assert.ok(root.innerHTML.includes("Pausa: te quedan"));
      root.click({ "data-quiz-action": "coche-pausa" });
      for (let i = 0; i < 10; i++) {
        root.click({ "data-quiz-action": "coche-siguiente" });
      }
      assert.ok(spoken.join(" ").includes(
        "La respuesta correcta es la opción"));
      assert.ok(spoken.join(" ").includes("Justificación."));
      assert.ok(root.innerHTML.includes(
        "Repaso en el coche terminado"));
      assert.ok(root.innerHTML.includes(
        "Preguntas completadas: 10 de 10"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("privacidad y límites declarados en el código", () => {
  assert.ok(!quizSrc.includes("getUserMedia"));
  assert.ok(!quizSrc.includes("MediaRecorder"));
  assert.ok(quizSrc.includes("podría procesar el audio fuera de la app"));
  assert.ok(quizSrc.includes("Responder sin transcripción"));
  assert.ok(quizSrc.includes("no toques la pantalla conduciendo"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.149, SW v219 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.149"'));
  assert.ok(app.includes("Examen oral"));
  assert.ok(app.includes("Dictado corregido al momento"));
  assert.ok(app.includes("Repaso en el coche"));
  assert.match(sw, /mi-dia-2-0-v219/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=175"));
  assert.ok(index.includes("styles.css?v=69"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=175"'));
  assert.ok(sw.includes('"./styles.css?v=69"'));
  assert.ok(release.includes("Build: 2.0.0-test.149"));
  assert.ok(release.includes("Examen oral"));
  assert.ok(release.includes("Dictado corregido al momento"));
  assert.ok(release.includes("Repaso en el coche"));
  assert.ok(release.includes("Service Worker actualizado a v219"));
  assert.ok(release.includes("actualización desde test.140"));
});
