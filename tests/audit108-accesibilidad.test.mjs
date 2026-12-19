/* Auditoría 4 (accesibilidad, test.108): texto mínimo legible de 11 px,
   inputs de Dietas a 16 px (sin autozoom de iOS), selectores de filtro
   de 44 px con fondo de tema, estrellas de 44 px, enlaces en línea
   tocables y pista de scroll en tablas anchas. Solo lectura de fuentes,
   sin red y sin datos. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const mediaSrc = await readFile(new URL("../media.js", import.meta.url), "utf8");
const musicSrc = await readFile(new URL("../music.js", import.meta.url), "utf8");
const homeSrc = await readFile(new URL("../home.js", import.meta.url), "utf8");

/* Bloques de regla cuyo selector contiene el texto buscado. */
function rulesContaining(fragment) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes(fragment)) out.push({ selector: m[1].trim(), body: m[2] });
  }
  return out;
}
function someRule(fragment, pattern) {
  return rulesContaining(fragment).some((r) => pattern.test(r.body));
}

test("E4: ningún font-size de interfaz por debajo de 11 px", () => {
  /* Excepciones justificadas: ninguna. Ni siquiera insignias: el texto
     del mapa de Gasolineras es SVG en gas.js (unidades de viewBox, no
     px de CSS) y queda fuera de esta hoja. */
  const exceptions = [];
  const small = [];
  for (const m of css.matchAll(/font-size:\s*([0-9]+(?:\.[0-9]+)?)px/g)) {
    if (Number(m[1]) < 11) small.push(m[0]);
  }
  for (const m of css.matchAll(/font-size:\s*([0-9]*\.[0-9]+)rem/g)) {
    if (Number(m[1]) * 16 < 11) small.push(m[0]);
  }
  assert.deepEqual(small, exceptions, "font-size < 11px: " + small.join(", "));
});

test("E4: barra inferior a 11 px y 12 px en texto grande", () => {
  const nav = rulesContaining(".mobile-nav .nav-link small");
  assert.ok(nav.length >= 3, "deben existir las reglas de etiqueta de la barra");
  for (const r of nav) {
    const m = r.body.match(/font-size:\s*([0-9.]+)px/);
    if (m) assert.ok(Number(m[1]) >= 11, r.selector + " -> " + m[1] + "px");
  }
  const large = nav.filter((r) => r.selector.includes('data-text-size="large"'));
  assert.ok(large.some((r) => /font-size:12px/.test(r.body)),
    "en texto grande la etiqueta debe escalar a 12px");
});

test("E4: texto grande sigue escalando sobre el nuevo mínimo", () => {
  for (const sel of [".news-tag", ".calendar-day small", ".module-card small"]) {
    const large = rulesContaining(sel).filter(
      (r) => r.selector.includes('data-text-size="large"'));
    assert.ok(large.length, sel + " sin regla de texto grande");
    for (const r of large) {
      const m = r.body.match(/font-size:\s*([0-9.]+)px/);
      if (m) assert.ok(Number(m[1]) > 11, sel + " grande -> " + m[1] + "px");
    }
  }
});

test("E1: inputs de Dietas a la compra a 16 px con 44 px de alto", () => {
  const rule = rulesContaining(".diet-shop-title,.diet-shop-qty")
    .find((r) => r.body.includes("font-size"));
  assert.ok(rule, "falta la regla de inputs de Dietas");
  assert.match(rule.body, /font-size:16px/);
  assert.match(rule.body, /min-height:44px/);
});

test("E2: selectores de filtro de 44 px y fondo de tema", () => {
  assert.ok(someRule(".filter-select", /min-height:44px/), ".filter-select 44px");
  assert.ok(someRule(".filter-select", /background:var\(--surface2\)/),
    ".filter-select con fondo de tema (sin pastilla blanca en oscuro)");
  assert.ok(someRule(".filter-select", /font-size:16px/), ".filter-select 16px");
  assert.ok(someRule(".card .toolbar>select:not([class])", /min-height:44px/),
    "regla genérica para selectores sin clase en tarjetas");
  for (const [src, ids] of [
    [mediaSrc, ["mediaFilterKind", "mediaFilterStatus"]],
    [musicSrc, ["musicFilterKind", "musicFilterStatus"]],
    [homeSrc, ["homeRoomFilter", "homeHasFilter"]],
  ]) {
    for (const id of ids) {
      assert.ok(src.includes('class=\\"filter-select\\" id=\\"' + id + '\\"'),
        id + " debe llevar class filter-select");
    }
  }
});

test("E2: selector de voz y botón Día del Asesor llegan a 44 px", () => {
  assert.ok(someRule(".advisor-voice-option select", /min-height:44px/));
  assert.ok(someRule(".advisor-summary-tabs .btn", /min-width:44px/));
  assert.ok(someRule(".advisor-summary-tabs .btn", /min-height:44px/));
});

test("P2: estrellas de valoración de 44x44 px en Cine y Música", () => {
  assert.ok(someRule(".star-btn", /min-width:44px/));
  assert.ok(someRule(".star-btn", /min-height:44px/));
  assert.ok(mediaSrc.includes('btn star-btn'), "media.js usa star-btn");
  assert.ok(musicSrc.includes('btn star-btn'), "music.js usa star-btn");
  assert.ok(mediaSrc.includes("toolbar star-row"), "media.js usa star-row");
  assert.ok(musicSrc.includes("toolbar star-row"), "music.js usa star-row");
});

test("E5: enlaces en línea pequeños con objetivo de 44 px de alto", () => {
  for (const sel of [".sports-news-sources a", ".sports-news-link",
                     ".card p>a:not([class])"]) {
    assert.ok(someRule(sel, /min-height:44px/), sel + " min-height:44px");
    assert.ok(someRule(sel, /display:inline-flex/), sel + " inline-flex");
  }
  assert.ok(someRule(".sports-news-sources a", /min-width:44px/),
    "fuentes tipo «AS» también con 44px de ancho");
});

test("P4: tablas anchas con pista de scroll horizontal", () => {
  assert.ok(css.includes('content:"Desliza para ver más ›"'),
    "texto pista de scroll");
  assert.ok(someRule(".clases-inf-table-wrap", /overflow-x:auto/));
  assert.ok(someRule(".clases-inf-table-wrap",
    /background-attachment:local,local,scroll,scroll/),
    "sombra lateral solo hacia el lado desplazable");
});
