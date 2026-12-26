/* test.156: Mejoras generales A — reorganización e Inicio.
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

const start = app.indexOf("/* REORG156-START"), end = app.indexOf("/* REORG156-END */");
assert.ok(start > 0 && end > start);
const ctx = {};
vm.runInNewContext(app.slice(start, end) +
  "\n;globalThis.f={greetingForHour,homeBlockOrderNormalize,homeBlocksHiddenNormalize,favoriteModulesNormalize,HOME_BLOCK_DEFS};", ctx);
const f = ctx.f;
const VALID = ["home","calendar","oposiciones","medicines","finance","health","diary"];

test("156 saludo según la hora", () => {
  assert.equal(f.greetingForHour(8), "Buenos días");
  assert.equal(f.greetingForHour(13), "Buenas tardes");
  assert.equal(f.greetingForHour(22), "Buenas noches");
  assert.equal(f.greetingForHour(3), "Buenas noches");
  assert.ok(app.includes("greetingForHour(now.getHours())"));
  assert.ok(app.includes("motivation-quote--big"), "frase del día grande");
  assert.ok(css.includes(".motivation-quote--big"));
});

test("156 bloques de Inicio: orden, ocultar y migración del orden antiguo", () => {
  assert.equal(JSON.stringify(f.homeBlockOrderNormalize(null, ["news","quote","photo","info"])),
    JSON.stringify(["favorites","quote","alerts","stats","agenda","tools","news","photo","info"]));
  assert.equal(JSON.stringify(f.homeBlockOrderNormalize(["news","favorites","inventado"], null).slice(0,2)),
    JSON.stringify(["news","favorites"]));
  assert.equal(f.homeBlockOrderNormalize(["news"], null).length, 9);
  assert.equal(JSON.stringify(f.homeBlocksHiddenNormalize(["news","x","news"])), JSON.stringify(["news"]));
  assert.equal(JSON.stringify(f.homeBlocksHiddenNormalize(null)), JSON.stringify([]));
  assert.ok(app.includes("data-home-block-toggle") && app.includes("data-home-block-move"));
  assert.ok(app.includes('data-action="reset-home-blocks"'));
  assert.ok(app.includes("Ocultar un bloque de Inicio no oculta ningún módulo"));
  for (const token of ["hideModule","hiddenModules","isModuleHidden"]) assert.ok(!app.includes(token), token);
});

test("156 favoritos: recientes por defecto, elección suya, tope 8", () => {
  assert.equal(JSON.stringify(f.favoriteModulesNormalize(null, ["health","diary"], VALID)),
    JSON.stringify(["health","diary"]));
  assert.equal(JSON.stringify(f.favoriteModulesNormalize(null, [], VALID)),
    JSON.stringify(["calendar","oposiciones","medicines","finance"]));
  assert.equal(JSON.stringify(f.favoriteModulesNormalize(["diary","home","x","diary"], ["health"], VALID)),
    JSON.stringify(["diary"]));
  assert.equal(JSON.stringify(f.favoriteModulesNormalize([], ["health"], VALID)), JSON.stringify([]));
  assert.ok(app.includes("favoriteModulesCard()") && app.includes("data-favorite-module"));
  assert.ok(app.includes("Elige solo 8 favoritos."));
});

test("156 grupos Salud/Casa/Dinero/Oposiciones/Ocio/Mis cosas, 44 módulos", () => {
  for (const g of ['{id:"oposiciones",name:"Oposiciones",emoji:"🎓"',
    '{id:"salud",name:"Salud",emoji:"🩺",className:"group-salud",modules:["medicines","health","habits","workouts"]}',
    '{id:"casa",name:"Casa",emoji:"🏠",className:"group-casa",modules:["house","plants","shopping","stored","warranties","storePrices"]}',
    '{id:"dinero",name:"Dinero",emoji:"💶",className:"group-dinero",modules:["finance","classes","shifts","attendance","shiftSwaps","lottery","reports"]}',
    '{id:"ocio",name:"Ocio",emoji:"🎉"',
    '{id:"things",name:"Mis cosas",emoji:"🎒"']) assert.ok(app.includes(g), g);
  assert.ok(app.indexOf('id:"oposiciones"') < app.indexOf('id:"salud"'), "Oposiciones primero");
  assert.ok(app.includes('if(g.id==="things")'), "Bóveda y Ajustes en Mis cosas");
  for (const c of [".group-salud",".group-casa",".group-dinero",".group-ocio"]) assert.ok(css.includes(c), c);
});

test("156 buscador global: apartados y registros de cualquier módulo, local", () => {
  assert.ok(app.includes("const moduleHits=") && app.includes("Apartado · "));
  assert.ok(app.includes("const extraCols="));
  for (const col of ["courses","mediaItems","tickets","wishlist","workouts","music","audiobooks","attendance","shiftSwaps","storePrices","storedItems","packingLists","homeMaintenance"])
    assert.ok(app.includes('["'+col+'"'), col);
  assert.ok(app.includes("nada sale del dispositivo"));
  assert.ok(app.includes("La bóveda y el interior de las cápsulas selladas no se buscan"));
  const block = app.slice(app.indexOf("function searchResults()"), app.indexOf("function searchPage()"));
  assert.ok(!block.includes("vault"), "la bóveda no entra en el buscador");
  assert.ok(!block.includes("c.body"), "el cuerpo de cápsulas selladas no se busca");
});

test("156 barra inferior a elegir con Módulos fijo", () => {
  assert.ok(app.includes('DEFAULT_BOTTOM_NAV=["home","calendar","advisor","finance"]'));
  assert.ok(app.includes("data-bottom-nav=") && app.includes('<small>Módulos</small>'));
});

test("156 actualización desde test.155 con datos ficticios: ajustes intactos", () => {
  // Instalación ficticia test.155: sin los campos nuevos, con sus
  // ajustes de barra inferior, widgets, orden antiguo y recientes.
  const oldSettings = { bottomNav:["home","oposiciones"], homeWidgets:{quote:true,photo:false,weather:true,saint:true,news:true},
    homeWidgetOrder:["news","photo","info","quote"], recentModules:["medicines","diary"] };
  assert.equal(JSON.stringify(f.homeBlockOrderNormalize(oldSettings.homeBlockOrder, oldSettings.homeWidgetOrder).slice(6)),
    JSON.stringify(["news","photo","info"]));
  assert.equal(JSON.stringify(f.favoriteModulesNormalize(oldSettings.favoriteModules, oldSettings.recentModules, VALID)),
    JSON.stringify(["medicines","diary"]));
  assert.ok(app.includes("favoriteModules:null,homeBlockOrder:null,homeBlocksHidden:[]"));
  assert.ok(app.includes("settings:{...defaults().settings,...(loaded.settings||{})"),
    "mergeLoadedData conserva los ajustes existentes");
  const block = app.slice(start, end);
  assert.ok(!block.includes("confirm(") && !block.includes("localStorage"));
});

test("156 versión, SW y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.156"'));
  assert.ok(index.includes("app.js?v=182") && index.includes("styles.css?v=70"));
  assert.ok(sw.includes('"mi-dia-2-0-v226"') && sw.includes('"./app.js?v=182"') && sw.includes('"./styles.css?v=70"'));
  assert.ok(preview.includes("Build: 2.0.0-test.156"));
  assert.ok(preview.includes("Service Worker actualizado a v226"));
});
