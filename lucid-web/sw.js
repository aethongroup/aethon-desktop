const C = "v7ba1e6dd74ee";
const FILES = ["./",
  "viewer",
  "app.js",
  "native.js",
  "i18n.js",
  "looks.css",
  "styles.css",
  "redesign.css",
  "looks-bento.css",
  "palette-glass.css",
  "fonts.css",
  "lucid-device.js",
  "keyboard-inset.js",
  "click-probe.js",
  "lucid-extras.js",
  "lucid-union.js",
  "aethon-splash.js",
  "manifest.webmanifest",
  "datum-mark-glyph.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "nunito-latin-500.woff2",
  "nunito-latin-700.woff2",
  "tajawal-arabic-500.woff2",
  "tajawal-arabic-700.woff2",
  "lucid-open-360.mp4",
  "lucid-open-512.mp4",
  "i18n/af-ZA.js",
  "i18n/am-ET.js",
  "i18n/ar.js",
  "i18n/ar-SA.js",
  "i18n/az-AZ.js",
  "i18n/be-BY.js",
  "i18n/bg-BG.js",
  "i18n/bn-BD.js",
  "i18n/bs-BA.js",
  "i18n/ca-ES.js",
  "i18n/ceb-PH.js",
  "i18n/cs-CZ.js",
  "i18n/cy-GB.js",
  "i18n/da-DK.js",
  "i18n/de-DE.js",
  "i18n/el-GR.js",
  "i18n/en.js",
  "i18n/eo.js",
  "i18n/es-ES.js",
  "i18n/et-EE.js",
  "i18n/eu-ES.js",
  "i18n/fa-IR.js",
  "i18n/fi-FI.js",
  "i18n/fil-PH.js",
  "i18n/fr-FR.js",
  "i18n/ga-IE.js",
  "i18n/gl-ES.js",
  "i18n/gu-IN.js",
  "i18n/ha-NG.js",
  "i18n/he-IL.js",
  "i18n/hi-IN.js",
  "i18n/hr-HR.js",
  "i18n/ht-HT.js",
  "i18n/hu-HU.js",
  "i18n/hy-AM.js",
  "i18n/id-ID.js",
  "i18n/ig-NG.js",
  "i18n/is-IS.js",
  "i18n/it-IT.js",
  "i18n/ja-JP.js",
  "i18n/jv-ID.js",
  "i18n/ka-GE.js",
  "i18n/kk-KZ.js",
  "i18n/km-KH.js",
  "i18n/kn-IN.js",
  "i18n/ko-KR.js",
  "i18n/ku-TR.js",
  "i18n/ky-KG.js",
  "i18n/la.js",
  "i18n/lb-LU.js",
  "i18n/lo-LA.js",
  "i18n/lt-LT.js",
  "i18n/lv-LV.js",
  "i18n/mg-MG.js",
  "i18n/mk-MK.js",
  "i18n/ml-IN.js",
  "i18n/mn-MN.js",
  "i18n/mr-IN.js",
  "i18n/ms-MY.js",
  "i18n/mt-MT.js",
  "i18n/my-MM.js",
  "i18n/nb-NO.js",
  "i18n/ne-NP.js",
  "i18n/nl-NL.js",
  "i18n/pa-IN.js",
  "i18n/pl-PL.js",
  "i18n/ps-AF.js",
  "i18n/pt-BR.js",
  "i18n/pt-PT.js",
  "i18n/ro-RO.js",
  "i18n/ru-RU.js",
  "i18n/rw-RW.js",
  "i18n/sd-PK.js",
  "i18n/si-LK.js",
  "i18n/sk-SK.js",
  "i18n/sl-SI.js",
  "i18n/so-SO.js",
  "i18n/sq-AL.js",
  "i18n/sr-RS.js",
  "i18n/su-ID.js",
  "i18n/sv-SE.js",
  "i18n/sw-KE.js",
  "i18n/ta-IN.js",
  "i18n/te-IN.js",
  "i18n/tg-TJ.js",
  "i18n/th-TH.js",
  "i18n/tk-TM.js",
  "i18n/tr-TR.js",
  "i18n/ug-CN.js",
  "i18n/uk-UA.js",
  "i18n/ur-PK.js",
  "i18n/uz-UZ.js",
  "i18n/vi-VN.js",
  "i18n/xh-ZA.js",
  "i18n/yo-NG.js",
  "i18n/zh-CN.js",
  "i18n/zh-TW.js",
  "i18n/zu-ZA.js",
  "l/zu-ZA.js"];
const API = /^\/api\//;

self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c =>
  /* One entry that answers with a redirect or a 404 fails addAll and with it the whole install, and a
     worker that never installs never activates, so the previous worker keeps serving and keeps writing
     its own cache. Cache each file on its own and let the rest survive a bad one. */
  Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: "reload" }))))
    .then(rs => { const bad = FILES.filter((f, i) => rs[i].status === "rejected");
      /* A console line is where nobody looks. Hand the list to the page so the app can say it, and keep
         it for the next worker to read too. */
      self.__precacheFailed = bad;
      if (bad.length) { try { self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: "precache-failed", files: bad }))); } catch (e) {} } }))
  .then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim().then(() => caches.keys())
  /* Claim first, then delete. Deleting before claiming leaves a window in which the old worker is
     still the controller and its next stale-while-revalidate write re-creates the cache that was
     just deleted - the old name comes back and the new worker looks like it never took over. */
  .then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); });

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  let u; try { u = new URL(req.url); } catch (err) { return; }
  if (u.origin !== location.origin) return;
  if (API.test(u.pathname)) return;
  if (u.pathname === "/sw.js") return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req).then(hit => hit || caches.match("./"))));
    return;
  }

  /* Two rules, because two kinds of file.
     Code must never be older than the HTML that asks for it: a cached app.js or language pack
     answers a request for a newer ?v=, and then the page runs this build's markup against last
     build's code - which is how a fix ships and changes nothing. So app.js, i18n.js, the packs
     and the shell scripts go to the network first and fall back to the cache only offline.
     Images, fonts and media keep the old cache-first path: a stale byte there is harmless and
     the speed is the point. Everything else matches with its search string intact. */
  const CODE = /(?:^|\/)(?:app|i18n|looks|lucid-[a-z]+|aethon-[a-z]+)\.js$|^\/l\/[a-z]{2,3}(?:-[A-Z]{2})?\.js$/i;
  /* cache: 'no-store' on every fetch that exists to check for newer bytes. A plain fetch() inside a
     service worker can be answered from the HTTP cache, so the request that is meant to replace an
     entry fetches the very bytes it is replacing: it looks like a working revalidation in every test
     and does nothing. Cold fetches behind a cache miss keep the default. */
  if (CODE.test(u.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => { const cp = r && r.ok ? r.clone() : null; if (cp) caches.open(C).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  const IMMUTABLE = /\.(?:png|ico|svg|webp|jpg|jpeg|woff2?|ttf|mp4|webmanifest)$/i;
  if (IMMUTABLE.test(u.pathname)) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) {
        fetch(req, { cache: 'no-store' }).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); }).catch(() => {});
        return hit;
      }
      return fetch(req).then(r => { const cp = r && r.ok ? r.clone() : null; if (cp) caches.open(C).then(c => c.put(req, cp)); return r; });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    if (hit) {
      fetch(req, { cache: 'no-store' }).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); }).catch(() => {});
      return hit;
    }
    return fetch(req).then(r => { const cp = r && r.ok ? r.clone() : null; if (cp) caches.open(C).then(c => c.put(req, cp)); return r; });
  }));
});
