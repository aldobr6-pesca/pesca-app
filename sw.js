const CACHE_NAME = "pesca-app-cache-v20261230";
const urlsToCache = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192-192.png",
  "./icon-512-512.png",
  "./js/diario.js",
  "./js/solunare.js",
  "./js/spot-selector.js",
  "./css/pro-theme.css"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(urlsToCache))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const url = event.request.url;
  if (url.includes("api.open-meteo.com") || url.includes("marine-api.open-meteo.com")) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  // Network-first per pagina/codice: prova sempre internet, cache solo come riserva offline
  if (event.request.mode === "navigate" || url.endsWith(".html") || url.endsWith(".js") || url.endsWith(".css")) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  // Cache-first per immagini/altri file: veloce, e vanno bene anche se un po' vecchie
  event.respondWith(
    caches.match(event.request).then(cached => {
      return (
        cached ||
        fetch(event.request)
          .then(response => {
            if (event.request.method === "GET" && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached)
      );
    })
  );
});
