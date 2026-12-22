/* Pruebas del Quiz de preguntas (quiz.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   quiz.js es un script clásico, así que se carga con import dinámico
   después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../quiz.js");
const Quiz = globalThis.window.MiDiaQuiz;
const QUESTIONS = Quiz._test.QUESTIONS;
const OPOS = Quiz._test.OPOS_QUESTIONS;

/* Normaliza texto para detectar preguntas duplicadas. */
function normalizeText(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
}

/* Generador pseudoaleatorio con semilla, para partidas reproducibles. */
function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* Almacenamiento falso tipo localStorage. */
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}

/* Raíz falsa mínima para probar que mount pinta la UI y responde a
   clics y cambios de select simulados. */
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

test("expone el contrato de integración", () => {
  assert.equal(Quiz.VERSION, 2);
  assert.equal(typeof Quiz.mount, "function");
  assert.equal(typeof Quiz.pickQuestions, "function");
  assert.equal(typeof Quiz.pickOposiciones, "function");
  assert.equal(typeof Quiz.shuffleOptions, "function");
  assert.equal(typeof Quiz.scoreAnswer, "function");
  assert.equal(typeof Quiz.resultMessage, "function");
});

test("hay al menos 240 preguntas de cultura general en 12 categorías", () => {
  assert.ok(QUESTIONS.length >= 240, "Se esperaban al menos 240 preguntas, hay " + QUESTIONS.length);
  const byCategory = {};
  QUESTIONS.forEach((q) => { byCategory[q.category] = (byCategory[q.category] || 0) + 1; });
  assert.deepEqual(Object.keys(byCategory).sort(),
    ["Arte", "Ciencia", "Cine", "Deportes", "España", "Gastronomía", "Geografía",
     "Historia", "Literatura", "Música", "Naturaleza", "Tecnología"]);
  for (const cat of Quiz._test.CATEGORIES) {
    assert.ok(byCategory[cat] >= 20, "La categoría " + cat + " tiene menos de 20 preguntas");
  }
});

test("banco de oposiciones: al menos 144 preguntas y los 72 temas cubiertos", () => {
  assert.ok(OPOS.length >= 144, "Se esperaban al menos 144 preguntas, hay " + OPOS.length);
  assert.equal(Quiz._test.TOPICS.length, 72);
  const byTopic = {};
  OPOS.forEach((q) => { byTopic[q.topic] = (byTopic[q.topic] || 0) + 1; });
  for (let tema = 1; tema <= 72; tema++) {
    assert.ok(byTopic[tema] >= 2, "El tema " + tema + " tiene menos de 2 preguntas");
  }
});

test("cada pregunta de oposiciones lleva tema 1-72, título y explicación", () => {
  for (const q of OPOS) {
    assert.ok(Number.isInteger(q.topic) && q.topic >= 1 && q.topic <= 72, "Tema no válido en " + q.id);
    assert.equal(q.topicTitle, Quiz._test.TOPICS[q.topic - 1], "Título de tema no válido en " + q.id);
    assert.equal(typeof q.explanation, "string");
    assert.ok(q.explanation.trim().length >= 30, "Explicación demasiado corta en " + q.id);
  }
});

test("sin preguntas duplicadas entre los dos bancos (texto normalizado)", () => {
  const seen = new Map();
  for (const q of QUESTIONS.concat(OPOS)) {
    const key = normalizeText(q.q);
    if (seen.has(key)) {
      /* Solape entre temas completos distintos (epígrafes compartidos). */
      const temaDe = (id) => { const m = id.match(/^op(\d+)p-/); return m ? Number(m[1]) : null; };
      assert.ok(temaDe(q.id) && temaDe(seen.get(key)) && temaDe(q.id) !== temaDe(seen.get(key)),
        "Pregunta duplicada: " + q.id + " y " + seen.get(key));
    } else {
      seen.set(key, q.id);
    }
  }
  const ids = new Set(QUESTIONS.concat(OPOS).map((q) => q.id));
  assert.equal(ids.size, QUESTIONS.length + OPOS.length, "Hay ids repetidos entre bancos");
});

