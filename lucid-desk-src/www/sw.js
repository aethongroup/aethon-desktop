const C = 'v57';
const FILES = ['./', 'index.html','lucid-open-512.mp4','lucid-open-360.mp4','aethon-splash.js', 'styles.css', 'lucid-device.js','lucid-extras.js', 'app.js','i18n.js', 'icon-192.png','icon-512.png', 'manifest.webmanifest','datum-mark-glyph.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
