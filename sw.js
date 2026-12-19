"use strict";

// Mi Todo · caché resiliente para iPhone y uso sin conexión.
// Los recursos esenciales deben estar disponibles para activar la PWA.
// OCR/PDF y otros recursos pesados son opcionales: un fallo en ellos no
// debe impedir instalar ni actualizar la aplicación principal.
const CACHE_NAME = "mi-dia-2-0-v175";

const CORE_FILES = [
  "./",
  "./index.html",
  "./styles.css?v=59",
  "./app.js?v=135",
  "./crypto.js?v=4",
  "./db.js?v=26",
  "./security.js?v=14",
  "./sports.js?v=29",
  "./lottery.js?v=2",
  "./stickers.js?v=2",
  "./tarot.js?v=2",
  "./reminders.js?v=6",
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
  "./lottery96.js?v=2",
  "./news96.js?v=2",
  "./stickers.js",
  "./tarot.js",
  "./reminders.js",
  "./reports.js?v=5",
  "./media.js?v=2",
  "./home.js?v=2",
  "./workouts.js?v=2",
  "./wishlist.js?v=2",
  "./courses.js?v=3",
  "./tickets.js?v=2",
  "./year.js?v=5",
  "./stored.js?v=2",
  "./packing.js?v=2",
  "./attendance.js?v=4",
  "./swaps.js?v=3",
  "./store-prices.js?v=2",
  "./places-map.js?v=3",
  "./class-receipt.js?v=2",
  "./scheduling.js?v=4",
  "./trips96.js?v=2",
  "./diary96.js?v=2",
  "./finance96.js?v=4",
  "./whatsapp-share.js?v=2",
  "./backup97.js?v=4",
  "./weather7.js?v=2",
  "./currency.js?v=2",
  "./accent97.js?v=2",
  "./music.js?v=2",
  "./sudoku.js?v=4",
  "./memory.js?v=2",
  "./quiz.js?v=4",
  "./games.js?v=4",
  "./decide.js?v=2",
  "./gas.js?v=5",
  "./audiolibro.js?v=1",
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
    try {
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
