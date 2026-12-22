/* Pruebas de la ampliación del Quiz de oposiciones (test.105):
   banco de 4 preguntas por tema y repaso espaciado de falladas.
   Solo datos ficticios. quiz.js es un script clásico, así que se
   carga con import dinámico después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../quiz.js");
const Quiz = globalThis.window.MiDiaQuiz;
const QUESTIONS = Quiz._test.QUESTIONS;
const OPOS = Quiz._test.OPOS_QUESTIONS;

function normalizeText(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
}

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    _data: data
  };
}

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

/* ---------- Banco ampliado ---------- */

test("banco de oposiciones: 4128 preguntas (288 genéricas + 80 por tema completo 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69 y 72)", () => {
  assert.equal(Quiz._test.TOPICS.length, 72);
  assert.equal(OPOS.length, 4128);
  const byTopic = {};
  OPOS.forEach((q) => { byTopic[q.topic] = (byTopic[q.topic] || 0) + 1; });
  for (let tema = 1; tema <= 72; tema++) {
    assert.equal(byTopic[tema], [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72].includes(tema) ? 84 : 4, "El tema " + tema + " tiene " + byTopic[tema]);
  }
});

test("los ids originales op<tema>-1 y op<tema>-2 se conservan y las nuevas son -3 y -4", () => {
  const ids = new Set(OPOS.map((q) => q.id));
  for (let tema = 1; tema <= 72; tema++) {
    for (const n of [1, 2, 3, 4]) {
      assert.ok(ids.has("op" + tema + "-" + n), "Falta el id op" + tema + "-" + n);
    }
  }
  assert.equal(ids.size, OPOS.length, "Hay ids repetidos en el banco de oposiciones");
});

test("sin enunciados duplicados, salvo solapes entre temas completos distintos", () => {
  /* Los temas completos comparten epígrafes (p. ej. productividad y
     creatividad en los temas 1 y 4): el mismo enunciado puede salir
     en dos temas completos con opciones distintas, pero nunca dentro
     del mismo tema ni contra el banco genérico o cultura general. */
  const seen = new Map();
  for (const q of QUESTIONS.concat(OPOS)) {
    const key = normalizeText(q.q);
    if (seen.has(key)) {
      const prev = seen.get(key);
      const temaDe = (id) => { const m = id.match(/^op(\d+)p-/); return m ? Number(m[1]) : null; };
      assert.ok(temaDe(q.id) && temaDe(prev) && temaDe(q.id) !== temaDe(prev),
        "Pregunta duplicada: " + q.id + " y " + prev);
    } else {
      seen.set(key, q.id);
    }
  }
});

test("cada pregunta nueva lleva tema válido, título, explicación y 4 opciones con una correcta", () => {
  for (const q of OPOS) {
    assert.ok(Number.isInteger(q.topic) && q.topic >= 1 && q.topic <= 72, "Tema no válido en " + q.id);
    assert.equal(q.topicTitle, Quiz._test.TOPICS[q.topic - 1], "Título de tema no válido en " + q.id);
    assert.equal(typeof q.explanation, "string");
    assert.ok(q.explanation.trim().length >= 30, "Explicación demasiado corta en " + q.id);
    assert.equal(q.options.length, 4, "La pregunta " + q.id + " no tiene 4 opciones");
    assert.equal(new Set(q.options).size, 4, "Opciones repetidas en " + q.id);
    q.options.forEach((o) => assert.ok(String(o).trim().length > 0, "Opción vacía en " + q.id));
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, "Respuesta no válida en " + q.id);
  }
});

test("la respuesta correcta se reparte entre las 4 posiciones en oposiciones", () => {
  const positions = {};
  OPOS.forEach((q) => { positions[q.answer] = (positions[q.answer] || 0) + 1; });
  for (let pos = 0; pos <= 3; pos++) {
    assert.ok(positions[pos] >= 40, "La posición " + pos + " apenas se usa: " + positions[pos]);
  }
});

/* ---------- Repaso espaciado: lógica pura ---------- */

test("updateReview: la fallada entra en el repaso y la acertada sale", () => {
  let review = [];
  review = Quiz.updateReview(review, "op42-1", false);
  assert.deepEqual(review, [{ id: "op42-1", fails: 1 }]);
  review = Quiz.updateReview(review, "op50-3", false);
  assert.deepEqual(review, [{ id: "op42-1", fails: 1 }, { id: "op50-3", fails: 1 }]);
  /* Fallar otra vez suma un fallo y conserva el sitio (la más antigua antes). */
  review = Quiz.updateReview(review, "op50-3", false);
  review = Quiz.updateReview(review, "op42-1", false);
  assert.deepEqual(review, [{ id: "op42-1", fails: 2 }, { id: "op50-3", fails: 2 }]);
  /* Acertar la saca de la lista. */
  review = Quiz.updateReview(review, "op42-1", true);
  assert.deepEqual(review, [{ id: "op50-3", fails: 2 }]);
  /* Acertar una que no estaba no cambia nada. */
  review = Quiz.updateReview(review, "op1-1", true);
  assert.deepEqual(review, [{ id: "op50-3", fails: 2 }]);
});

