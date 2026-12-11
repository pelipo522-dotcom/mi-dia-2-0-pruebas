/* Pruebas del módulo Color de acento a tu gusto (accent97.js).
   Solo datos ficticios. Las funciones puras se prueban directamente;
   accent97.js es un script clásico, así que se carga con import
   dinámico después de preparar globalThis.window.
   Paleta cálida test.102: ocho acentos, cálidos primero y terracota
   por defecto; los valores de los seis acentos anteriores no cambian. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../accent97.js");
const Accent = globalThis.window.MiDiaAccent97;

const EXPECTED_IDS = ["terracotta", "amber", "coral", "peach", "rose", "sage", "ocean", "lavender"];

test("expone el contrato de integración", () => {
  assert.equal(Accent.VERSION, 2);
  assert.equal(Accent.DEFAULT_ACCENT, "terracotta");
  assert.equal(typeof Accent.applyAccent, "function");
  assert.equal(typeof Accent.accentCssBlock, "function");
  assert.equal(typeof Accent.accentOptionsHtml, "function");
  assert.ok(Array.isArray(Accent.ACCENTS));
});

test("ACCENTS tiene los 8 colores, cálidos primero, sin repetidos", () => {
  const ids = Accent.ACCENTS.map((a) => a.id);
  assert.deepEqual(ids, EXPECTED_IDS);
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

test("coral y melocotón, los dos acentos nuevos, tienen sus valores exactos", () => {
  const byId = {};
  Accent.ACCENTS.forEach((a) => { byId[a.id] = a.colors; });
  assert.deepEqual(byId.coral, { light: { accent: "#bf3f5c", accentDark: "#a83a50" }, dark: { accent: "#ff8ba0", accentDark: "#ffb3c2" } });
  assert.deepEqual(byId.peach, { light: { accent: "#a85c22", accentDark: "#8a4c1d" }, dark: { accent: "#e8a56a", accentDark: "#f6c491" } });
  assert.deepEqual(byId.amber, { light: { accent: "#b57a12", accentDark: "#7d5510" }, dark: { accent: "#e0a83c", accentDark: "#f2c56d" } });
  assert.deepEqual(byId.rose, { light: { accent: "#c0507a", accentDark: "#8f3a5a" }, dark: { accent: "#e08aa8", accentDark: "#f2b3c8" } });
});

test("normalizeAccentId acepta los 8 y cae a terracota con valores no válidos", () => {
  for (const id of EXPECTED_IDS) {
    assert.equal(Accent._test.normalizeAccentId(id), id, "debe aceptar " + id);
  }
  assert.equal(Accent._test.normalizeAccentId("inexistente"), "terracotta");
  assert.equal(Accent._test.normalizeAccentId(""), "terracotta");
  assert.equal(Accent._test.normalizeAccentId(null), "terracotta");
  assert.equal(Accent._test.normalizeAccentId(undefined), "terracotta");
  assert.equal(Accent._test.normalizeAccentId(42), "terracotta");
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

test("applyAccent con id no válido aplica terracota y sin document no rompe", () => {
  const calls = [];
  globalThis.document = {
    documentElement: { setAttribute: (n, v) => { calls.push(["html", n, v]); } },
    body: { setAttribute: (n, v) => { calls.push(["body", n, v]); } }
  };
  try {
    assert.equal(Accent.applyAccent("no-existe"), "terracotta");
    assert.deepEqual(calls, [["html", "data-accent", "terracotta"], ["body", "data-accent", "terracotta"]]);
  } finally {
    delete globalThis.document;
  }
  assert.equal(Accent.applyAccent("ocean"), "ocean");
});

test("accentCssBlock cubre los 8 acentos en claro y en oscuro", () => {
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
  assert.equal((css.match(/{/g) || []).length, 16);
  assert.equal((css.match(/}/g) || []).length, 16);
});

test("accentCssBlock coincide con las reglas que ya existen en styles.css para los 8 colores", async () => {
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  for (const a of Accent.ACCENTS) {
    assert.ok(css.includes('body[data-accent="' + a.id + '"]{--accent:' + a.colors.light.accent + ";--accent-dark:" + a.colors.light.accentDark + "}"), "styles.css ya tiene " + a.id + " en claro");
    assert.ok(css.includes('body.dark[data-accent="' + a.id + '"]{--accent:' + a.colors.dark.accent + ";--accent-dark:" + a.colors.dark.accentDark + "}"), "styles.css ya tiene " + a.id + " en oscuro");
  }
});

test("accentOptionsHtml genera las 8 opciones y marca la seleccionada", () => {
  const html = Accent.accentOptionsHtml("amber");
  assert.equal((html.match(/<option/g) || []).length, 8);
  assert.ok(html.includes('<option value="amber" selected>Ámbar</option>'));
  assert.ok(html.includes('<option value="terracotta">Terracota</option>'));
  assert.ok(html.includes('<option value="coral">Coral</option>'));
  assert.ok(html.includes('<option value="peach">Melocotón</option>'));
  assert.ok(html.includes('<option value="sage">Verde salvia</option>'));
  assert.ok(html.includes('<option value="rose">Rosa</option>'));
  assert.equal((html.match(/ selected/g) || []).length, 1);
  const fallback = Accent.accentOptionsHtml("no-existe");
  assert.ok(fallback.includes('<option value="terracotta" selected>Terracota</option>'));
  assert.equal((fallback.match(/ selected/g) || []).length, 1);
});

test("los 8 acentos tienen contraste suficiente en claro y en oscuro (WCAG)", () => {
  /* Luminancia relativa y contraste WCAG 2.1. Los botones principales
     usan --accent-dark con texto blanco en claro, y los acentos oscuros
     van sobre la superficie oscura cálida (#241d18); el acento claro
     sobre blanco es fondo de botón, así que basta 3,5:1. */
  const luminance = (hex) => {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const contrast = (a, b) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  for (const a of Accent.ACCENTS) {
    assert.ok(contrast(a.colors.light.accentDark, "#ffffff") >= 4.5,
      "accent-dark claro de " + a.id + " sobre blanco debe superar 4,5:1, es " + contrast(a.colors.light.accentDark, "#ffffff").toFixed(2) + ":1");
    assert.ok(contrast(a.colors.light.accent, "#ffffff") >= 3.5,
      "acento claro de " + a.id + " sobre blanco debe superar 3,5:1, es " + contrast(a.colors.light.accent, "#ffffff").toFixed(2) + ":1");
    assert.ok(contrast(a.colors.dark.accent, "#241d18") >= 4.5,
      "acento oscuro de " + a.id + " sobre #241d18 debe superar 4,5:1, es " + contrast(a.colors.dark.accent, "#241d18").toFixed(2) + ":1");
    assert.ok(contrast(a.colors.dark.accentDark, "#241d18") >= 4.5,
      "accent-dark oscuro de " + a.id + " sobre #241d18 debe superar 4,5:1, es " + contrast(a.colors.dark.accentDark, "#241d18").toFixed(2) + ":1");
  }
  /* El valor de referencia de terracota, el acento por defecto. */
  assert.ok(contrast("#8d503c", "#ffffff") >= 6, "terracota accent-dark claro sobre blanco");
});

