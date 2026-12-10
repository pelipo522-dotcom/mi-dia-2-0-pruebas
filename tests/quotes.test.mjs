/* Pruebas de las frases motivadoras (quotes.js).
   Solo datos ficticios (las propias frases). quotes.js es un script
   clásico, así que se carga con import dinámico después de preparar
   globalThis.window, como en los demás módulos. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../quotes.js");
const Q = globalThis.window.MiDiaQuotes;
const source = await readFile(new URL("../quotes.js", import.meta.url), "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

test("expone window.MiDiaQuotes con VERSION 1, quotes y nextQuote", () => {
  assert.equal(typeof Q, "object");
  assert.equal(Q.VERSION, 1);
  assert.equal(Array.isArray(Q.quotes), true);
  assert.equal(typeof Q.nextQuote, "function");
});

test("hay exactamente 1000 frases", () => {
  assert.equal(Q.quotes.length, 1000);
});

test("todas las frases son únicas", () => {
  assert.equal(new Set(Q.quotes).size, 1000);
});

test("todas son strings no vacíos, de una sola línea y de máximo 140 caracteres", () => {
  for (const q of Q.quotes) {
    assert.equal(typeof q, "string");
    assert.ok(q.trim().length > 0, "Frase vacía");
    assert.ok(!q.includes("\n") && !q.includes("\r"), "Frase con salto de línea: " + q);
    assert.ok(q.length <= 140, "Frase de más de 140 caracteres (" + q.length + "): " + q);
  }
});

test("nextQuote recorre las 1000 sin repetir ninguna", () => {
  let state = null;
  const seen = new Set();
  const all = new Set(Q.quotes);
  for (let i = 0; i < 1000; i++) {
    const r = Q.nextQuote(state);
    assert.equal(typeof r.quote, "string");
    assert.ok(all.has(r.quote), "Frase fuera del conjunto: " + r.quote);
    assert.ok(!seen.has(r.quote), "Frase repetida en el ciclo: " + r.quote);
    seen.add(r.quote);
    state = r.state;
    assert.equal(state.pos, i + 1);
    assert.equal(state.order.length, 1000);
  }
  assert.equal(seen.size, 1000);
});

test("tras agotar las 1000, nextQuote empieza un ciclo nuevo con frases válidas", () => {
  let state = null;
  for (let i = 0; i < 1000; i++) state = Q.nextQuote(state).state;
  assert.equal(state.pos, 1000);
  const r = Q.nextQuote(state);
  assert.ok(Q.quotes.includes(r.quote), "Frase del nuevo ciclo fuera del conjunto");
  assert.equal(r.state.pos, 1);
  assert.equal(r.state.order.length, 1000);
  /* El nuevo ciclo también se puede recorrer entero sin repetir. */
  const seen = new Set([r.quote]);
  let st = r.state;
  for (let i = 1; i < 1000; i++) {
    const next = Q.nextQuote(st);
    assert.ok(!seen.has(next.quote), "Frase repetida en el segundo ciclo: " + next.quote);
    seen.add(next.quote);
    st = next.state;
  }
  assert.equal(seen.size, 1000);
});

test("nextQuote con estado inválido, incompleto o null crea un orden nuevo", () => {
  for (const bad of [null, undefined, {}, { order: [], pos: 0 }, { order: [1, 2], pos: 0 }, { order: [0, 0], pos: 0 }, "no es un estado", 42]) {
    const r = Q.nextQuote(bad);
    assert.ok(Q.quotes.includes(r.quote), "nextQuote(" + JSON.stringify(bad) + ") devolvió una frase inválida");
    assert.equal(r.state.order.length, 1000);
    assert.equal(r.state.pos, 1);
    assert.equal(new Set(r.state.order).size, 1000);
  }
});

test("nextQuote no modifica el estado que recibe", () => {
  const first = Q.nextQuote(null);
  const orderCopy = first.state.order.slice();
  const posCopy = first.state.pos;
  Q.nextQuote(first.state);
  assert.deepEqual(first.state.order, orderCopy);
  assert.equal(first.state.pos, posCopy);
});

test("el módulo es local: sin peticiones de red ni diálogos nativos, con nota LOPD", () => {
  assert.doesNotMatch(code, /fetch\s*\(/);
  assert.doesNotMatch(code, /XMLHttpRequest/);
  assert.doesNotMatch(code, /confirm\s*\(/);
  assert.doesNotMatch(code, /prompt\s*\(/);
  assert.doesNotMatch(code, /alert\s*\(/);
  assert.match(source, /LOPD/);
});
