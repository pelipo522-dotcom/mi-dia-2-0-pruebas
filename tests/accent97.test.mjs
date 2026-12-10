/* Pruebas del módulo Color de acento a tu gusto (accent97.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   accent97.js es un script clásico, así que se carga con import
   dinámico después de preparar globalThis.window. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../accent97.js");
const Accent = globalThis.window.MiDiaAccent97;

test("expone el contrato de integración", () => {
  assert.equal(Accent.VERSION, 1);
  assert.equal(Accent.DEFAULT_ACCENT, "sage");
  assert.equal(typeof Accent.applyAccent, "function");
  assert.equal(typeof Accent.accentCssBlock, "function");
  assert.equal(typeof Accent.accentOptionsHtml, "function");
  assert.ok(Array.isArray(Accent.ACCENTS));
});

test("ACCENTS tiene los 4 colores de la app más ámbar y rosa, sin repetidos", () => {
  const ids = Accent.ACCENTS.map((a) => a.id);
  assert.deepEqual(ids, ["sage", "ocean", "lavender", "terracotta", "amber", "rose"]);
  assert.equal(new Set(ids).size, ids.length);
  Accent.ACCENTS.forEach((a) => {
    assert.equal(typeof a.label, "string");
    assert.ok(a.label.length > 0, "cada acento tiene etiqueta en español");
    assert.match(a.colors.light.accent, /^#[0-9a-f]{6}$/);
    assert.match(a.colors.light.accentDark, /^#[0-9a-f]{6}$/);
    assert.match(a.colors.dark.accent, /^#[0-9a-f]{6}$/);
    assert.match(a.colors.dark.accentDark, /^#[0-9a-f]{6}$/);
    assert.notEqual(a.colors.light.accent, a.colors.dark.accent, "claro y oscuro difieren en " + a.id);
  });
});

test("los 4 colores de la app conservan los valores que ya usa styles.css", () => {
  const byId = {};
  Accent.ACCENTS.forEach((a) => { byId[a.id] = a.colors; });
  assert.deepEqual(byId.sage, { light: { accent: "#718b72", accentDark: "#526d55" }, dark: { accent: "#8ca88b", accentDark: "#b5c9b0" } });
  assert.deepEqual(byId.ocean, { light: { accent: "#4d8195", accentDark: "#315f72" }, dark: { accent: "#79b2c7", accentDark: "#a8d1df" } });
  assert.deepEqual(byId.lavender, { light: { accent: "#8976a8", accentDark: "#66527f" }, dark: { accent: "#b09bd2", accentDark: "#d1c2eb" } });
  assert.deepEqual(byId.terracotta, { light: { accent: "#b66e53", accentDark: "#8d503c" }, dark: { accent: "#d28d70", accentDark: "#edb39c" } });
});

test("normalizeAccentId acepta los 6 y cae a salvia con valores no válidos", () => {
  assert.equal(Accent._test.normalizeAccentId("ocean"), "ocean");
  assert.equal(Accent._test.normalizeAccentId("amber"), "amber");
  assert.equal(Accent._test.normalizeAccentId("rose"), "rose");
  assert.equal(Accent._test.normalizeAccentId("inexistente"), "sage");
  assert.equal(Accent._test.normalizeAccentId(""), "sage");
  assert.equal(Accent._test.normalizeAccentId(null), "sage");
  assert.equal(Accent._test.normalizeAccentId(undefined), "sage");
  assert.equal(Accent._test.normalizeAccentId(42), "sage");
  assert.equal(Accent._test.isAccentId("lavender"), true);
  assert.equal(Accent._test.isAccentId("verde"), false);
});

test("applyAccent pone data-accent en <html> y en <body> y devuelve el id aplicado", () => {
  const calls = [];
  const stubEl = () => ({ setAttribute: (name, value) => { calls.push([name, value]); } });
  const htmlEl = stubEl();
  const bodyEl = stubEl();
  globalThis.document = { documentElement: htmlEl, body: bodyEl };
  try {
    assert.equal(Accent.applyAccent("rose"), "rose");
    assert.deepEqual(calls, [["data-accent", "rose"], ["data-accent", "rose"]]);
    calls.length = 0;
    assert.equal(Accent.applyAccent("amber"), "amber");
    assert.deepEqual(calls, [["data-accent", "amber"], ["data-accent", "amber"]]);
  } finally {
    delete globalThis.document;
  }
});

test("applyAccent con id no válido aplica salvia y sin document no rompe", () => {
  const calls = [];
  globalThis.document = {
    documentElement: { setAttribute: (n, v) => { calls.push(["html", n, v]); } },
    body: { setAttribute: (n, v) => { calls.push(["body", n, v]); } }
  };
  try {
    assert.equal(Accent.applyAccent("no-existe"), "sage");
    assert.deepEqual(calls, [["html", "data-accent", "sage"], ["body", "data-accent", "sage"]]);
  } finally {
    delete globalThis.document;
  }
  assert.equal(Accent.applyAccent("ocean"), "ocean");
});

test("accentCssBlock cubre los 6 acentos en claro y en oscuro", () => {
  const css = Accent.accentCssBlock();
  for (const a of Accent.ACCENTS) {
    assert.ok(css.includes('body[data-accent="' + a.id + '"]'), "regla clara de " + a.id);
    assert.ok(css.includes('body.dark[data-accent="' + a.id + '"]'), "regla oscura de " + a.id);
    assert.ok(css.includes("--accent:" + a.colors.light.accent), "valor claro de " + a.id);
    assert.ok(css.includes("--accent:" + a.colors.dark.accent), "valor oscuro de " + a.id);
    assert.ok(css.includes("--accent-dark:" + a.colors.light.accentDark), "accent-dark claro de " + a.id);
    assert.ok(css.includes("--accent-dark:" + a.colors.dark.accentDark), "accent-dark oscuro de " + a.id);
  }
  /* El bloque es CSS válido en estructura: cada regla abre y cierra llaves. */
  assert.equal((css.match(/{/g) || []).length, 12);
  assert.equal((css.match(/}/g) || []).length, 12);
});

test("accentCssBlock coincide con las reglas que ya existen en styles.css para los 4 colores", async () => {
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  for (const a of Accent.ACCENTS.slice(0, 4)) {
    assert.ok(css.includes('body[data-accent="' + a.id + '"]{--accent:' + a.colors.light.accent + ";--accent-dark:" + a.colors.light.accentDark + "}"), "styles.css ya tiene " + a.id + " en claro");
    assert.ok(css.includes('body.dark[data-accent="' + a.id + '"]{--accent:' + a.colors.dark.accent + ";--accent-dark:" + a.colors.dark.accentDark + "}"), "styles.css ya tiene " + a.id + " en oscuro");
  }
});

test("accentOptionsHtml genera las 6 opciones y marca la seleccionada", () => {
  const html = Accent.accentOptionsHtml("amber");
  assert.equal((html.match(/<option/g) || []).length, 6);
  assert.ok(html.includes('<option value="amber" selected>Ámbar</option>'));
  assert.ok(html.includes('<option value="sage">Verde salvia</option>'));
  assert.ok(html.includes('<option value="rose">Rosa</option>'));
  assert.equal((html.match(/ selected/g) || []).length, 1);
  const fallback = Accent.accentOptionsHtml("no-existe");
  assert.ok(fallback.includes('<option value="sage" selected>Verde salvia</option>'));
  assert.equal((fallback.match(/ selected/g) || []).length, 1);
});

test("el módulo es local: no usa fetch ni confirm()/prompt()/alert() nativos", async () => {
  const src = await readFile(new URL("../accent97.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
});