test("cada pregunta tiene 4 opciones distintas y exactamente una correcta", () => {
  const ids = new Set();
  for (const q of QUESTIONS.concat(OPOS)) {
    assert.ok(q.id && !ids.has(q.id), "Id duplicado o vacío: " + q.id);
    ids.add(q.id);
    assert.equal(typeof q.q, "string");
    assert.ok(q.q.trim().length > 0, "Pregunta vacía: " + q.id);
    assert.ok(Quiz._test.CATEGORIES.includes(q.category) || q.category === "Oposiciones",
      "Categoría no válida en " + q.id);
    assert.equal(q.options.length, 4, "La pregunta " + q.id + " no tiene 4 opciones");
    assert.equal(new Set(q.options).size, 4, "Opciones repetidas en " + q.id);
    q.options.forEach((o) => assert.ok(String(o).trim().length > 0, "Opción vacía en " + q.id));
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, "Respuesta no válida en " + q.id);
  }
});

test("la respuesta correcta no está siempre en la misma posición", () => {
  const positions = new Set(QUESTIONS.map((q) => q.answer));
  assert.ok(positions.size >= 3, "La respuesta correcta debería variar de posición");
});

test("pickQuestions devuelve n preguntas sin repetir dentro de la partida", () => {
  const picked = Quiz.pickQuestions(10, "Todas", seededRng(5));
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked.map((q) => q.id)).size, 10);
});

test("pickQuestions con la misma semilla da la misma partida", () => {
  const a = Quiz.pickQuestions(10, "Todas", seededRng(77));
  const b = Quiz.pickQuestions(10, "Todas", seededRng(77));
  assert.deepEqual(a.map((q) => q.id), b.map((q) => q.id));
});

test("pickQuestions filtra por categoría y no devuelve más de las que hay", () => {
  const picked = Quiz.pickQuestions(10, "Historia", seededRng(3));
  assert.equal(picked.length, 10);
  assert.ok(picked.every((q) => q.category === "Historia"));
  assert.equal(new Set(picked.map((q) => q.id)).size, 10);
  const allHistoria = Quiz.pickQuestions(100, "Historia", seededRng(3));
  assert.ok(allHistoria.length >= 20 && allHistoria.every((q) => q.category === "Historia"));
  const all = Quiz.pickQuestions(500, "Todas", seededRng(3));
  assert.equal(all.length, QUESTIONS.length);
  assert.equal(Quiz.pickQuestions(0).length, Quiz._test.QUESTIONS_PER_GAME);
  assert.equal(Quiz.pickQuestions(10, "Categoría inventada").length, 0);
});

test("pickQuestions no modifica el banco de preguntas", () => {
  const before = QUESTIONS.map((q) => q.id);
  Quiz.pickQuestions(10, "Todas", seededRng(9));
  assert.deepEqual(QUESTIONS.map((q) => q.id), before);
});

test("shuffleOptions mezcla las opciones y conserva la respuesta correcta", () => {
  for (const q of QUESTIONS) {
    const shuffled = Quiz.shuffleOptions(q, seededRng(q.id.length * 13 + 1));
    assert.equal(shuffled.options.length, 4);
    assert.deepEqual(shuffled.options.slice().sort(), q.options.slice().sort());
    assert.equal(shuffled.options[shuffled.answer], q.options[q.answer]);
    assert.equal(shuffled.q, q.q);
    assert.equal(shuffled.id, q.id);
  }
  /* La pregunta original no cambia. */
  const q = QUESTIONS[0];
  const before = q.options.slice();
  Quiz.shuffleOptions(q, seededRng(1));
  assert.deepEqual(q.options, before);
});

test("scoreAnswer: acierto 10 puntos + bonus de racha, y la racha sube", () => {
  const q = { id: "t1", category: "Historia", q: "Pregunta de prueba", options: ["A", "B", "C", "D"], answer: 2 };
  assert.deepEqual(Quiz.scoreAnswer(q, 2, 0), { correct: true, points: 10, streak: 1 });
  assert.deepEqual(Quiz.scoreAnswer(q, 2, 1), { correct: true, points: 12, streak: 2 });
  assert.deepEqual(Quiz.scoreAnswer(q, 2, 3), { correct: true, points: 16, streak: 4 });
  assert.deepEqual(Quiz.scoreAnswer(q, 2, 5), { correct: true, points: 20, streak: 6 });
  assert.deepEqual(Quiz.scoreAnswer(q, 2, 9), { correct: true, points: 20, streak: 10 }); /* bonus con tope +10 */
});

