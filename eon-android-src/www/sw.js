// EON offline support. The app shell is network-first (new versions apply immediately) and falls back to
// the cache when offline. API calls are never intercepted or cached.
var CACHE = 'eon-0.78';
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(['./', 'index.html'].map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0 || u.pathname === '/sw.js') return;
  /* Language packs never change under the same name, and one is loaded before the first paint. Cache-first
     here means every load after the first costs nothing, which is cheaper than deferring the pack and
     showing a flash of English. The shell stays network-first below, so a new version still applies at once. */
  if (u.pathname.indexOf('/i18n/') === 0) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(r).then(function (m) {
        if (m) return m;
        return fetch(r).then(function (res) {
          if (res && res.ok && res.type === 'basic') { var cp = res.clone(); c.put(r, cp); }
          return res;
        });
      });
    }).catch(function () { return fetch(r); }));
    return;
  }
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok && res.type === 'basic') { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); }
    return res;
  }).catch(function () {
    return caches.match(r).then(function (m) { return m || caches.match(r, { ignoreSearch: true }); })
      .then(function (m) { return m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
  }));
});
