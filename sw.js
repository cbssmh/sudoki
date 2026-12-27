// Offline cache. Network first so an update shows up as soon as it is online.
const CACHE = 'sudoku-v7';
const FILES = ['./', 'index.html', 'style.css', 'sudoku.js', 'app.js', 'manifest.webmanifest',
  'cat.webp', 'cat-glasses.webp', 'peek.webp', 'peek-half.webp', 'peek-shut.webp',
  'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
