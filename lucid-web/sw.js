const C = "v73w";
const FILES = ["./",
  "index.html",
  "viewer.html",
  "app.js",
  "i18n.js",
  "looks.css",
  "looks.js",
  "styles.css",
  "fonts.css",
  "lucid-device.js",
  "lucid-extras.js",
  "lucid-union.js",
  "aethon-auth.js",
  "aethon-splash.js",
  "manifest.webmanifest",
  "datum-mark-glyph.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "nunito-latin-500.woff2",
  "tajawal-arabic-500.woff2",
  "tajawal-arabic-700.woff2",
  "lucid-open-360.mp4",
  "lucid-open-512.mp4",
  "l/af-ZA.js",
  "l/am-ET.js",
  "l/ar-SA.js",
  "l/az-AZ.js",
  "l/be-BY.js",
  "l/bg-BG.js",
  "l/bn-BD.js",
  "l/bs-BA.js",
  "l/ca-ES.js",
  "l/ceb-PH.js",
  "l/cs-CZ.js",
  "l/cy-GB.js",
  "l/da-DK.js",
  "l/de-DE.js",
  "l/el-GR.js",
  "l/eo.js",
  "l/es-ES.js",
  "l/et-EE.js",
  "l/eu-ES.js",
  "l/fa-IR.js",
  "l/fi-FI.js",
  "l/fil-PH.js",
  "l/fr-FR.js",
  "l/ga-IE.js",
  "l/gl-ES.js",
  "l/gu-IN.js",
  "l/ha-NG.js",
  "l/he-IL.js",
  "l/hi-IN.js",
  "l/hr-HR.js",
  "l/ht-HT.js",
  "l/hu-HU.js",
  "l/hy-AM.js",
  "l/id-ID.js",
  "l/ig-NG.js",
  "l/is-IS.js",
  "l/it-IT.js",
  "l/ja-JP.js",
  "l/jv-ID.js",
  "l/ka-GE.js",
  "l/kk-KZ.js",
  "l/km-KH.js",
  "l/kn-IN.js",
  "l/ko-KR.js",
  "l/ku-TR.js",
  "l/ky-KG.js",
  "l/la.js",
  "l/lb-LU.js",
  "l/lo-LA.js",
  "l/lt-LT.js",
  "l/lv-LV.js",
  "l/mg-MG.js",
  "l/mk-MK.js",
  "l/ml-IN.js",
  "l/mn-MN.js",
  "l/mr-IN.js",
  "l/ms-MY.js",
  "l/mt-MT.js",
  "l/my-MM.js",
  "l/nb-NO.js",
  "l/ne-NP.js",
  "l/nl-NL.js",
  "l/pa-IN.js",
  "l/pl-PL.js",
  "l/ps-AF.js",
  "l/pt-BR.js",
  "l/pt-PT.js",
  "l/ro-RO.js",
  "l/ru-RU.js",
  "l/rw-RW.js",
  "l/sd-PK.js",
  "l/si-LK.js",
  "l/sk-SK.js",
  "l/sl-SI.js",
  "l/so-SO.js",
  "l/sq-AL.js",
  "l/sr-RS.js",
  "l/su-ID.js",
  "l/sv-SE.js",
  "l/sw-KE.js",
  "l/ta-IN.js",
  "l/te-IN.js",
  "l/tg-TJ.js",
  "l/th-TH.js",
  "l/tk-TM.js",
  "l/tr-TR.js",
  "l/ug-CN.js",
  "l/uk-UA.js",
  "l/ur-PK.js",
  "l/uz-UZ.js",
  "l/vi-VN.js",
  "l/xh-ZA.js",
  "l/yo-NG.js",
  "l/zh-CN.js",
  "l/zh-TW.js",
  "l/zu-ZA.js"];
const API = /^\/api\//;

self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });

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
  if (CODE.test(u.pathname)) {
    e.respondWith(fetch(req).then(r => { if (r && r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  const IMMUTABLE = /\.(?:png|ico|svg|webp|jpg|jpeg|woff2?|ttf|mp4|webmanifest)$/i;
  if (IMMUTABLE.test(u.pathname)) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) {
        fetch(req).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); }).catch(() => {});
        return hit;
      }
      return fetch(req).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); return r; });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    if (hit) {
      fetch(req).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); }).catch(() => {});
      return hit;
    }
    return fetch(req).then(r => { if (r && r.ok) caches.open(C).then(c => c.put(req, r.clone())); return r; });
  }));
});
