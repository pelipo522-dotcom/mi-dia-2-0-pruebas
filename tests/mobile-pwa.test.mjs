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
  assert.match(sw, /mi-dia-2-0-v136/);
  assert.match(sw, /"\.\/apple-touch-icon\.png"/);
  assert.match(sw, /"\.\/app\.js\?v=101"/);
  assert.match(sw, /"\.\/db\.js\?v=22"/);
  assert.match(sw, /"\.\/security\.js\?v=9"/);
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



test("todos los recursos locales referenciados por index.html están en la precarga esencial u opcional", () => {
  const readCacheList = (name) => {
    const start = sw.indexOf("const " + name + " = [");
    const end = sw.indexOf("];", start);
    assert.ok(start >= 0 && end > start, "Debe existir la lista " + name);
    return [...sw.slice(start, end).matchAll(/"([^"]+)"/g)].map(item => item[1]);
  };
  const cached = new Set([...readCacheList("CORE_FILES"), ...readCacheList("OPTIONAL_FILES")]);
  const referenced = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map(item => item[1]).filter(asset => asset.startsWith("./"));
  assert.ok(referenced.length >= 10, "Debe detectar los recursos locales del documento");
  for (const asset of referenced) {
    assert.ok(cached.has(asset), "Falta precargar en Service Worker: " + asset);
  }
  assert.ok(cached.has("./index.html"));
});

test("la caché distingue el shell esencial de OCR/PDF opcionales y solo incluye recursos del mismo origen", () => {
  const readCacheText = (name) => {
    const start = sw.indexOf("const " + name + " = [");
    const end = sw.indexOf("];", start);
    assert.ok(start >= 0 && end > start);
    return sw.slice(start, end);
  };
  const core = readCacheText("CORE_FILES");
  const optional = readCacheText("OPTIONAL_FILES");
  for (const asset of ["./index.html", "./styles.css?v=39", "./app.js?v=101", "./db.js?v=22", "./security.js?v=9"]) {
    assert.ok(core.includes('"' + asset + '"'), "El shell debe incluir " + asset);
  }
  for (const asset of ["./document-ocr.js?v=2", "./document-pdf.js?v=2", "./vendor/ocr/worker.min.js", "./vendor/ocr/lang/spa.traineddata.gz", "./vendor/pdfjs/pdf.worker.min.js"]) {
    assert.ok(optional.includes('"' + asset + '"'), "Debe precargar el recurso opcional " + asset);
  }
  for (const list of [core, optional]) {
    for (const match of list.matchAll(/"([^"]+)"/g)) {
      assert.ok(match[1].startsWith("./"), "No se debe precargar un recurso remoto: " + match[1]);
    }
  }
});

test("el Service Worker limita la caché a GET del mismo origen y recupera recursos desde caché al fallar la red", () => {
  assert.ok(sw.includes('request.method !== "GET"'));
  assert.ok(sw.includes("url.origin !== self.location.origin"));
  assert.ok(sw.includes("const cached = await cache.match(request)"));
  assert.ok(sw.includes('if (request.mode === "navigate")'));
  assert.ok(sw.includes("status: 503"));
});

test("la publicación empaqueta los módulos locales y construye los motores OCR/PDF sin CDN en tiempo de uso", () => {
  const copyLine = deploy.split("\n").find(line => line.includes("cp index.html"));
  assert.ok(copyLine, "Debe existir la copia de los archivos de la aplicación");
  for (const asset of ["index.html", "styles.css", "app.js", "crypto.js", "db.js", "security.js", "sports.js", "health-import.js", "document-scanner.js", "document-pdf.js", "document-ocr.js", "sw.js", "manifest.json", "icon.svg", "apple-touch-icon.png"]) {
    assert.ok(copyLine.includes(asset), "La publicación debe incluir " + asset);
  }
  assert.ok(deploy.includes("npm pack tesseract.js@7.0.0"));
  assert.ok(deploy.includes("npm pack pdfjs-dist@3.11.174"));
  assert.ok(deploy.includes("spa.traineddata.gz"));
  assert.ok(deploy.includes("pdf.worker.min.js"));
});