test("scoreAnswer: fallo 0 puntos y racha a cero", () => {
  const q = { id: "t1", category: "Historia", q: "Pregunta de prueba", options: ["A", "B", "C", "D"], answer: 2 };
  assert.deepEqual(Quiz.scoreAnswer(q, 0, 4), { correct: false, points: 0, streak: 0 });
  assert.deepEqual(Quiz.scoreAnswer(q, 3, 0), { correct: false, points: 0, streak: 0 });
  assert.deepEqual(Quiz.scoreAnswer(q, 9, 2), { correct: false, points: 0, streak: 0 });
  assert.deepEqual(Quiz.scoreAnswer(null, 0, 2), { correct: false, points: 0, streak: 0 });
});

test("resultMessage cambia con el número de aciertos", () => {
  assert.match(Quiz.resultMessage(10, 10), /perfecta/i);
  assert.match(Quiz.resultMessage(9, 10), /Impresionante/);
  assert.match(Quiz.resultMessage(7, 10), /Muy bien/);
  assert.match(Quiz.resultMessage(5, 10), /Nada mal/);
  assert.match(Quiz.resultMessage(2, 10), /Buen intento/);
  assert.match(Quiz.resultMessage(0, 0), /Juega una partida/);
});

test("isBetterQuizScore: más puntos gana; a igualdad, más aciertos", () => {
  assert.equal(Quiz.isBetterQuizScore({ points: 50, correct: 5 }, null), true);
  assert.equal(Quiz.isBetterQuizScore({ points: 60, correct: 5 }, { points: 50, correct: 6 }), true);
  assert.equal(Quiz.isBetterQuizScore({ points: 50, correct: 6 }, { points: 50, correct: 5 }), true);
  assert.equal(Quiz.isBetterQuizScore({ points: 50, correct: 5 }, { points: 50, correct: 5 }), false);
  assert.equal(Quiz.isBetterQuizScore({ points: 40, correct: 8 }, { points: 50, correct: 4 }), false);
  assert.equal(Quiz.isBetterQuizScore(null, { points: 50, correct: 5 }), false);
});

test("la mejor puntuación se guarda y se lee del almacenamiento local", () => {
  const storage = fakeStorage();
  assert.equal(Quiz.loadBestScore(storage), null);
  assert.equal(Quiz.saveBestScore(storage, { points: 120, correct: 9, date: "2026-12-10" }), true);
  assert.deepEqual(Quiz.loadBestScore(storage), { points: 120, correct: 9, date: "2026-12-10" });
  assert.equal(Quiz.saveBestScore(storage, { points: "muchos", correct: 9 }), false);
  const broken = fakeStorage();
  broken.getItem = () => "{no es json";
  assert.equal(Quiz.loadBestScore(broken), null);
  assert.equal(Quiz.loadBestScore(null), null);
});

test("mount pinta la pantalla inicial con categoría, puntos y mejor puntuación", () => {
  const root = fakeRoot();
  Quiz.mount(root, { toast: () => {}, esc: (s) => String(s) });
  assert.match(root.innerHTML, /Quiz/);
  assert.match(root.innerHTML, /Puntos/);
  assert.match(root.innerHTML, /Aciertos/);
  assert.match(root.innerHTML, /Racha/);
  assert.match(root.innerHTML, /Mejor puntuación/);
  assert.match(root.innerHTML, /quizCategory/);
  assert.match(root.innerHTML, /Empezar partida/);
  for (const cat of Quiz._test.CATEGORIES) {
    assert.ok(root.innerHTML.includes(cat), "Falta la categoría " + cat + " en el selector");
  }
});

test("mount muestra la mejor puntuación que le pasa la app", () => {
  const root = fakeRoot();
  Quiz.mount(root, { bestScore: { points: 130, correct: 10, date: "2026-12-10" }, toast: () => {}, esc: (s) => String(s) });
  assert.match(root.innerHTML, /130 puntos · 10 aciertos/);
});

