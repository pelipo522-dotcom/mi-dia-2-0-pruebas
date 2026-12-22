import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const quiz = fs.readFileSync(new URL("../quiz.js", import.meta.url), "utf8");
globalThis.window = globalThis;
eval(quiz);
const Quiz = globalThis.MiDiaQuiz;
test("piloto tema 1: 25 test y 10 desarrollo con modelo y puntos clave", () => {
  assert.equal(Quiz._test.PILOT_TEMA1_TEST.length, 25);
  assert.equal(Quiz._test.PILOT_TEMA1_DEV.length, 10);
  for (const q of Quiz._test.PILOT_TEMA1_TEST) {
    assert.equal(q.options.length, 4);
    assert.ok(q.answer >= 0 && q.answer < 4);
    assert.ok(q.explanation.length > 10);
  }
  for (const d of Quiz._test.PILOT_TEMA1_DEV) {
    assert.ok(d.model.length > 50);
    assert.ok(d.points.length >= 3);
  }
  const ids = new Set(Quiz._test.OPOS_QUESTIONS.map(q => q.id));
  assert.ok(ids.has("op1p-01") && ids.has("op1p-25"));
  assert.match(quiz, /Desarrollo corto · Tema 1 piloto/);
});