test("updateReview no modifica la lista recibida y descarta ids desconocidos", () => {
  const before = [{ id: "op42-1", fails: 1 }];
  const after = Quiz.updateReview(before, "op42-1", true);
  assert.deepEqual(before, [{ id: "op42-1", fails: 1 }]);
  assert.deepEqual(after, []);
  assert.deepEqual(Quiz.updateReview([], "id-inventado", false), []);
  assert.deepEqual(Quiz.updateReview(null, "op42-1", false), [{ id: "op42-1", fails: 1 }]);
});

test("normalizeReview limpia duplicados, ids desconocidos y valores imposibles", () => {
  assert.deepEqual(Quiz.normalizeReview(null), []);
  assert.deepEqual(Quiz.normalizeReview("no es una lista"), []);
  assert.deepEqual(
    Quiz.normalizeReview([
      { id: "op42-1", fails: 3 },
      { id: "op42-1", fails: 9 },
      { id: "no-existe", fails: 1 },
      { id: "op50-3", fails: -2 },
      "op1-2",
      { sinId: true },
      null
    ]),
    [{ id: "op42-1", fails: 3 }, { id: "op50-3", fails: 1 }, { id: "op1-2", fails: 1 }]);
});

/* ---------- Repaso espaciado: prioridad al elegir partida ---------- */

test("pickOposiciones pone primero las falladas del repaso, en orden de entrada", () => {
  const review = [
    { id: "op42-1", fails: 2 },
    { id: "op50-3", fails: 1 },
    { id: "op1-1", fails: 1 }
  ];
  const picked = Quiz.pickOposiciones(10, "todos", seededRng(7), review);
  assert.equal(picked.length, 10);
  assert.deepEqual(picked.slice(0, 3).map((q) => q.id), ["op42-1", "op50-3", "op1-1"]);
  assert.equal(new Set(picked.map((q) => q.id)).size, 10, "No debe repetir preguntas en la partida");
});

test("pickOposiciones respeta el bloque: las falladas de otros bloques quedan pendientes", () => {
  const review = [
    { id: "op1-1", fails: 1 },   /* bloque lengua */
    { id: "op42-1", fails: 1 }   /* bloque medieval-oro */
  ];
  const picked = Quiz.pickOposiciones(10, "medieval-oro", seededRng(7), review);
  assert.equal(picked[0].id, "op42-1");
  assert.ok(picked.every((q) => q.topic >= 41 && q.topic <= 54));
  assert.ok(!picked.some((q) => q.id === "op1-1"));
});

test("pickOposiciones sin repaso (o con repaso vacío) sigue funcionando como antes", () => {
  const sinRepaso = Quiz.pickOposiciones(10, "todos", seededRng(11));
  const repasoVacio = Quiz.pickOposiciones(10, "todos", seededRng(11), []);
  assert.deepEqual(sinRepaso.map((q) => q.id), repasoVacio.map((q) => q.id));
  assert.equal(Quiz.pickOposiciones(6000, "todos", seededRng(4),
    [{ id: "op42-1", fails: 1 }]).length, OPOS.length);
  assert.equal(Quiz.pickOposiciones(10, "bloque-inventado", seededRng(4),
    [{ id: "op42-1", fails: 1 }]).length, 0);
});

test("si hay más falladas que huecos, la partida es solo de repaso", () => {
  const review = OPOS.slice(0, 15).map((q) => ({ id: q.id, fails: 1 }));
  const picked = Quiz.pickOposiciones(10, "todos", seededRng(3), review);
  assert.deepEqual(picked.map((q) => q.id), review.slice(0, 10).map((r) => r.id));
});

/* ---------- Repaso espaciado: persistencia local ---------- */

test("el repaso se guarda y se lee del almacenamiento local, solo con ids y fallos", () => {
  const storage = fakeStorage();
  assert.deepEqual(Quiz.loadReview(storage), []);
  const review = [{ id: "op42-1", fails: 2 }, { id: "op50-3", fails: 1 }];
  assert.equal(Quiz.saveReview(storage, review), true);
  assert.ok(storage._data["mi-dia-quiz-review-oposiciones"]);
  assert.deepEqual(Quiz.loadReview(storage), review);
  /* Lo guardado no contiene datos personales: solo ids del banco y fallos. */
  const raw = JSON.parse(storage._data["mi-dia-quiz-review-oposiciones"]);
  for (const entry of raw) assert.deepEqual(Object.keys(entry).sort(), ["fails", "id"]);
});

test("loadReview distingue «sin datos» de «datos corruptos» para poder avisar", () => {
  const corrupt = fakeStorage();
  corrupt.setItem("mi-dia-quiz-review-oposiciones", "{no es json");
  assert.equal(Quiz.loadReview(corrupt), null);
  const notList = fakeStorage();
  notList.setItem("mi-dia-quiz-review-oposiciones", JSON.stringify({ id: "op42-1" }));
  assert.equal(Quiz.loadReview(notList), null);
  assert.equal(Quiz.loadReview(null), null);
  assert.equal(Quiz.saveReview(null, []), false);
  const broken = fakeStorage();
  broken.setItem = () => { throw new Error("sin espacio"); };
  assert.equal(Quiz.saveReview(broken, [{ id: "op42-1", fails: 1 }]), false);
});

