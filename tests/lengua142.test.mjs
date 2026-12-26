/* Tanda de lengua para oposiciones (test.142), aprobada por Josemi
   el 2026-12-24: 3 análisis sintáctico guiado paso a paso y
   4 morfología y conjugaciones con ejercicios. Oraciones y
   ejercicios generados de práctica, declarados como tales; solo
   datos ficticios y voz simulada en las pruebas. */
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
  delete globalThis.SpeechSynthesisUtterance;
}

test("sintaxis: 18 oraciones graduadas, 84 pasos guiados", () => {
  const S = Quiz._test.SINTAXIS;
  assert.equal(S.length, 18);
  assert.equal(S.reduce((n, i) => n + i.pasos.length, 0), 84);
  for (const nivel of [1, 2, 3]) {
    assert.equal(Quiz.sintaxisPool(nivel).length, 6, "nivel " + nivel);
  }
  assert.equal(Quiz.sintaxisPool("todos").length, 18);
  const ids = new Set();
  for (const item of S) {
    assert.match(item.id, /^sin-\d{2}$/);
    assert.ok(!ids.has(item.id), "id repetido " + item.id);
    ids.add(item.id);
    assert.ok(item.oracion.length > 10);
    assert.ok(item.pasos.length >= 4 && item.pasos.length <= 5);
    for (const paso of item.pasos) {
      assert.ok(paso.pregunta.length > 10);
      assert.ok(paso.pista.length > 10, "cada paso ofrece pista");
      assert.equal(paso.opciones.length, 4);
      assert.equal(new Set(paso.opciones).size, 4,
        "opciones distintas en " + item.id);
      assert.ok(Number.isInteger(paso.answer) &&
        paso.answer >= 0 && paso.answer < 4);
      assert.ok(paso.explicacion.length > 30,
        "cada paso explica la norma");
      assert.ok(!paso.pista.includes(paso.opciones[paso.answer]) ||
        paso.pista.length > paso.opciones[paso.answer].length + 20,
        "la pista guía sin limitarse a dar la solución");
    }
  }
  const primera = Quiz.pickSintaxis(1, () => 0);
  assert.equal(primera.id, "sin-01");
  const otra = Quiz.pickSintaxis(1, () => 0, "sin-01");
  assert.notEqual(otra.id, "sin-01", "otra oración no repite la anterior");
  assert.equal(Quiz.pickSintaxis(3, () => 0).nivel, 3);
  const texto = S.map((i) => i.oracion + " " +
    i.pasos.map((p) => p.explicacion).join(" ")).join(" ");
  for (const concepto of ["complemento directo", "complemento indirecto",
      "atributo", "complemento agente", "pasiva refleja", "impersonal",
      "complemento de régimen verbal", "complemento predicativo",
      "subordinada adverbial", "subordinada sustantiva",
      "subordinada adjetiva", "coordinación copulativa"]) {
    assert.ok(texto.includes(concepto), "cubre " + concepto);
  }
});

test("morfología: 36 ejercicios en 3 categorías con explicación", () => {
  const M = Quiz._test.MORFOLOGIA;
  assert.equal(M.length, 36);
  for (const cat of ["analisis", "conjugacion", "irregulares"]) {
    assert.equal(Quiz.morfologiaPool(cat).length, 12, cat);
    assert.ok(Quiz.morfologiaCatLabel(cat).length > 5);
  }
  const ids = new Set();
  for (const item of M) {
    assert.match(item.id, /^mor-[aci]\d{2}$/);
    assert.ok(!ids.has(item.id));
    ids.add(item.id);
    assert.ok(item.q.length > 10);
    assert.equal(item.options.length, 4);
    assert.equal(new Set(item.options).size, 4,
      "opciones distintas en " + item.id);
    assert.ok(item.answer >= 0 && item.answer < 4);
    assert.ok(item.explicacion.length > 30);
  }
  const tanda = Quiz.pickMorfologia(10, "irregulares", () => 0.5);
  assert.equal(tanda.length, 10);
  assert.ok(tanda.every((i) => i.cat === "irregulares"));
  assert.equal(new Set(tanda.map((i) => i.id)).size, 10, "sin repetir");
  const porId = Object.fromEntries(M.map((i) => [i.id, i]));
  assert.equal(porId["mor-i01"].options[porId["mor-i01"].answer], "tengo");
  assert.equal(porId["mor-i03"].options[porId["mor-i03"].answer], "hizo");
  assert.equal(porId["mor-i06"].options[porId["mor-i06"].answer], "quepo");
  assert.equal(porId["mor-i09"].options[porId["mor-i09"].answer],
    "durmiendo");
  assert.equal(porId["mor-i12"].options[porId["mor-i12"].answer], "hemos");
});

