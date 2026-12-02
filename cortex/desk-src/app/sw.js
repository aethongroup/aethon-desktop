// CORTEX service worker. Cache name is stamped per build so a new deploy
// replaces old caches and updates always reach the device.
const CACHE = 'omniverse-202612020305';
const SHELL = ['/', '/index.html', '/app.css', '/app.js', '/aethon-splash.js', '/icon-splash.png', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/favicon-32.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(req) {
  return fetch(req).then(r => {
    if (r.ok) {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
    }
    return r;
  }).catch(() => caches.match(req).then(hit => hit || caches.match('/index.html')));
}

function staleWhileRevalidate(req) {
  return caches.match(req).then(hit => {
    const net = fetch(req).then(r => {
      if (r.ok) {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return r;
    }).catch(() => hit);
    return hit || net;
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // API calls always go to the network
  if (e.request.mode === 'navigate' || /\/(app\.js|app\.css|manifest\.webmanifest)$/.test(url.pathname)) {
    e.respondWith(networkFirst(e.request));
    return;
  }
  // dictionaries, icons, anything else static: serve cache, refresh in background
  e.respondWith(staleWhileRevalidate(e.request));
});
