const CACHE_NAME = "pwa-v1";
const FILES_TO_CACHE = ["./", "./index.html", "./manifest.json", "./icon-512.png"];

// 1. Save files when installed
self.addEventListener("install", (event) => {
event.waitUntil(
caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE))
);
});

// 2. Serve saved files when offline
self.addEventListener("fetch", (event) => {
event.respondWith(
caches.match(event.request).then((cached) => cached || fetch(event.request))
);
});
