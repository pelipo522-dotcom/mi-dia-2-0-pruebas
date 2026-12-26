/* test.157: Mejoras generales B — estilo y accesibilidad.
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");

const start = app.indexOf("/* ESTILO157-START"), end = app.indexOf("/* ESTILO157-END */");
assert.ok(start > 0 && end > start);
const ctx = {};
vm.runInNewContext(app.slice(start, end) +
  "\n;globalThis.f={COLOR_THEMES,MODULE_ICON_SET,TEXT_SCALES,normalizeColorTheme,parseTimeToMinutes,isNightAt,textScaleNormalize,moduleIconsNormalize,iconForModule,animationsAllowed,vibrationSupported,swipeBackDecision,doubleTapDecision};", ctx);
const f = ctx.f;

function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a, b) {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test("157 temas nuevos además del clásico, cálidos y con contraste", () => {
  assert.equal(JSON.stringify(f.COLOR_THEMES.map((t) => t[0])),
    JSON.stringify(["clasico", "oscuro-total", "papel", "bosque", "atardecer"]));
  assert.equal(f.normalizeColorTheme("papel"), "papel");
  assert.equal(f.normalizeColorTheme("inventado"), "clasico");
  assert.equal(f.normalizeColorTheme(undefined), "clasico");
  // Paletas declaradas en CSS: texto, atenuado y referencia >= 4.5:1
  const palettes = {
    papel: ["#fffaf0", "#3a2e1e", "#66543c", "#9a3d16"],
    "papel oscuro": ["#382c20", "#f5ead6", "#cdb894", "#f2b27d"],
    bosque: ["#fbfdf8", "#22371f", "#47603f", "#8a3b12"],
    "bosque oscuro": ["#203126", "#e8f2e2", "#aec6a4", "#f2b27d"],
    atardecer: ["#fffaf4", "#47251c", "#7a4a38", "#a83a12"],
    "atardecer oscuro": ["#3a232c", "#fbeadd", "#dfb49c", "#ffb37d"],
    "oscuro total": ["#101010", "#f5f2ec", "#c9c2b4", "#ffb37d"],
  };
  for (const [name, [surface, text, muted, ref]] of Object.entries(palettes)) {
    for (const hex of [surface, text, muted, ref]) assert.ok(css.includes(hex), name + " " + hex);
    assert.ok(contrast(text, surface) >= 4.5, name + " texto");
    assert.ok(contrast(muted, surface) >= 4.5, name + " atenuado");
    assert.ok(contrast(ref, surface) >= 4.5, name + " referencia oposiciones");
  }
  for (const sel of ['body[data-color-theme="papel"]', 'body.dark[data-color-theme="papel"]',
    'body[data-color-theme="bosque"]', 'body.dark[data-color-theme="bosque"]',
    'body[data-color-theme="atardecer"]', 'body.dark[data-color-theme="atardecer"]',
    'body[data-color-theme="oscuro-total"]']) assert.ok(css.includes(sel), sel);
  assert.ok(css.includes("body[data-color-theme] .ref-cita"), "referencias legibles por tema");
  assert.ok(app.includes('normalizeColorTheme(data.settings.colorTheme)==="oscuro-total")return true'),
    "oscuro total siempre oscuro");
  assert.ok(app.includes("🎨 Estilo y accesibilidad"));
});

test("157 modo noche automático por hora, manual siempre posible", () => {
  assert.equal(f.isNightAt(23 * 60, "22:00", "07:00"), true);
  assert.equal(f.isNightAt(3 * 60, "22:00", "07:00"), true);
  assert.equal(f.isNightAt(12 * 60, "22:00", "07:00"), false);
  assert.equal(f.isNightAt(22 * 60, "22:00", "07:00"), true);
  assert.equal(f.isNightAt(7 * 60, "22:00", "07:00"), false);
  assert.equal(f.isNightAt(23 * 60, "basura", "07:00"), true, "hora inválida cae al defecto");
  assert.equal(f.isNightAt(12 * 60, "08:00", "08:00"), false, "inicio=fin no es noche eterna");
  assert.equal(f.parseTimeToMinutes("24:00", null), null);
  assert.ok(app.includes('value="noche-auto"') && app.includes("🌙 Noche automática según la hora"));
  assert.ok(app.includes('id="nightStartInput"') && app.includes('id="nightEndInput"'));
  assert.ok(app.includes('value="light"') && app.includes('value="dark"'), "manual sigue");
  assert.ok(app.includes("El manual siempre manda"));
});

test("157 letra fina 100-140, migración Normal/Grande, inputs 16px", () => {
  assert.equal(JSON.stringify(f.TEXT_SCALES), JSON.stringify([100, 110, 120, 130, 140]));
  assert.equal(f.textScaleNormalize(110, "normal"), 110);
  assert.equal(f.textScaleNormalize(null, "large"), 120, "Grande antiguo = 120%");
  assert.equal(f.textScaleNormalize(null, "normal"), 100);
  assert.equal(f.textScaleNormalize(90, "normal"), 100, "nunca por debajo del 100%");
  assert.equal(f.textScaleNormalize(200, "large"), 120);
  const sizes = [...css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...sizes) >= 11, "ningún texto CSS por debajo de 11px");
  assert.ok(css.includes("input,select,textarea{font-size:16px!important}"));
  assert.ok(css.includes('html[data-text-scale="110"] body{zoom:1.1}'));
  assert.ok(app.includes('id="textSizeSelect"') && app.includes("Tamaño del texto (letra fina)"));
  assert.ok(app.includes('data-action="toggle-large-text"'), "letra grande de un toque en Inicio");
  assert.ok(app.includes("🔠 Letra grande:"));
});

