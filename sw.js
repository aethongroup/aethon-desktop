const VERSION = 'mk-v61';
const AUD = 'mk-audio-v4';

/* Offline test switch. The cloud browser has no airplane mode, so the only honest way to prove
   offline playback is to cut the service worker's own path to the network. It is off unless the
   page posts {type:'nur-offline-test', on:true}; it lives in memory and dies with the worker.
   NET_TRIES / NET_OK count real network attempts for the audio host, so the proof can show zero. */
let NET_BLOCK = false;
let NET_TRIES = 0;
let NET_OK = 0;
const SHELL = [
  './',
  'index.html',
  'app.css',
  'app.js',
  'hifz.js',
  'norm.js',
  /* These three are loaded by index.html on every visit, and until they were here a device that had
     been online once could not open the app offline at all: the shell was cached without them and
     the page refused to run. A person who installs at home and gets on a plane is exactly that case. */
  'story-meta.js',
  'offline.js',
  'fill-ui.js',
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
  'data/refdebt.js',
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
    /* AUD holds the recitation files a person downloaded for offline listening. It is not this
       build's cache and a new build must never delete it: the whole point of a saved surah is that
       it survives an update. */
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== AUD).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ---- recitation audio: one full copy per verse, served back with byte ranges ----
   The audio element asks for a range, and the Cache API will not store a 206, so the
   worker always fetches the whole file, keeps it, and cuts the answer itself. That is
   what makes a saved surah seekable and playable with no network. */
function rangeOf(req) {
  const h = req.headers.get('range');
  if (!h) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(h.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  return { start: m[1] === '' ? null : +m[1], end: m[2] === '' ? null : +m[2] };
}

function partial(full, r) {
  return full.arrayBuffer().then((buf) => {
    const size = buf.byteLength;
    let start = r.start, end = r.end;
    if (start === null) { start = Math.max(0, size - (end || 0)); end = size - 1; }
    if (end === null || end >= size) end = size - 1;
    if (start >= size) {
      return new Response(null, { status: 416, statusText: 'Range Not Satisfiable', headers: { 'content-range': 'bytes */' + size } });
    }
    const chunk = buf.slice(start, end + 1);
    const headers = new Headers(full.headers);
    headers.set('content-range', 'bytes ' + start + '-' + end + '/' + size);
    headers.set('content-length', String(chunk.byteLength));
    headers.set('accept-ranges', 'bytes');
    return new Response(chunk, { status: 206, statusText: 'Partial Content', headers });
  });
}

function whole(res) {
  const headers = new Headers(res.headers);
  headers.set('accept-ranges', 'bytes');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: headers });
}

function ayahAudio(req) {
  const key = req.url;
  const r = rangeOf(req);
  return caches.open(AUD).then((c) => c.match(key).then((hit) => {
    if (hit && hit.status === 200) return r ? partial(hit, r) : whole(hit);
    if (NET_BLOCK) return new Response('', { status: 503, statusText: 'Offline' });
    NET_TRIES++;
    const bare = new Request(key, { mode: 'cors', credentials: 'omit' });
    return fetch(bare).then((res) => {
      if (!res || !res.ok) return res;
      NET_OK++;
      const full = res.clone();
      return c.put(bare, res.clone()).catch(() => {}).then(() => (r ? partial(full, r) : whole(full)));
    });
  }));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'everyayah.com' && url.pathname.endsWith('.mp3')) {
    e.respondWith(ayahAudio(req));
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
  const d = e.data || {};
  if (d.type === 'skip') self.skipWaiting();
  if (d.type === 'nur-offline-test') {
    NET_BLOCK = !!d.on;
    if (d.reset) { NET_TRIES = 0; NET_OK = 0; }
    const reply = { type: 'nur-offline-test', on: NET_BLOCK, tries: NET_TRIES, ok: NET_OK };
    if (e.ports && e.ports[0]) e.ports[0].postMessage(reply);
    else if (e.source) e.source.postMessage(reply);
  }
  if (d.type === 'nur-net-stats' && e.source) {
    e.source.postMessage({ type: 'nur-net-stats', tries: NET_TRIES, ok: NET_OK, blocked: NET_BLOCK });
  }
});
