/* Simulacro, examen por bloques, solo falladas y plan de estudio
   (test.132), pedidos por Josemi el 2026-12-24. Solo datos ficticios. */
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
const release = readFileSync(new URL("../preview-release.txt", import.meta.url), "utf8");

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function fakeStorage(seed) {
  const data = { ...(seed || {}) };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}
/* Cifrado falso reversible: solo comprueba el patrón de sobre. */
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
    change(id, value) { handlers.change({ target: { id, value } }); }
  };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("simulacro: mezcla solo temas completos cargados, sin repetir", () => {
  const completos = new Set(Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero));
  assert.equal(completos.size, 48);
  for (const n of [25, 50, 80]) {
    const picked = Quiz.pickSimulacro(n, "todos", seededRng(n));
    assert.equal(picked.length, n);
    assert.equal(new Set(picked.map((q) => q.id)).size, n, "sin repetidas");
    for (const q of picked) {
      assert.ok(completos.has(q.topic), q.id + " no es de tema completo");
      assert.match(q.id, new RegExp("^op" + q.topic + "p-"));
    }
  }
  assert.deepEqual(Quiz.pickSimulacro(25, "bloque-inventado", seededRng(1)), []);
});

test("examen por bloques: temas completos de cada bloque existente", () => {
  assert.deepEqual(Quiz.temasCompletosEnBloque("lengua"),
    [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20]);
  assert.deepEqual(Quiz.temasCompletosEnBloque("texto"),
    [30, 32, 33, 34, 35, 36, 37, 39, 40]);
  assert.deepEqual(Quiz.temasCompletosEnBloque("medieval-oro"),
    [41, 48, 49, 50, 51, 52, 53, 54]);
  assert.deepEqual(Quiz.temasCompletosEnBloque("moderna"),
    [55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72]);
  const total = Quiz._test.BLOCKS.reduce(
    (sum, b) => sum + Quiz.temasCompletosEnBloque(b.id).length, 0);
  assert.equal(total, 48);
  for (const block of Quiz._test.BLOCKS) {
    const picked = Quiz.pickSimulacro(25, block.id, seededRng(7));
    assert.equal(picked.length, 25);
    for (const q of picked) {
      assert.ok(q.topic >= block.from && q.topic <= block.to, q.id);
      assert.match(q.id, new RegExp("^op" + q.topic + "p-"));
    }
  }
});

test("solo falladas de todos los temas, en orden de entrada", () => {
  const review = [
    { id: "op72p-01", fails: 2 }, { id: "op1p-01", fails: 1 },
    { id: "id-inventado", fails: 1 }, { id: "op42-1", fails: 3 }
  ];
  const picked = Quiz.pickFalladas(review, 80);
  assert.deepEqual(picked.map((q) => q.id), ["op72p-01", "op1p-01", "op42-1"]);
  assert.deepEqual(Quiz.pickFalladas([], 80), []);
  assert.equal(Quiz.pickFalladas(review, 2).length, 2);
});

test("corrección al entregar: nota, porcentaje, blancos y revisión", () => {
  const questions = Quiz.pickSimulacro(4, "todos", seededRng(3));
  const answers = [questions[0].answer, -1,
    (questions[2].answer + 1) % 4, questions[3].answer];
  const result = Quiz.gradeExam(questions, answers);
  assert.equal(result.correct, 2);
  assert.equal(result.total, 4);
  assert.equal(result.percent, 50);
  assert.equal(result.blank, 1);
  assert.equal(result.failures.length, 2);
  assert.equal(result.failures[0].chosen, -1);
  assert.equal(result.failures[0].answer, questions[1].answer);
  assert.ok(result.failures[1].explanation.length > 20);
  assert.deepEqual(result.temas,
    [...new Set(questions.map((q) => q.topic))].sort((a, b) => a - b));
  assert.equal(Quiz.gradeExam([], []).percent, 0);
});