test("app.js es coherente con la paleta: terracota por defecto en los tres fallbacks", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  /* Ajustes por defecto de una instalación nueva. */
  assert.match(app, /accentColor:"terracotta"/);
  /* Reserva si MiDiaAccent97 no carga: los 8 acentos en orden, defecto terracota. */
  assert.match(app, /const allowed=\["terracotta","amber","coral","peach","rose","sage","ocean","lavender"\]/);
  assert.match(app, /allowed\.includes\(data\.settings\.accentColor\)\?data\.settings\.accentColor:"terracotta"/);
  /* Selector de reserva en Mi espacio: las 8 opciones, cálidos primero. */
  for (const id of EXPECTED_IDS) {
    assert.ok(app.includes('<option value="' + id + '"'), "el selector de reserva debe ofrecer " + id);
  }
  assert.ok(app.indexOf('<option value="terracotta"') < app.indexOf('<option value="sage"'), "terracota va antes que salvia en el selector de reserva");
  /* Al guardar el perfil sin selector, el valor es terracota, no salvia. */
  assert.match(app, /getElementById\("profileAccent"\)\?\.value\|\|"terracotta"/);
});

test("el módulo es local: no usa fetch ni confirm()/prompt()/alert() nativos", async () => {
  const src = await readFile(new URL("../accent97.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /window\.confirm\s*\(/);
  assert.doesNotMatch(src, /\bprompt\s*\(/);
  assert.doesNotMatch(src, /\balert\s*\(/);
  assert.match(src, /LOPD/);
});