test("actualización desde test.141: datos intactos, lengua opcional",
  async () => {
    const guardado141 = {
      v: 2,
      temas: { "1": { seen: 10, correct: 7, seconds: 300,
        last: "2026-12-24" } },
      simulacros: [],
      glosarioSabidas: ["gl1d-0"],
      ortografia: { vistas: 5, aciertos: 4, falladas: ["orto-1"] },
      comentario: {},
      desarrollo: { "1-0": { puntos: [0, 2], total: 4, nota: 5,
        date: "2026-12-24", segundos: 120 } },
      voz: { oral: { "1-0": { puntos: [0, 1], total: 4, nota: 5,
              date: "2026-12-24" } },
        dictado: { vistas: 3, aciertos: 2, falladas: ["dic-p-orto-1"] },
        coche: { sesiones: 1, preguntas: 10 } },
      diario: { "2026-12-24": { preguntas: 10, aciertos: 7,
        segundos: 300, actividad: 3, temas: [1] } }
    };
    const normalizado = Quiz.normalizeStudyData(guardado141);
    assert.ok(!("lengua" in normalizado),
      "sin actividad de lengua no se añade el campo");
    assert.deepEqual(normalizado.temas, guardado141.temas);
    assert.deepEqual(normalizado.voz.dictado, guardado141.voz.dictado);
    assert.deepEqual(normalizado.voz.coche, guardado141.voz.coche);
    assert.deepEqual(normalizado.desarrollo["1-0"].puntos, [0, 2]);

    let data = Quiz.recordSintaxis(guardado141, "sin-08", 4, 5,
      "2026-12-24T15:00:00.000Z");
    assert.deepEqual(data.lengua.sintaxis,
      { completadas: 1, pasos: 5, aciertos: 4, falladas: ["sin-08"] });
    data = Quiz.recordSintaxis(data, "sin-08", 5, 5,
      "2026-12-24T15:05:00.000Z");
    assert.deepEqual(data.lengua.sintaxis.falladas, [],
      "completarla sin fallos la saca de pendientes");
    data = Quiz.recordMorfologia(data, "mor-i01", false,
      "2026-12-24T15:06:00.000Z");
    data = Quiz.recordMorfologia(data, "mor-i01", true,
      "2026-12-24T15:07:00.000Z");
    assert.deepEqual(data.lengua.morfologia,
      { vistas: 2, aciertos: 1, falladas: [] });
    assert.deepEqual(data.temas, guardado141.temas,
      "lo anterior sigue intacto tras registrar lengua");
    assert.deepEqual(data.voz.coche, guardado141.voz.coche,
      "el registro de voz de test.141 no se toca");
    assert.equal(Quiz.recordSintaxis(data, "sin-99", 5, 5,
      "2026-12-24T15:08:00.000Z").lengua.sintaxis.completadas, 2,
      "una oración desconocida no se registra");
    assert.equal(Quiz.recordMorfologia(data, "basura", true,
      "2026-12-24T15:08:00.000Z").lengua.morfologia.vistas, 2);

    const sucio = Quiz.normalizeStudyData({ v: 2, temas: {}, lengua: {
      sintaxis: { completadas: 2, pasos: 9, aciertos: 99,
        falladas: ["sin-01", "basura", "sin-01"] },
      morfologia: { vistas: 3, aciertos: 9,
        falladas: ["mor-a01", "mor-x99"] } } });
    assert.equal(sucio.lengua.sintaxis.aciertos, 9);
    assert.deepEqual(sucio.lengua.sintaxis.falladas, ["sin-01"]);
    assert.equal(sucio.lengua.morfologia.aciertos, 3);
    assert.deepEqual(sucio.lengua.morfologia.falladas, ["mor-a01"]);

    const storage = fakeStorage();
    assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity),
      true);
    const leido = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.deepEqual(leido.data.lengua, data.lengua);
    assert.deepEqual(leido.data.voz.coche, guardado141.voz.coche);
  });

