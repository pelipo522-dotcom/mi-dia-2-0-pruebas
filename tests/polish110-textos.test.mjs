/* Pulido final de textos (test.111): plurales sin «(s)», «En línea» en
   Lotería, toast breve que se retira al navegar, nombres accesibles en
   español en los formularios y atribución de OpenStreetMap en español. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const rootJs = (await readdir(new URL("../", import.meta.url)))
  .filter((f) => f.endsWith(".js"));
const sources = {};
for (const f of rootJs) sources[f] = await read(f);
const [app, lottery, placesMap, html, sw, release] = await Promise.all([
  read("app.js"), read("lottery.js"), read("places-map.js"),
  read("index.html"), read("sw.js"), read("preview-release.txt")
]);

test("ningún texto visible lleva plurales con «(s)»", () => {
  for (const [file, src] of Object.entries(sources)) {
    for (const m of src.matchAll(/"([^"\\\n]*)"|'([^'\\\n]*)'/g)) {
      const text = m[1] ?? m[2] ?? "";
      if (/quizá\(s\)|quién\(es\)|http\(s\)|\.test\(/.test(text)) continue;
      assert.doesNotMatch(text, /[a-záéíóúñ]\((s|es)\)/,
        file + ": " + text.slice(0, 120));
    }
  }
});

test("Lotería dice «En línea» y los registros antiguos «Online» se leen bien", () => {
  assert.match(lottery, /"En línea"/);
  assert.doesNotMatch(lottery, /"Online", "Otro"/);
  assert.match(lottery, /type === "Online"\) type = "En línea"/);
});

test("el toast es breve y se retira al cambiar de módulo", () => {
  assert.match(app, /setTimeout\(\(\)=>el\.classList\.remove\("show"\),2200\)/);
  assert.match(app, /async function setActive\(id\)\{const toastEl=document\.getElementById\("toast"\);if\(toastEl\)\{toastEl\.classList\.remove\("show"\);clearTimeout\(toast\.t\)\}/);
});

test("los campos de formulario anuncian su etiqueta en español", () => {
  assert.match(app, /aria-label="'\+esc\(label\)\+'"/);
  assert.match(app, /aria-label="Etiquetas"/);
  assert.match(app, /aria-label="Favorito"/);
});

test("sin Leaflet y atribución de OpenStreetMap en español", () => {
  for (const [file, src] of Object.entries(sources)) {
    assert.doesNotMatch(src, /leaflet|OpenStreetMap contributors/i, file);
  }
  assert.match(placesMap, /© colaboradores de OpenStreetMap/);
});

test("versión test.120 y caché v190 coherentes", () => {
  assert.match(app, /APP_BUILD="2\.0\.0-test\.120"/);
  assert.match(sw, /mi-dia-2-0-v190/);
  assert.match(html, /app\.js\?v=146/);
  assert.match(release, /Build: 2\.0\.0-test\.120/);
});
