/* Pruebas de la línea D2 (nombres, directorio y UI) de test.103.
   Hallazgos: B-13 (botón «Nueva comida»), B-26 (36 tarjetas en el
   directorio), B-27 (nombres de descarga mi-todo-*), B-29 (barra
   inferior móvil ≥ 44 px), B-30 (ventana de 7 días por calendario
   local en shoppingPage) y B-36 (error de gasolineras en español).
   Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const reminders = await readFile(new URL("../reminders.js", import.meta.url), "utf8");
const financeSrc = await readFile(new URL("../finance96.js", import.meta.url), "utf8");
const yearSrc = await readFile(new URL("../year.js", import.meta.url), "utf8");
const gasSrc = await readFile(new URL("../gas.js", import.meta.url), "utf8");

globalThis.window = globalThis.window || {};
await import("../gas.js");
await import("../finance96.js");
const G = globalThis.window.MiDiaGas;
const { MiDiaFinance96 } = globalThis.window;

/* La función de una línea: desde su definición hasta la siguiente. */
function fnLine(src, name) {
  const i = src.indexOf("function " + name + "(");
  assert.ok(i >= 0, "No se encontró " + name);
  return src.slice(i, src.indexOf("\nfunction ", i + 1) === -1 ? undefined : src.indexOf("\nfunction ", i + 1));
}

/* ---------- B-13 · botón «Nueva comida» en Plan de comidas ---------- */
test("B-13 el Plan de comidas tiene su botón «Nueva comida» en la cabecera", () => {
  const shopping = fnLine(app, "shoppingPage");
  assert.match(
    shopping,
    /<div class="section-head"><div><h3>Plan de comidas<\/h3><\/div>'\+addBtn\("meals","Nueva comida"\)/,
    "La tarjeta «Plan de comidas» debe llevar addBtn(\"meals\",\"Nueva comida\") como el resto de listas"
  );
});

