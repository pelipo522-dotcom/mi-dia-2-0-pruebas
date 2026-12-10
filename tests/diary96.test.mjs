import test from "node:test";
import assert from "node:assert/strict";

// diary96.js es un script clásico (IIFE) que expone window.MiDiaDiary96.
globalThis.window = globalThis.window || {};
await import("../diary96.js");
const { MiDiaDiary96 } = globalThis.window;

test("expone VERSION y las funciones puras, y el objeto está congelado", () => {
  assert.equal(MiDiaDiary96.VERSION, 1);
  assert.equal(typeof MiDiaDiary96.questionOfDay, "function");
  assert.equal(typeof MiDiaDiary96.dailyQuestionCardHtml, "function");
  assert.equal(typeof MiDiaDiary96.dailyQuestionHomeCard, "function");
  assert.ok(Object.isFrozen(MiDiaDiary96));
  assert.ok(Object.isFrozen(MiDiaDiary96.questions));
});

test("hay al menos 60 preguntas, todas distintas y no vacías", () => {
  const qs = MiDiaDiary96.questions;
  assert.ok(qs.length >= 60, "se esperaban al menos 60 preguntas, hay " + qs.length);
  assert.equal(qs.length, 90);
  assert.equal(new Set(qs).size, qs.length, "hay preguntas repetidas");
  for (const q of qs) {
    assert.equal(typeof q, "string");
    assert.ok(q.trim().length > 10, "pregunta demasiado corta o vacía: " + JSON.stringify(q));
    assert.match(q, /\?$/, "cada pregunta debe terminar en interrogación: " + JSON.stringify(q));
  }
});

test("la misma fecha siempre da la misma pregunta", () => {
  assert.equal(MiDiaDiary96.questionOfDay("2026-12-10"), MiDiaDiary96.questionOfDay("2026-12-10"));
  assert.equal(MiDiaDiary96.questionOfDay("2026-12-10T08:30:00"), MiDiaDiary96.questionOfDay("2026-12-10"));
  assert.equal(MiDiaDiary96.questionOfDay("2027-03-05"), MiDiaDiary96.questionOfDay("2027-03-05"));
});

test("días distintos dan preguntas distintas y el ciclo no repite en 90 días", () => {
  const seen = new Set();
  const start = Date.UTC(2026, 11, 10);
  for (let i = 0; i < 90; i++) {
    const d = new Date(start + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const q = MiDiaDiary96.questionOfDay(iso);
    assert.ok(!seen.has(q), "la pregunta se repite antes de completar el ciclo, día " + iso);
    seen.add(q);
  }
  assert.equal(seen.size, 90);
  // Al día 91 vuelve la primera pregunta del ciclo (rotación completa).
  const first = MiDiaDiary96.questionOfDay("2026-12-10");
  assert.equal(MiDiaDiary96.questionOfDay("2027-03-10"), first);
});

test("la misma fecha del calendario en años distintos no cae siempre en la misma pregunta", () => {
  // Con día del año caería igual cada año; con días desde 1970 no.
  assert.notEqual(MiDiaDiary96.questionOfDay("2026-12-10"), MiDiaDiary96.questionOfDay("2027-12-10"));
});

test("una fecha no válida usa la pregunta de hoy en vez de fallar", () => {
  const today = new Date();
  const todayIso = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  assert.equal(MiDiaDiary96.questionOfDay("no-es-una-fecha"), MiDiaDiary96.questionOfDay(todayIso));
  assert.equal(MiDiaDiary96.questionOfDay("2026-02-30"), MiDiaDiary96.questionOfDay(todayIso));
  assert.equal(MiDiaDiary96.questionOfDay(""), MiDiaDiary96.questionOfDay(todayIso));
  assert.equal(MiDiaDiary96.questionOfDay(undefined), MiDiaDiary96.questionOfDay(todayIso));
});

test("dailyQuestionCardHtml muestra la pregunta y el botón de escribir", () => {
  const q = MiDiaDiary96.questionOfDay("2026-12-10");
  const html = MiDiaDiary96.dailyQuestionCardHtml(q);
  assert.match(html, /Pregunta del día/);
  assert.ok(html.includes(q), "la tarjeta debe contener la pregunta tal cual");
  assert.match(html, /data-new="entries"/);
  assert.match(html, /Escribir en el diario/);
});

test("dailyQuestionCardHtml sin pregunta calcula la del día", () => {
  const html = MiDiaDiary96.dailyQuestionCardHtml("", "2026-12-10");
  assert.ok(html.includes(MiDiaDiary96.questionOfDay("2026-12-10")));
  const html2 = MiDiaDiary96.dailyQuestionCardHtml(null);
  assert.ok(html2.includes(MiDiaDiary96.questionOfDay()));
});

test("dailyQuestionHomeCard devuelve la tarjeta de la fecha indicada", () => {
  const html = MiDiaDiary96.dailyQuestionHomeCard("2026-12-10");
  assert.ok(html.includes(MiDiaDiary96.questionOfDay("2026-12-10")));
  assert.match(html, /daily-question-card/);
});

test("la tarjeta escapa la pregunta para no inyectar HTML", () => {
  const html = MiDiaDiary96.dailyQuestionCardHtml("<script>alert(1)</script>");
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
});