test("interfaz: sintaxis guiada con pista, corrección y análisis",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      assert.ok(root.innerHTML.includes(
        "🧩 Análisis sintáctico guiado paso a paso"));
      assert.ok(root.innerHTML.includes("🔠 Morfología y conjugaciones"));
      assert.ok(root.innerHTML.includes(
        "Oraciones de práctica generadas para esta herramienta " +
        "(no salen de tu temario)"));
      root.change("quizSintaxisNivel", "2");
      root.click({ "data-quiz-action": "sintaxis-start" });
      assert.ok(root.innerHTML.includes("Oración de nivel 2"));
      assert.ok(root.innerHTML.includes("Paso 1 de"));
      assert.ok(root.innerHTML.includes(
        "Pedir una pista (sin ver la solución)"));
      assert.ok(!root.innerHTML.includes("El análisis completo"),
        "la solución no se da de golpe");
      root.click({ "data-quiz-action": "sintaxis-pista" });
      assert.ok(root.innerHTML.includes("Pista:"));
      root.click({ "data-quiz-action": "sintaxis-escuchar" });
      assert.ok(spoken.join(" ").includes("Paso 1 de"),
        "la oración y el paso se leen con la voz elegida");
      for (let i = 0; i < 6; i++) {
        if (root.innerHTML.includes("Análisis terminado")) break;
        root.click({ "data-quiz-sintaxis-option": "0" });
        assert.ok(root.innerHTML.includes("¡Correcto!") ||
          root.innerHTML.includes("La respuesta correcta era"),
          "corrección inmediata en cada paso");
        root.click({ "data-quiz-action": "sintaxis-next" });
      }
      assert.ok(root.innerHTML.includes("Análisis terminado"));
      assert.ok(root.innerHTML.includes(
        "El análisis completo, paso a paso"));
      assert.ok(root.innerHTML.includes(
        "Resultado guardado cifrado en este dispositivo"));
      spoken.length = 0;
      root.click({ "data-quiz-action": "sintaxis-escuchar" });
      assert.ok(spoken.join(" ").includes("Análisis completo"),
        "el análisis completo es escuchable");
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("interfaz: morfología tanda de 10 corregida y escuchable",
  async () => {
    installFakeVoice();
    globalThis.localStorage = fakeStorage();
    try {
      const root = fakeRoot();
      Quiz.mount(root, {});
      root.click({ "data-quiz-mode": "oposiciones" });
      await tick(); await tick();
      root.change("quizMorfoCat", "conjugacion");
      root.click({ "data-quiz-action": "morfo-start" });
      assert.ok(root.innerHTML.includes("Ejercicio 1 de 10"));
      assert.ok(root.innerHTML.includes(
        "Identificar tiempos, modos y personas"));
      root.click({ "data-quiz-action": "morfo-escuchar" });
      assert.ok(spoken.join(" ").includes("Ejercicio de"));
      for (let i = 0; i < 10; i++) {
        root.click({ "data-quiz-morfo-option": "0" });
        assert.ok(root.innerHTML.includes("¡Correcto!") ||
          root.innerHTML.includes("La respuesta correcta era"),
          "corrección inmediata con explicación");
        root.click({ "data-quiz-action": "morfo-next" });
      }
      assert.ok(root.innerHTML.includes("Resultado:"));
      assert.ok(root.innerHTML.includes("de 10"));
    } finally {
      uninstallFakeVoice();
      delete globalThis.localStorage;
    }
  });

test("privacidad y límites declarados en el código", () => {
  assert.ok(quizSrc.includes("no salen de tu temario"));
  assert.ok(quizSrc.includes("registro de lengua"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos en quiz");
});

test("versión test.156, SW v226 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.156"'));
  assert.ok(app.includes("Análisis sintáctico guiado paso a paso"));
  assert.ok(app.includes("Morfología y conjugaciones"));
  assert.match(sw, /mi-dia-2-0-v226/);
  assert.ok(index.includes("quiz.js?v=43"));
  assert.ok(index.includes("app.js?v=182"));
  assert.ok(index.includes("styles.css?v=70"));
  assert.ok(sw.includes('"./quiz.js?v=43"'));
  assert.ok(sw.includes('"./app.js?v=182"'));
  assert.ok(sw.includes('"./styles.css?v=70"'));
  assert.ok(release.includes("Build: 2.0.0-test.156"));
  assert.ok(release.includes("Análisis sintáctico guiado paso a paso"));
  assert.ok(release.includes("Morfología y conjugaciones"));
  assert.ok(release.includes("Service Worker actualizado a v226"));
  assert.ok(release.includes("actualización desde test.141"));
});
