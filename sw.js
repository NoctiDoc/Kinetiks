const APP_CACHE = 'kinetiks-pro-shell-v7.0.0';
const MEDIA_CACHE = 'kinetiks-pro-media-v7.0.0';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './assets/anatomy/manifest.json',
  './js/icons.js',
  './js/data.js',
  './js/engine.js',
  './js/anatomy3d.js',
  './js/media.js',
  './js/ocr-visbody.js',
  './js/nutrition-engine.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== MEDIA_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req)
          .then((res) => {
            const copy = res.clone();
            caches.open(APP_CACHE).then((c) => c.put('./index.html', copy));
            return res;
          })
          .catch(() => caches.match('./index.html'))
      );
      return;
    }

    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            const targetCache = url.pathname.endsWith('.glb') ? MEDIA_CACHE : APP_CACHE;
            caches.open(targetCache).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  if (
    url.hostname.includes('cdn.jsdelivr.net') &&
    (url.pathname.includes('free-exercise-db') ||
      url.pathname.includes('chart.js') ||
      url.pathname.includes('three@'))
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(MEDIA_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => cached || Response.error());
      })
    );
  }
});
