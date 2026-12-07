// Offline support. Serves the saved copy first and refreshes it in the background,
// so the app opens instantly and updates on the next launch.
// When you change files, bump VERSION so phones drop the old copy.
const VERSION = "rewire-v1";
const FILES = [
  "./", "index.html", "app.js", "store.js", "planner.js", "ui.js",
  "styles.css", "web.css", "content.json", "manifest.webmanifest",
  "icons/icon192.png", "icons/icon512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return; // articles load normally
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      const fresh = fetch(event.request)
        .then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