/* ---------- Repaso espaciado: interfaz ---------- */

test("mount declara en oposiciones cuántas preguntas quedan por repasar", () => {
  const root = fakeRoot();
  Quiz.mount(root, {
    toast: () => {}, esc: (s) => String(s),
    reviewOposiciones: [{ id: "op42-1", fails: 1 }, { id: "op50-3", fails: 2 }]
  });
  root.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root.innerHTML, /4128 preguntas \(288 genéricas, 4 por cada uno de los 72 temas, más 80 por cada tema completo desde tu temario: temas 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 17, 18, 19, 20, 30, 32, 33, 34, 35, 36, 37, 39, 40, 41, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 72\)/);
  assert.match(root.innerHTML, /Repaso espaciado: te quedan <b>2 preguntas falladas por repasar<\/b>/);
});

test("mount sin repaso pendiente lo declara también", () => {
  const root = fakeRoot();
  Quiz.mount(root, { toast: () => {}, esc: (s) => String(s), reviewOposiciones: [] });
  root.click({ "data-quiz-mode": "oposiciones" });
  assert.match(root.innerHTML, /Repaso espaciado: no tienes preguntas pendientes/);
});

test("partida completa: fallar mete en el repaso, acertar la saca y se persiste", () => {
  const saved = [];
  const root = fakeRoot();
  Quiz.mount(root, {
    toast: () => {}, esc: (s) => String(s),
    reviewOposiciones: [{ id: "op42-1", fails: 1 }],
    onReviewOposiciones: (review) => { saved.push(review); }
  });
  root.click({ "data-quiz-mode": "oposiciones" });
  root.change("quizBlock", "medieval-oro");
  root.click({ "data-quiz-action": "start" });
  /* La primera pregunta es la fallada pendiente (tema 42). */
  assert.match(root.innerHTML, /Pregunta 1 de 10 · Tema 42 ·/);
  /* Se responde a propósito con una opción incorrecta: se busca la
     correcta en el banco y se elige otra. Las opciones se mezclan,
     así que se localiza el texto de la correcta en el HTML. */
  const q42 = OPOS.find((q) => q.id === "op42-1");
  const correctText = q42.options[q42.answer];
  const optionTexts = [...root.innerHTML.matchAll(/data-quiz-option="(\d)"[^>]*>([^<]*)<\/button>/g)]
    .map((m) => ({ index: Number(m[1]), text: m[2] }));
  assert.equal(optionTexts.length, 4);
  const wrong = optionTexts.find((o) => o.text !== correctText);
  root.click({ "data-quiz-option": String(wrong.index) });
  assert.match(root.innerHTML, /quiz-review-note/);
  assert.match(root.innerHTML, /queda en tu repaso/);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], [{ id: "op42-1", fails: 2 }]);
});

test("acertar una pregunta del repaso la saca de la lista y lo anuncia", () => {
  const saved = [];
  const root = fakeRoot();
  Quiz.mount(root, {
    toast: () => {}, esc: (s) => String(s),
    reviewOposiciones: [{ id: "op42-1", fails: 1 }],
    onReviewOposiciones: (review) => { saved.push(review); }
  });
  root.click({ "data-quiz-mode": "oposiciones" });
  root.change("quizBlock", "medieval-oro");
  root.click({ "data-quiz-action": "start" });
  const q42 = OPOS.find((q) => q.id === "op42-1");
  const correctText = q42.options[q42.answer];
  const optionTexts = [...root.innerHTML.matchAll(/data-quiz-option="(\d)"[^>]*>([^<]*)<\/button>/g)]
    .map((m) => ({ index: Number(m[1]), text: m[2] }));
  const right = optionTexts.find((o) => o.text === correctText);
  root.click({ "data-quiz-option": String(right.index) });
  assert.match(root.innerHTML, /La has sacado de tu repaso/);
  assert.deepEqual(saved[saved.length - 1], []);
});

test("el modo cultura general no toca el repaso de oposiciones", () => {
  const saved = [];
  const root = fakeRoot();
  Quiz.mount(root, {
    toast: () => {}, esc: (s) => String(s),
    reviewOposiciones: [{ id: "op42-1", fails: 1 }],
    onReviewOposiciones: (review) => { saved.push(review); }
  });
  root.click({ "data-quiz-action": "start" });
  root.click({ "data-quiz-option": "0" });
  assert.equal(saved.length, 0);
  assert.doesNotMatch(root.innerHTML, /quiz-review-note/);
});

test("el módulo sigue siendo local: sin red ni diálogos nativos, con clave de repaso", async () => {
  const src = await readFile(new URL("../quiz.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
  assert.match(src, /mi-dia-quiz-review-oposiciones/);
  assert.equal(Quiz._test.REVIEW_KEY_OPOSICIONES, "mi-dia-quiz-review-oposiciones");
});
