"use strict";

// Mi Todo · caché resiliente para iPhone y uso sin conexión.
// Los recursos esenciales deben estar disponibles para activar la PWA.
// OCR/PDF y otros recursos pesados son opcionales: un fallo en ellos no
// debe impedir instalar ni actualizar la aplicación principal.
const CACHE_NAME = "mi-dia-2-0-v230";

const CORE_FILES = [
  "./",
  "./index.html",
  "./styles.css?v=74",
  "./app.js?v=186",
  "./crypto.js?v=4",
  "./db.js?v=29",
  "./security.js?v=18",
  "./sports.js?v=33",
  "./lottery.js?v=5",
  "./stickers.js?v=2",
  "./tarot.js?v=2",
  "./reminders.js?v=10",
  "./manifest.json",
  "./icon.svg"
];

const OPTIONAL_FILES = [
  "./app.js",
  "./styles.css",
  "./crypto.js",
  "./db.js",
  "./security.js",
  "./sports.js",
  "./lottery.js",
  "./lottery96.js?v=3",
  "./news96.js?v=5",
  "./stickers.js",
  "./tarot.js",
  "./reminders.js",
  "./reports.js?v=7",
  "./media.js?v=5",
  "./home.js?v=5",
  "./workouts.js?v=2",
  "./wishlist.js?v=3",
  "./courses.js?v=6",
  "./tickets.js?v=2",
  "./year.js?v=6",
  "./stored.js?v=3",
  "./packing.js?v=2",
  "./attendance.js?v=7",
  "./swaps.js?v=4",
  "./store-prices.js?v=4",
  "./places-map.js?v=7",
  "./class-receipt.js?v=2",
  "./scheduling.js?v=5",
  "./trips96.js?v=3",
  "./diary96.js?v=3",
  "./finance96.js?v=5",
  "./whatsapp-share.js?v=3",
  "./backup97.js?v=10",
  "./weather7.js?v=2",
  "./currency.js?v=2",
  "./accent97.js?v=2",
  "./music.js?v=4",
  "./sudoku.js?v=4",
  "./memory.js?v=2",
  "./quiz.js?v=43",
  "./games.js?v=6",
  "./decide.js?v=2",
  "./gas.js?v=7",
  "./audiolibro.js?v=7",
  "./tv.js?v=4",
  "./quotes.js?v=2",
  "./health-import.js?v=2",
  "./document-scanner.js?v=3",
  "./document-pdf.js?v=4",
  "./document-ocr.js?v=3",
  "./vendor/pdfjs/pdf.min.js?v=3",
  "./vendor/pdfjs/pdf.worker.min.js",
  "./vendor/ocr/tesseract.min.js?v=7",
  "./vendor/ocr/worker.min.js",
  "./vendor/ocr/core/tesseract-core-lstm.wasm.js",
  "./vendor/ocr/core/tesseract-core-lstm.wasm",
  "./vendor/ocr/core/tesseract-core-simd-lstm.wasm.js",
  "./vendor/ocr/core/tesseract-core-simd-lstm.wasm",
  "./vendor/ocr/lang/spa.traineddata.gz",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon.ico"
];

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Fallar aquí es deliberado: sin el shell y los módulos básicos no
    // podemos afirmar que la instalación offline sea utilizable.
    await cache.addAll(CORE_FILES);
    // Los extras no bloquean la actualización si falta un recurso opcional.
    await Promise.allSettled(OPTIONAL_FILES.map(async path => {
      try { await cache.add(path); } catch (error) {
        console.warn("Mi Todo: recurso opcional no almacenado en caché:", path, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("mi-dia-2-0-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Red lenta (test.106): si hay copia en caché y la red tarda más
    // de 3 s, se sirve la copia y se revalida en segundo plano. Solo
    // navegación y recursos sin ?v=, para no mezclar shell nuevo con
    // módulos viejos versionados.
    const cachedFirst = (request.mode === "navigate" || !url.searchParams.has("v"))
      ? await cache.match(request) : null;
    const network = (async () => {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) {
        // Un fallo de cuota/caché no debe convertir una respuesta de red
        // válida en un error visible para la persona usuaria.
        try { await cache.put(request, fresh.clone()); }
        catch (cacheError) {
          console.warn("Mi Todo: no se pudo actualizar la caché local.", cacheError);
        }
      }
      return fresh;
    })();
    try {
      if (cachedFirst) {
        event.waitUntil(network.catch(() => {}));
        return await Promise.race([
          network.catch(() => cachedFirst),
          new Promise(resolve => setTimeout(() => resolve(cachedFirst), 3000))
        ]);
      }
      return await network;
    } catch (networkError) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const shell = await cache.match("./index.html");
        if (shell) return shell;
      }
      return new Response("Este recurso no está disponible sin conexión.", {
        status: 503,
        statusText: "Offline",
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