test("plan: progreso desde cero, sin inventar datos anteriores", () => {
  let data = Quiz.normalizeStudyData(null);
  assert.deepEqual(data, { v: 2, temas: {}, simulacros: [],
    glosarioSabidas: [], ortografia: { vistas: 0, aciertos: 0, falladas: [] },
    comentario: {} });
  const rec = Quiz.studyRecommendations(data, []);
  assert.deepEqual(rec.repaso, []);
  assert.equal(rec.sinTocar.length, 48);
  assert.equal(rec.pendientesTotal, 0);

  data = Quiz.recordStudyAnswer(data, 1, true, "2026-12-24T10:00:00.000Z");
  data = Quiz.recordStudyAnswer(data, 1, false, "2026-12-24T10:05:00.000Z");
  data = Quiz.recordStudyAnswer(data, 3, true, "2026-12-24T10:06:00.000Z");
  assert.deepEqual(data.temas["1"],
    { seen: 2, correct: 1, seconds: 0, last: "2026-12-24T10:05:00.000Z" });
  assert.equal(data.temas["3"], undefined, "el tema 3 no es completo: no entra");

  data = Quiz.addStudySeconds(data, 1, 3661, "2026-12-24T11:00:00.000Z");
  assert.equal(data.temas["1"].seconds, 3661);
  assert.equal(Quiz.formatDuration(3661), "1 h 01 min");
  assert.equal(Quiz.formatDuration(45), "45 s");
  assert.equal(Quiz.formatClock(3661), "1:01:01");
  assert.equal(Quiz.formatStudyDate("2026-12-24T11:00:00.000Z"), "24/12/2026 · 11:00");
});

test("plan: recomendaciones por falladas pendientes y temas sin tocar", () => {
  const review = [
    { id: "op1p-01", fails: 1 }, { id: "op1p-02", fails: 1 },
    { id: "op72p-01", fails: 1 }, { id: "op42-1", fails: 1 }
  ];
  let data = Quiz.recordStudyAnswer(null, 72, false, "2026-12-24T10:00:00.000Z");
  const rec = Quiz.studyRecommendations(data, review);
  assert.deepEqual(rec.repaso, [{ tema: 1, pending: 2 }, { tema: 72, pending: 1 }]);
  assert.equal(rec.pendientesTotal, 3, "la genérica del 42 no cuenta en el plan");
  assert.ok(!rec.sinTocar.includes(1) && !rec.sinTocar.includes(72));
  assert.equal(rec.sinTocar.length, 46);
});

test("plan e historial se guardan cifrados y se leen de vuelta", async () => {
  const storage = fakeStorage();
  let data = Quiz.recordStudyAnswer(null, 50, true, "2026-12-24T10:00:00.000Z");
  data = Quiz.addSimulacroHistory(data, {
    date: "2026-12-24T12:00:00.000Z", kind: "simulacro",
    label: "Simulacro de examen", correct: 40, total: 50, percent: 80,
    temas: [1, 50, 72], minutes: 60, auto: false
  });
  assert.equal(await Quiz.saveStudyAsync(storage, data, fakeSecurity), true);
  const raw = JSON.parse(storage._data["mi-dia-quiz-estudio-oposiciones"]);
  assert.equal(raw.encrypted, true);
  assert.ok(!JSON.stringify(raw).includes("Simulacro de examen"),
    "el historial no va en claro");
  const loaded = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(loaded.data, Quiz.normalizeStudyData(data));
  assert.equal(loaded.warning, "");

  const corrupt = fakeStorage({ "mi-dia-quiz-estudio-oposiciones": "{no es json" });
  const bad = await Quiz.loadStudyAsync(corrupt, fakeSecurity);
  assert.equal(bad.data, null);
  assert.match(bad.warning, /no se ha tocado/);
  assert.equal(corrupt._data["mi-dia-quiz-estudio-oposiciones"], "{no es json",
    "lo corrupto no se sobrescribe al leer");
});

test("actualización desde test.131: repaso y puntuaciones intactos", async () => {
  const storage = fakeStorage({
    "mi-dia-quiz-review-oposiciones": JSON.stringify([{ id: "op1p-01", fails: 2 }]),
    "mi-dia-quiz-best-oposiciones": JSON.stringify({ points: 120, correct: 9, date: "2026-12-20" }),
    "mi-dia-quiz-best": JSON.stringify({ points: 80, correct: 7, date: "2026-12-19" })
  });
  const study = await Quiz.loadStudyAsync(storage, fakeSecurity);
  assert.deepEqual(study.data, { v: 2, temas: {}, simulacros: [],
    glosarioSabidas: [], ortografia: { vistas: 0, aciertos: 0, falladas: [] },
    comentario: {} },
    "sin clave de estudio (test.131) el plan empieza de cero declarado");
  const review = await Quiz.loadReviewAsync(storage, fakeSecurity);
  assert.deepEqual(review.review, [{ id: "op1p-01", fails: 2 }]);
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"),
    { points: 120, correct: 9, date: "2026-12-20" });
  await Quiz.saveStudyAsync(storage,
    Quiz.recordStudyAnswer(null, 1, true, "2026-12-24T10:00:00.000Z"), fakeSecurity);
  const reviewAfter = await Quiz.loadReviewAsync(storage, fakeSecurity);
  assert.deepEqual(reviewAfter.review, [{ id: "op1p-01", fails: 2 }],
    "guardar el plan no toca el repaso");
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"),
    { points: 120, correct: 9, date: "2026-12-20" });
});

