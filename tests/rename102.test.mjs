/* Pruebas del renombre a Mi Todo (test.102, línea D).
   Leen index.html, manifest.json, app.js, year.js, security.js, sw.js
   y preview-release.txt como texto, y ejecutan prepareBackup en un
   contexto aislado para probar la compatibilidad de copias. Solo datos
   ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [html, manifest, app, year, security, sw, release] = await Promise.all([
  read("index.html"), read("manifest.json"), read("app.js"), read("year.js"),
  read("security.js"), read("sw.js"), read("preview-release.txt")
]);

const linesWith = (src, needle) => src.split("\n").filter((line) => line.includes(needle));

test("el manifiesto dice Mi Todo y no Mi Día", () => {
  const data = JSON.parse(manifest);
  assert.equal(data.name, "Mi Todo");
  assert.equal(data.short_name, "Mi Todo");
  assert.doesNotMatch(manifest, /Mi Día/);
});

test("el título, la marca y la descripción dicen Mi Todo", () => {
  assert.match(html, /<title>Mi Todo<\/title>/);
  assert.ok(html.includes("<b>Mi Todo</b>"), "la marca del encabezado debe decir Mi Todo");
  assert.match(html, /content="Mi Todo, tu espacio personal y privado\."/);
  assert.doesNotMatch(html, /Mi Día/);
  assert.doesNotMatch(html, /MI DÍA/);
});

test("«Tu año en Mi Todo» en el menú y en el módulo", () => {
  assert.ok(app.includes('{id:"year",name:"Tu año en Mi Todo"'), "el menú debe decir Tu año en Mi Todo");
  assert.match(year, /Tu año en Mi Todo/);
  assert.doesNotMatch(year, /Tu año en Mi Día/);
});

test("las frases ordinarias con «día» siguen intactas", () => {
  assert.match(app, /data-advisor-prompt="Cuéntame mi día"/);
  assert.match(app, /Cuéntame mi día/);
  assert.ok(year.includes("Día de Andalucía"), "los festivos conservan su nombre (year.js desde test.106)");
});

test("«Mi Día 2.0» solo queda en las 8 líneas de compatibilidad de lectura de copias", () => {
  const appLines = linesWith(app, "Mi Día");
  const securityLines = linesWith(security, "Mi Día");
  assert.equal(appLines.length, 6, "app.js debe tener 6 líneas de compatibilidad, tiene " + appLines.length);
  assert.equal(securityLines.length, 2, "security.js debe tener 2 líneas de compatibilidad, tiene " + securityLines.length);
  for (const line of [...appLines, ...securityLines]) {
    assert.ok(line.includes("Mi Todo"), "cada línea de compatibilidad acepta también Mi Todo: " + line.slice(0, 120));
  }
  assert.equal(linesWith(sw, "Mi Día").length, 0, "sw.js no debe mencionar Mi Día");
  assert.equal(linesWith(year, "Mi Día").length, 0, "year.js no debe mencionar Mi Día");
});

test("el service worker conserva el prefijo interno mi-dia-2-0 y sube a v177", () => {
  assert.match(sw, /const CACHE_NAME = "mi-dia-2-0-v177"/);
  assert.ok(sw.includes('key.startsWith("mi-dia-2-0-")'), "la limpieza de cachés viejas usa el prefijo interno");
  assert.doesNotMatch(sw, /v171/);
});

test("prepareBackup acepta copias nuevas (Mi Todo) y antiguas (Mi Día 2.0)", () => {
  const extractBlock = (src, start) => {
    const i = src.indexOf(start);
    assert.ok(i >= 0, "no se encontró: " + start);
    let depth = 0;
    let j = i;
    for (; j < src.length; j++) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}") { depth--; if (depth === 0) { j++; break; } }
    }
    // defaults() termina en "});" y prepareBackup en "}": incluir el cierre.
    let end = j;
    if (src[end] === ")") end++;
    if (src[end] === ";") end++;
    return src.slice(i, end);
  };
  const ctx = {};
  vm.runInNewContext(
    extractBlock(app, "const defaults=()=>({") + "\n" + extractBlock(app, "function prepareBackup(raw){") + "\nthis.__fns={defaults,prepareBackup};",
    ctx
  );
  const { defaults, prepareBackup } = ctx.__fns;
  const base = defaults();
  const candidate = { app: "Mi Todo", data: { ...base, tasks: [{ id: "t1", title: "Tarea ficticia" }] } };
  assert.equal(prepareBackup(candidate).data.tasks.length, 1, "la copia nueva debe aceptarse");
  const legacy = { app: "Mi Día 2.0", data: { ...base, tasks: [{ id: "t1", title: "Tarea ficticia" }] } };
  assert.equal(prepareBackup(legacy).data.tasks.length, 1, "la copia antigua debe seguir aceptándose");
});

test("preview-release.txt anuncia test.107 y conserva test.102 y test.101 intactas", () => {
  assert.ok(release.startsWith("Mi Todo — preview-release\nFecha: 2026-12-19\nBuild: 2.0.0-test.107\nRama: mi-dia-2-0"), "la cabecera debe ser test.106");
  const current = release.slice(0, release.indexOf("Cambios de la versión anterior (test.101"));
  assert.match(current, /La app se llama ahora «Mi Todo»/);
  assert.match(current, /Icono nuevo \(v2\)/);
  assert.match(current, /paleta cálida/);
  assert.match(current, /terracota/);
  assert.match(current, /8 colores/);
  assert.match(current, /Service Worker actualizado a v172/);
  assert.ok(release.includes("Esta versión corrige los 33 hallazgos de la auditoría completa de la app"), "la sección test.101 debe seguir");
  assert.ok(release.includes("Service Worker actualizado a v171"), "la sección test.101 debe seguir diciendo v171");
  assert.ok(release.includes("Cambios de la versión anterior (test.102, ya incluidos):"), "test.102 pasa a ser la versión anterior");
  assert.ok(release.includes("Cambios de la versión anterior (test.101, ya incluidos):"), "test.101 debe seguir como versión anterior");
  assert.match(release, /23 cadenas de la TDT \(La 1, La 2, 24 Horas, Clan, Teledeporte, Antena 3, laSexta, Neox, Nova, Mega, Atreseries, Telecinco, Cuatro, FDF, Divinity, Energy, Boing, Be Mad, DMAX, DKISS, Paramount Network, TRECE y Real Madrid TV\)/);
  assert.match(release, /Paramount Network no trae programas en la guía/);
});