test("157 iconos por apartado: set propio, saneado y restablecer", () => {
  assert.ok(f.MODULE_ICON_SET.length >= 40);
  const clean = f.moduleIconsNormalize(
    { calendar: "🔥", finance: "💼", inventado: "🔥", diary: "<script>" },
    ["calendar", "finance", "diary"]);
  assert.equal(JSON.stringify(clean), JSON.stringify({ calendar: "🔥", finance: "💼" }));
  assert.equal(f.iconForModule({ id: "calendar", icon: "📅" }, clean), "🔥");
  assert.equal(f.iconForModule({ id: "diary", icon: "📓" }, clean), "📓");
  assert.equal(f.iconForModule({ id: "diary", icon: "📓" }, { diary: "x" }), "📓");
  assert.ok(!app.includes("m.icon"), "todo pasa por moduleIcon(m)");
  assert.ok(app.includes("function moduleIcon(m)"));
  assert.ok(app.includes('data-action="reset-module-icon"'));
  assert.ok(app.includes('data-action="reset-all-module-icons"'));
  assert.ok(app.includes("data-icon-choice") && app.includes('id="iconModuleSelect"'));
  assert.ok(css.includes(".icon-picker-btn{width:48px;height:48px"), "targets >=44px");
});

test("157 animaciones desactivables y reduced-motion", () => {
  assert.equal(f.animationsAllowed(true, false), true);
  assert.equal(f.animationsAllowed(false, false), false);
  assert.equal(f.animationsAllowed(true, true), false, "reduced-motion manda");
  assert.equal(f.animationsAllowed(undefined, false), true);
  assert.ok(css.includes("@keyframes view-enter"));
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(app.includes('data-style-toggle="animationsEnabled"') || app.includes('"animationsEnabled"'));
  assert.ok(app.includes("view-enter") && app.includes("screenChanged"));
});

test("157 sonidos locales apagados por defecto y vibración declarada", () => {
  assert.ok(app.includes("soundsEnabled:false"), "apagados por defecto");
  assert.ok(app.includes("AudioContext") && app.includes("playCompleteSound()"));
  assert.ok(app.includes("sin archivos externos"));
  assert.equal(f.vibrationSupported({ vibrate() {} }), true);
  assert.equal(f.vibrationSupported({}), false);
  assert.equal(f.vibrationSupported(null), false);
  assert.ok(app.includes("navigator.vibrate no existe"), "límite iOS declarado");
  assert.ok(app.includes("MutationObserver") && app.includes("¡Correcto"),
    "vibración al acertar en quiz/juegos sin tocar quiz.js/games.js");
  assert.ok(app.includes("vibrateCorrect()"));
});

test("157 gestos seguros: borde para volver, doble toque para añadir", () => {
  const base = { enabled: true, modalOpen: false, active: "calendar",
    startX: 10, startY: 300, endX: 120, endY: 320, durationMs: 300 };
  assert.equal(f.swipeBackDecision(base), true);
  assert.equal(f.swipeBackDecision({ ...base, startX: 200, endX: 320 }), false, "solo desde el borde");
  assert.equal(f.swipeBackDecision({ ...base, endY: 500 }), false, "no roba scroll vertical");
  assert.equal(f.swipeBackDecision({ ...base, active: "home" }), false);
  assert.equal(f.swipeBackDecision({ ...base, active: "vault" }), false);
  assert.equal(f.swipeBackDecision({ ...base, modalOpen: true }), false);
  assert.equal(f.swipeBackDecision({ ...base, enabled: false }), false);
  assert.equal(f.doubleTapDecision({ enabled: true, modalOpen: false, interactive: false, gapMs: 200, distance: 10 }), true);
  assert.equal(f.doubleTapDecision({ enabled: true, modalOpen: false, interactive: true, gapMs: 200, distance: 10 }), false,
    "no sobre botones/enlaces");
  assert.ok(app.includes("← Volver") && app.includes("botón alternativo"));
  assert.ok(app.includes('"gesturesEnabled"'));
});

test("157 actualización desde test.156 con datos ficticios: ajustes intactos", () => {
  // Instalación ficticia test.156: sin campos nuevos, Grande y tema oscuro.
  const old = { theme: "dark", textSize: "large", accentColor: "amber",
    bottomNav: ["home", "calendar"], favoriteModules: ["diary"] };
  assert.equal(f.normalizeColorTheme(old.colorTheme), "clasico");
  assert.equal(f.textScaleNormalize(old.textScale, old.textSize), 120);
  assert.equal(JSON.stringify(f.moduleIconsNormalize(old.moduleIcons, ["diary"])), "{}");
  assert.ok(app.includes("colorTheme:\"clasico\",nightStart:\"22:00\",nightEnd:\"07:00\",moduleIcons:{},animationsEnabled:true,soundsEnabled:false,vibrationEnabled:true,gesturesEnabled:true"),
    "defectos nuevos en ajustes cifrados");
  assert.ok(app.includes("settings:{...defaults().settings,...(loaded.settings||{})"),
    "mergeLoadedData conserva los ajustes existentes");
  const block = app.slice(start, end);
  assert.ok(!block.includes("confirm(") && !block.includes("localStorage"));
  assert.ok(!/window\.confirm\s*\(/.test(app), "nunca confirm() nativo");
});

test("157 versión, SW y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.157"'));
  assert.ok(index.includes("app.js?v=183") && index.includes("styles.css?v=71"));
  assert.ok(sw.includes('"mi-dia-2-0-v227"') && sw.includes('"./app.js?v=183"') && sw.includes('"./styles.css?v=71"'));
  assert.ok(preview.includes("Build: 2.0.0-test.157"));
  assert.ok(preview.includes("Service Worker actualizado a v227"));
});
