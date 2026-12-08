import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [html, manifest, sw, deploy, css] = await Promise.all([
  read("index.html"), read("manifest.json"), read("sw.js"),
  read(".github/workflows/deploy-preview.yml"), read("styles.css")
]);

test("la instalación en iPhone declara un icono Apple Touch PNG de 180 px", () => {
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\.\/apple-touch-icon\.png"/);
  assert.match(manifest, /"src":"\.\/apple-touch-icon\.png","sizes":"180x180","type":"image\/png"/);
});

test("el service worker precarga el icono iOS y versiona la caché", () => {
  assert.match(sw, /mi-dia-2-0-v129/);
  assert.match(sw, /"\.\/apple-touch-icon\.png"/);
  assert.match(sw, /"\.\/app\.js\?v=96"/);
  assert.match(sw, /"\.\/db\.js\?v=20"/);
  assert.match(sw, /"\.\/security\.js\?v=6"/);
  assert.match(sw, /"\.\/db\.js\?v=19"/);
});

test("la publicación de GitHub Pages incluye el icono iOS", () => {
  assert.match(deploy, /icon\.svg apple-touch-icon\.png _site\//);
});

test("la hoja móvil contempla áreas seguras y evita desbordamiento horizontal", () => {
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /overflow-x:hidden/);
  assert.match(css, /-webkit-overflow-scrolling:touch/);
  assert.match(css, /@media\(max-width:650px\)/);
});
