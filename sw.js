const CACHE_NAME = "mi-dia-2-0-v64";
const FILES = ["./", "./index.html", "./styles.css?v=26", "./app.js", "./sports.js", "./app.js?v=57", "./sports.js?v=5", "./health-import.js?v=1", "./crypto.js", "./db.js", "./crypto.js?v=1", "./db.js?v=10", "./security.js?v=4", "./security.js", "./manifest.json", "./icon.svg"];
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