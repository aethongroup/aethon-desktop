const VERSION = 'mk-v42';
const AUD = 'mk-audio-v4';
const SHELL = [
  './',
  'index.html',
  'app.css',
  'app.js',
  'hifz.js',
  'norm.js',
  'search-worker.js',
  'hadith-all.js',
  'prayer.js',
  'prayer-ui.js',
  'adhkar-ui.js',
  'ramadan-ui.js',
  'mushaf-ui.js',
  'data/mushaf/basmala.js',
  'data/mushaf/p-01.js',
  'data/mushaf/p-02.js',
  'data/mushaf/p-03.js',
  'data/mushaf/p-04.js',
  'data/mushaf/p-05.js',
  'data/mushaf/p-06.js',
  'data/mushaf/p-07.js',
  'data/mushaf/p-08.js',
  'data/mushaf/p-09.js',
  'data/mushaf/p-10.js',
  'data/mushaf/p-11.js',
  'data/mushaf/p-12.js',
  'data/mushaf/p-13.js',
  'data/adhkar.js',
  'data/index.js',
  'data/qsearch.js',
  'data/qsearch-en.js',
  'data/reciters.js',
  'data/hadith.js',
  'data/quran.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/apple-touch-icon-180.png',
  'icons/favicon-32.png',
  'icons/icon-512.png',
  'icons/favicon.svg',
  'fonts/amiri-quran.woff2',
  'fonts/amiri-400.woff2',
  'fonts/amiri-700.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'everyayah.com' && url.pathname.endsWith('.mp3')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(AUD).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }
  if (url.origin !== location.origin) return;

  // audio: cache first, fill on first play
  if (url.pathname.endsWith('.mp3')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // hadith chunks: cache first. They are megabytes and only change with a new build,
  // so the 6.3 MB is paid once per client. Bump VERSION whenever data/hd changes.
  if (url.pathname.indexOf('/data/hd/') !== -1) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  // shell: network first, fall back to cache (works offline)
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'skip') self.skipWaiting();
});