/* ---------- B-26 · el directorio cuenta las 36 tarjetas ---------- */
test("B-26 el directorio dice 36: 34 módulos de los grupos + Bóveda y Ajustes", () => {
  const groups = [...app.matchAll(/\{id:"\w+",name:"[^"]*",emoji:"[^"]*",className:"[^"]*",modules:\[([^\]]*)\]\}/g)];
  assert.equal(groups.length, 5, "Deben seguir existiendo 5 grupos");
  const assigned = groups.flatMap((g) => g[1].split(",").map((s) => s.trim()).filter(Boolean));
  assert.equal(assigned.length, 34, "Los grupos asignan 34 módulos");
  assert.match(app, /const totalCards=MODULE_GROUPS\.reduce\(\(n,g\)=>n\+g\.modules\.length,0\)\+2;/);
  assert.match(app, /<span class="pill">'\+totalCards\+' módulos disponibles<\/span>/);
  assert.doesNotMatch(app, /\(modules\.length-1\)\+' módulos disponibles/);
  /* La píldora del grupo Herramientas sigue contando sus 2 tarjetas extra. */
  assert.match(app, /if\(g\.id==="tools"\)\{/);
  assert.match(app, /total\+=2;/);
});

/* ---------- B-27 · nombres de descarga con prefijo mi-todo- ---------- */
test("B-27 ningún archivo descargado conserva el prefijo mi-dia-", () => {
  const oldNames = [
    "mi-dia-boveda-privada-",
    "mi-dia-copia-cifrada-",
    "mi-dia-calendario.ics",
    "mi-dia-respaldo-previo-",
    "mi-dia-gastos-",
    "mi-dia-tu-ano-",
  ];
  for (const src of [app, reminders, financeSrc, yearSrc]) {
    for (const name of oldNames) assert.ok(!src.includes(name), "Queda el nombre antiguo «" + name + "»");
  }
  assert.ok(app.includes('mi-todo-boveda-privada-"'), "Bóveda");
  assert.ok(app.includes('mi-todo-copia-cifrada-"'), "Copia cifrada (descarga, diálogo y Asesor)");
  assert.ok(app.includes('mi-todo-calendario.ics'), "Exportar .ics en app.js");
  assert.ok(app.includes('mi-todo-respaldo-previo-"'), "Respaldo previo a restaurar");
  assert.ok(reminders.includes('mi-todo-calendario.ics'), "FILENAME y ayuda de reminders.js");
  assert.ok(yearSrc.includes('mi-todo-tu-ano-"'), "PDF de Tu año");
  assert.equal(MiDiaFinance96.defaultCsvFilename("2026-12"), "mi-todo-gastos-2026-12.csv");
});

test("B-27 las claves internas invisibles no se tocaron", () => {
  assert.ok(app.includes("mi-dia-currency-rates-v1"), "La clave de tipos de cambio sigue igual");
  assert.ok(app.includes("mi-dia-2-0-local"), "El nombre de la base local sigue igual");
  assert.ok(app.includes("mi-dia-2-0-pruebas/mi-dia-2-0/news.json"), "La URL del robot de noticias sigue igual");
});

/* ---------- B-29 · barra inferior móvil con objetivo táctil ≥ 44 px ---------- */
test("B-29 los enlaces de la barra inferior móvil tienen padding vertical 7px y min-height 44px", () => {
  const rules = [...css.matchAll(/\.mobile-nav \.nav-link\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(rules.length >= 3, "Deben existir al menos 3 reglas .mobile-nav .nav-link");
  for (const rule of rules) {
    const pad = /padding:(\d+)px/.exec(rule);
    if (pad) assert.ok(Number(pad[1]) >= 7, "Padding vertical " + pad[1] + "px < 7px en «" + rule.slice(0, 80) + "»");
  }
  assert.match(css, /\.mobile-nav \.nav-link\{[^}]*padding:7px 7px;[^}]*min-height:44px\}/, "La regla citada por la auditoría fija padding 7px y min-height 44px");
  assert.match(css, /\.mobile-nav \.nav-link\{flex:1 1 0;[^}]*padding:7px 1px;/, "La última regla en cascada (≤650px) también sube el padding vertical a 7px");
});

/* ---------- B-30 · ventana de 7 días por calendario local ---------- */
test("B-30 shoppingPage calcula «caducan en 7 días» por calendario local, sin milisegundos", () => {
  const shopping = fnLine(app, "shoppingPage");
  assert.doesNotMatch(shopping, /86400000/, "shoppingPage no debe sumar milisegundos");
  assert.match(
    shopping,
    /limitKey=keyDate\(new Date\(_now\.getFullYear\(\),_now\.getMonth\(\),_now\.getDate\(\)\+7\)\)/,
    "La fecha límite se calcula con calendario local (año, mes, día+7)"
  );
  assert.match(shopping, /x\.expiryDate&&x\.expiryDate<=limitKey/);
  assert.match(shopping, /caducan o vencen en los próximos siete días/);
});

/* ---------- B-36 · error de gasolineras en español ---------- */
test("B-36 describeGasFailure traduce «Failed to fetch» y no muestra el error crudo", () => {
  assert.equal(typeof G.describeGasFailure, "function");
  const msg = G.describeGasFailure(new Error("Failed to fetch"));
  assert.doesNotMatch(msg, /Failed to fetch/);
  assert.match(msg, /No se pudo conectar con la fuente de precios/);
  assert.match(G.describeGasFailure(new Error("NetworkError when attempting to fetch resource.")), /No se pudo conectar con la fuente de precios/);
  assert.match(G.describeGasFailure(new Error("HTTP 503")), /HTTP 503/);
  assert.doesNotMatch(G.describeGasFailure(new Error("HTTP 503")), /Failed to fetch/);
  assert.match(G.describeGasFailure(new Error("timeout of 20000ms exceeded")), /tardó demasiado/);
  assert.equal(
    G.describeGasFailure(new Error("La fuente no trae precios para este carburante.")),
    "La fuente no trae precios para este carburante.",
    "Los mensajes propios en español se conservan tal cual"
  );
  assert.match(G.describeGasFailure(null), /No se pudo conectar con la fuente de precios/);
});

test("B-36 montar Gasolineras con la fuente caída muestra el error en español, sin «Failed to fetch»", async () => {
  const root = {
    innerHTML: "", _gasBound: false,
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    contains() { return true; },
  };
  G.mount(root, { coords: { lat: 36.7213, lon: -4.4214 }, fetch: async () => { throw new Error("Failed to fetch"); } });
  await new Promise((r) => setTimeout(r, 10));
  assert.match(root.innerHTML, /No se pudieron consultar los precios/);
  assert.match(root.innerHTML, /No se pudo conectar con la fuente de precios/);
  assert.doesNotMatch(root.innerHTML, /Failed to fetch/);
  assert.match(root.innerHTML, /Reintentar/);
});
