const CACHE_NAME = "mi-dia-2-0-v115";
const FILES = ["./", "./index.html", "./styles.css?v=37", "./app.js", "./sports.js", "./app.js?v=86", "./sports.js?v=19", "./health-import.js?v=2", "./document-scanner.js?v=2", "./document-pdf.js?v=1", "./document-ocr.js?v=1", "./vendor/pdfjs/pdf.min.js?v=3", "./vendor/pdfjs/pdf.worker.min.js", "./vendor/ocr/tesseract.min.js?v=7", "./vendor/ocr/worker.min.js", "./vendor/ocr/core/tesseract-core-lstm.wasm.js", "./vendor/ocr/core/tesseract-core-lstm.wasm", "./vendor/ocr/core/tesseract-core-simd-lstm.wasm.js", "./vendor/ocr/core/tesseract-core-simd-lstm.wasm", "./vendor/ocr/lang/spa.traineddata.gz", "./crypto.js", "./db.js", "./crypto.js?v=1", "./db.js?v=16", "./security.js?v=5", "./security.js", "./manifest.json", "./icon.svg", "./apple-touch-icon.png"];
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(FILES);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("mi-dia-2-0-") && key !== CACHE_NAME).map(key => caches.delete(key)));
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
      if (fresh && fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      return (await cache.match(request)) || (request.mode === "navigate" ? await cache.match("./index.html") : Response.error());
    }
  })());
});