test("UI: simulacro sin corrección hasta entregar y plan visible", async () => {
  const storage = fakeStorage({
    "mi-dia-quiz-review-oposiciones": JSON.stringify([{ id: "op1p-01", fails: 1 }])
  });
  globalThis.localStorage = storage;
  const toasts = [];
  const root = fakeRoot();
  try {
    Quiz.mount(root, {
      esc: (s) => String(s), toast: (m) => toasts.push(m),
      confirm: async () => true, security: fakeSecurity
    });
    await tick(); await tick();
    root.click({ "data-quiz-mode": "oposiciones" });
    await tick();
    for (const texto of ["Simulacro de examen", "48 temas completos cargados",
      "Examen por bloques", "Solo falladas de todos los temas",
      "Mi plan de estudio", "sin datos aún", "Temas recomendados hoy",
      "Temporizador de estudio", "entregará automáticamente"]) {
      assert.ok(root.innerHTML.includes(texto), "falta en pantalla: " + texto);
    }
    root.change("quizExamCount", "25");
    root.change("quizExamMinutes", "0");
    root.click({ "data-quiz-action": "start-simulacro" });
    assert.ok(root.innerHTML.includes("Pregunta 1 de 25"));
    assert.ok(root.innerHTML.includes("Sin límite de tiempo"));
    assert.ok(!root.innerHTML.includes("Respuesta correcta"),
      "sin corrección antes de entregar");
    root.click({ "data-quiz-exam-option": "0" });
    root.click({ "data-quiz-action": "exam-next" });
    assert.ok(root.innerHTML.includes("Pregunta 2 de 25"));
    assert.ok(root.innerHTML.includes("Respondidas 1 de 25"));
    root.click({ "data-quiz-action": "exam-deliver" });
    await tick(); await tick();
    assert.match(root.innerHTML, /Nota: \d+ de 25 \(\d+ %\)/);
    assert.ok(root.innerHTML.includes("Revisión de fallos"));
    assert.ok(root.innerHTML.includes("Respuesta correcta"));
    assert.ok(root.innerHTML.includes("en blanco"));
    const savedStudy = await Quiz.loadStudyAsync(storage, fakeSecurity);
    assert.equal(savedStudy.data.simulacros.length, 1);
    assert.equal(savedStudy.data.simulacros[0].total, 25);
    const savedReview = await Quiz.loadReviewAsync(storage, fakeSecurity);
    assert.ok(savedReview.review.length >= 24,
      "las falladas y en blanco entran en el repaso");
    root.click({ "data-quiz-action": "exam-close" });
    assert.ok(root.innerHTML.includes("Historial de simulacros"));
    assert.ok(root.innerHTML.includes("Mi plan de estudio"));
    /* Temporizador: iniciar, pausar y terminar sin errores. */
    root.click({ "data-quiz-action": "study-start" });
    assert.ok(root.innerHTML.includes("estudiando el tema 1"));
    root.click({ "data-quiz-action": "study-pause" });
    assert.ok(root.innerHTML.includes("en pausa"));
    root.click({ "data-quiz-action": "study-finish" });
    assert.ok(toasts.some((m) => m.includes("Temporizador") || m.includes("Sesión guardada")));
    /* Solo falladas con corrección inmediata. */
    root.click({ "data-quiz-action": "start-falladas" });
    assert.ok(root.innerHTML.includes("Pregunta 1 de"));
    root.click({ "data-quiz-option": "0" });
    assert.ok(root.innerHTML.includes("quiz-feedback") ||
      root.innerHTML.includes("Correcto") ||
      root.innerHTML.includes("respuesta correcta era"));
  } finally {
    delete globalThis.localStorage;
  }
});

test("versión test.140, SW v210 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.140"'));
  assert.ok(app.includes('"mi-dia-quiz-estudio-oposiciones"'),
    "el borrado total también elimina el plan de estudio");
  assert.match(sw, /mi-dia-2-0-v210/);
  assert.ok(index.includes("quiz.js?v=35"));
  assert.ok(index.includes("app.js?v=166"));
  assert.ok(sw.includes('"./quiz.js?v=35"'));
  assert.ok(sw.includes('"./app.js?v=166"'));
  assert.ok(release.includes("Build: 2.0.0-test.140"));
  assert.ok(release.includes("Esquema del tema"));
  assert.ok(!/window\.confirm|[^.\w]confirm\(/.test(quizSrc),
    "sin diálogos nativos: solo el diálogo propio de la app");
  assert.ok(quizSrc.includes("mi-dia-quiz-estudio-oposiciones"));
  assert.ok(quizSrc.includes("quiz-estudio-oposiciones"));
});