test("pickOposiciones devuelve 10 sin repetir y filtra por bloque de temas", () => {
  const picked = Quiz.pickOposiciones(10, "todos", seededRng(11));
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked.map((q) => q.id)).size, 10);
  for (const block of Quiz._test.BLOCKS) {
    const inBlock = Quiz.pickOposiciones(50, block.id, seededRng(4));
    assert.ok(inBlock.length >= 10, "El bloque " + block.id + " no da para una partida");
    assert.ok(inBlock.every((q) => q.topic >= block.from && q.topic <= block.to),
      "Pregunta fuera del bloque " + block.id);
  }
  assert.equal(Quiz.pickOposiciones(10, "bloque-inventado").length, 0);
  assert.equal(Quiz.pickOposiciones(6000, "todos", seededRng(4)).length, OPOS.length);
});

test("shuffleOptions conserva tema y explicación en oposiciones", () => {
  for (const q of OPOS) {
    const shuffled = Quiz.shuffleOptions(q, seededRng(q.topic * 7 + 1));
    assert.equal(shuffled.topic, q.topic);
    assert.equal(shuffled.topicTitle, q.topicTitle);
    assert.equal(shuffled.explanation, q.explanation);
    assert.equal(shuffled.options[shuffled.answer], q.options[q.answer]);
  }
});

test("la mejor puntuación se guarda por separado en cada modo", () => {
  const storage = fakeStorage();
  assert.equal(Quiz.saveBestScore(storage, { points: 100, correct: 8, date: "2026-12-19" }), true);
  assert.equal(Quiz.saveBestScore(storage, { points: 80, correct: 7, date: "2026-12-19" }, "oposiciones"), true);
  assert.deepEqual(Quiz.loadBestScore(storage), { points: 100, correct: 8, date: "2026-12-19" });
  assert.deepEqual(Quiz.loadBestScore(storage, "oposiciones"), { points: 80, correct: 7, date: "2026-12-19" });
  assert.ok(storage._data["mi-dia-quiz-best"]);
  assert.ok(storage._data["mi-dia-quiz-best-oposiciones"]);
});

test("mount ofrece el selector de modo y el bloque de temas en oposiciones", () => {
  const root = fakeRoot();
  Quiz.mount(root, { toast: () => {}, esc: (s) => String(s) });
  assert.match(root.innerHTML, /Cultura general/);
  assert.match(root.innerHTML, /Oposiciones · Lengua y Literatura/);
  assert.match(root.innerHTML, /preguntas en 12 categorías/);
  root.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root.innerHTML, /quizBlock/);
  assert.match(root.innerHTML, /Todos los temas \(1-72\)/);
  assert.match(root.innerHTML, /4128 preguntas \(288 genéricas, 4 por cada uno de los 72 temas, más 80 por cada tema completo desde tu temario: temas 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72\)/);
  for (const block of Quiz._test.BLOCKS) {
    assert.ok(root.innerHTML.includes(block.label), "Falta el bloque " + block.id);
  }
});

test("partida de oposiciones: al responder se ven el tema y la explicación", () => {
  const root = fakeRoot();
  Quiz.mount(root, { toast: () => {}, esc: (s) => String(s) });
  root.click({ "data-quiz-mode": "oposiciones" });
  root.change("quizBlock", "medieval-oro");
  root.click({ "data-quiz-action": "start" });
  assert.match(root.innerHTML, /Pregunta 1 de 10 · Tema (4[1-9]|5[0-4]) ·/);
  root.click({ "data-quiz-option": "0" });
  assert.match(root.innerHTML, /quiz-explanation/);
  assert.match(root.innerHTML, /Tema (4[1-9]|5[0-4]) ·/);
  root.click({ "data-quiz-action": "next" });
  assert.match(root.innerHTML, /Pregunta 2 de 10/);
});

test("resultMessage tiene mensajes propios para oposiciones", () => {
  assert.match(Quiz.resultMessage(10, 10, "oposiciones"), /temario/i);
  assert.match(Quiz.resultMessage(2, 10, "oposiciones"), /explicación/i);
  assert.match(Quiz.resultMessage(10, 10), /enciclopedia/i);
});

test("el módulo es local: no usa fetch ni diálogos nativos del navegador", async () => {
  const src = await readFile(new URL("../quiz.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /mi-dia-quiz-best/);
});
