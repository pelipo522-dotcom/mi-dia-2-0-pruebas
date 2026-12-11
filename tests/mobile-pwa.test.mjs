import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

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
  assert.match(sw, /mi-dia-2-0-v171/);
  assert.match(sw, /"\.\/apple-touch-icon\.png"/);
  assert.match(sw, /"\.\/app\.js\?v=131"/);
  assert.match(sw, /"\.\/db\.js\?v=22"/);
  assert.match(sw, /"\.\/security\.js\?v=10"/);
});

test("la publicación de GitHub Pages incluye el icono iOS y los módulos nuevos de test.95, test.96, test.97, test.98, test.99 y test.100", () => {
  assert.match(deploy, /icon\.svg apple-touch-icon\.png favicon\.ico icon-192\.png icon-512\.png lottery\.js reminders\.js reports\.js stickers\.js tarot\.js/);
  const copyLine = deploy.split("\n").find(line => line.includes("cp index.html"));
  assert.ok(copyLine, "Debe existir la copia de los archivos de la aplicación");
  for (const asset of ["class-receipt.js", "courses.js", "home.js", "media.js", "packing.js", "stored.js", "tickets.js", "wishlist.js", "workouts.js", "year.js", "finance96.js", "scheduling.js", "attendance.js", "swaps.js", "trips96.js", "diary96.js", "lottery96.js", "news96.js", "store-prices.js", "places-map.js", "whatsapp-share.js", "backup97.js", "weather7.js", "currency.js", "accent97.js", "music.js", "sudoku.js", "memory.js", "quiz.js", "games.js", "decide.js", "gas.js", "quotes.js", "tv.js"]) {
    assert.ok(copyLine.includes(asset), "La publicación debe incluir " + asset);
  }
  assert.match(deploy, /preview-release\.txt _site\//);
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
  for (const asset of ["./index.html", "./styles.css?v=55", "./app.js?v=131", "./db.js?v=22", "./security.js?v=10"]) {
    assert.ok(core.includes('"' + asset + '"'), "El shell debe incluir " + asset);
  }
  for (const asset of ["./document-ocr.js?v=2", "./document-pdf.js?v=3", "./vendor/ocr/worker.min.js", "./vendor/ocr/lang/spa.traineddata.gz", "./vendor/pdfjs/pdf.worker.min.js"]) {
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
  for (const asset of ["index.html", "styles.css", "app.js", "crypto.js", "db.js", "security.js", "sports.js", "health-import.js", "document-scanner.js", "document-pdf.js", "document-ocr.js", "sw.js", "manifest.json", "icon.svg", "apple-touch-icon.png", "favicon.ico", "icon-192.png", "icon-512.png", "lottery.js", "reminders.js", "reports.js", "stickers.js", "tarot.js", "class-receipt.js", "courses.js", "home.js", "media.js", "packing.js", "stored.js", "tickets.js", "wishlist.js", "workouts.js", "year.js", "finance96.js", "scheduling.js", "attendance.js", "swaps.js", "trips96.js", "diary96.js", "lottery96.js", "news96.js", "store-prices.js", "places-map.js", "whatsapp-share.js", "backup97.js", "weather7.js", "currency.js", "accent97.js", "music.js", "sudoku.js", "memory.js", "quiz.js", "games.js", "decide.js", "gas.js", "quotes.js", "tv.js"]) {
    assert.ok(copyLine.includes(asset), "La publicación debe incluir " + asset);
  }
  assert.ok(deploy.includes("npm pack tesseract.js@7.0.0"));
  assert.ok(deploy.includes("npm pack pdfjs-dist@3.11.174"));
  assert.ok(deploy.includes("spa.traineddata.gz"));
  assert.ok(deploy.includes("pdf.worker.min.js"));
});


test("el Service Worker recupera el shell desde caché cuando la navegación falla sin conexión", async () => {
  const handlers = {};
  const stored = new Map();
  const base = "https://example.test/app/";
  const cache = {
    addAll: async paths => {
      for (const path of paths) stored.set(new URL(path, base).href, new Response("cached:" + path));
    },
    add: async path => { stored.set(new URL(path, base).href, new Response("cached:" + path)); },
    match: async request => stored.get(typeof request === "string" ? new URL(request, base).href : request.url),
    put: async (request, response) => { stored.set(request.url, response); }
  };
  const context = {
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (name, callback) => { handlers[name] = callback; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} }
    },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    URL, Response, Request,
    fetch: async () => { throw new Error("offline"); },
    console: { warn: () => {} }
  };
  vm.runInNewContext(sw, context);
  let installPromise;
  handlers.install({ waitUntil: promise => { installPromise = promise; } });
  await installPromise;
  let responsePromise;
  handlers.fetch({
    request: { method: "GET", url: base + "ruta-interna", mode: "navigate" },
    respondWith: promise => { responsePromise = promise; }
  });
  assert.ok(responsePromise, "La navegación debe tener una respuesta de respaldo");
  const response = await responsePromise;
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "cached:./index.html");
});

test("el Service Worker no intercepta peticiones externas ni métodos distintos de GET", () => {
  const handlers = {};
  const context = {
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (name, callback) => { handlers[name] = callback; }
    },
    URL, Response, Request,
    caches: {},
    fetch: async () => { throw new Error("No debe ejecutarse"); },
    console: { warn: () => {} }
  };
  vm.runInNewContext(sw, context);
  let intercepted = false;
  handlers.fetch({ request: { method: "GET", url: "https://third-party.test/feed", mode: "cors" }, respondWith: () => { intercepted = true; } });
  handlers.fetch({ request: { method: "POST", url: "https://example.test/app/save", mode: "cors" }, respondWith: () => { intercepted = true; } });
  assert.equal(intercepted, false);
});
