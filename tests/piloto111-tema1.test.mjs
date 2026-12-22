import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const quiz = fs.readFileSync(new URL("../quiz.js", import.meta.url), "utf8");
globalThis.window = globalThis;
eval(quiz);
const Quiz = globalThis.MiDiaQuiz;
test("tema 1 completo: 80 test y 20 desarrollo con modelo y puntos clave", () => {
  assert.equal(Quiz._test.PILOT_TEMA1_TEST.length, 80);
  assert.equal(Quiz._test.PILOT_TEMA1_DEV.length, 20);
  const ids = new Set();
  for (const q of Quiz._test.PILOT_TEMA1_TEST) {
    assert.ok(!ids.has(q.id), "id duplicado " + q.id); ids.add(q.id);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.answer >= 0 && q.answer < 4);
    assert.ok(q.explanation.length > 10);
    assert.ok(q.apartado);
  }
  for (let n = 1; n <= 80; n++) assert.ok(ids.has("op1p-" + String(n).padStart(2, "0")));
  for (const d of Quiz._test.PILOT_TEMA1_DEV) {
    assert.ok(d.model.length > 50);
    assert.ok(d.points.length >= 3);
  }
  assert.match(quiz, /Desarrollo corto · Tema " \+ temaSel\.numero \+ " \(20 preguntas\)/);
  assert.match(quiz, /Examen tema " \+ tema\.numero \+ " · 80 preguntas/);
  assert.equal(Quiz._test.PILOT_TEMA1_TEST.filter(q => q.apartado === "Introducción").length, 2);
  assert.equal(Quiz._test.PILOT_TEMA1_TEST.filter(q => q.apartado === "Conclusiones").length, 2);
});
test("pickTema1: examen de 80 sin repetir y repaso solo de falladas del tema 1", () => {
  const exam = Quiz.pickTema1(80, () => 0.42, [], false);
  assert.equal(exam.length, 80);
  assert.equal(new Set(exam.map(q => q.id)).size, 80);
  assert.ok(exam.every(q => q.id.startsWith("op1p-")));
  const review = Quiz.pickTema1(80, () => 0.42, [
    { id: "op1p-07", fails: 2 }, { id: "op42-1", fails: 1 }, { id: "op1p-80", fails: 1 }
  ], true);
  assert.deepEqual(review.map(q => q.id), ["op1p-07", "op1p-80"]);
});

test("audio tema 1: resumen, preguntas y respuestas troceados para escuchar", () => {
  assert.ok(Quiz._test.TEMA1_RESUMEN_AUDIO.length >= 10);
  assert.ok(Quiz._test.TEMA1_RESUMEN_AUDIO.some(p => p.startsWith("Introducción.")));
  assert.ok(Quiz._test.TEMA1_RESUMEN_AUDIO.some(p => p.startsWith("Conclusión.")));
  for (const kind of ["resumen", "preguntas", "respuestas"]) {
    const chunks = Quiz._test.audioChunksFor(kind);
    assert.ok(chunks.length > 20, kind);
    assert.ok(chunks.every(c => c.length <= 320), kind);
  }
  assert.ok(Quiz._test.TEMA1_RESUMEN_AUDIO.some(p => p.startsWith("Referencias bibliográficas.")));
  assert.match(quiz, /cuatro páginas/);
  assert.match(quiz, /Escuchar resumen/);
  assert.match(quiz, /Escuchar preguntas/);
  assert.match(quiz, /Escuchar respuestas/);
  assert.match(quiz, /data-go=\\"audiolibro\\"/);
});

test("elección de voz en español con nombre claro", () => {
  assert.equal(Quiz._test.voiceLabel({name:"Mónica",lang:"es-ES"}), "Mónica · España · femenina");
  assert.equal(Quiz._test.voiceLabel({name:"Jorge",lang:"es-MX"}), "Jorge · México · masculina");
  assert.match(quiz, /quizAudioVoice/);
  assert.match(quiz, /Contenido leído/);
});

test("resumen legible: apartados en negrita y referencias internas en color", () => {
  assert.match(quiz, /Leer el resumen del tema " \+ tema\.numero/);
  assert.match(quiz, /resumen-apartado/);
  assert.match(quiz, /ref-cita/);
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /\.resumen-apartado\{[^}]*font-weight:800/);
  assert.match(css, /\.ref-cita\{color:#b34724/);
  assert.match(css, /body\.dark \.ref-cita/);
});
