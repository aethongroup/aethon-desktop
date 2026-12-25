/* Service worker: keeps the app shell on the device and swaps versions in place.
 *
 * VERSION is not typed here. build.sh writes it from app/version.json, the same file the page's
 * <meta name="build"> comes from, so the cache name and the page stamp always describe one build.
 * It was typed by hand until 15 Dec 2026 and said 1.5.11 while the page said 1.5.15: every deploy
 * then shipped identical sw.js bytes, the browser installed no new worker, and because this worker
 * is cache-first, a phone that had the shell kept serving it. A deploy the browser cannot tell
 * apart from the last one is not an update.
 */
const VERSION = "__BUILD__";
const CACHE = "alhayat-" + VERSION;
const SHELL = ["./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./content.js",
  "./sim.js",
  "./code.js",
  "./icons/word.svg",
  "./icons/excel.svg",
  "./icons/powerpoint.svg",
  "./icons/access.svg",
  "./icons/outlook.svg",
  "./i18n.js",
  "./manifest.webmanifest",
  "./brand/alhayat-mark.png",
  /* THE LIBRARY, BECAUSE THE BOOKS ARE THE POINT OF THE APP BEING INSTALLABLE. 34 chapters, their catalogue, the search
     index, the materials map and the three material stylesheets all sit on the device, so a shelf opens on a train with no
     network instead of coming up empty with no stylesheets. Measured: without these the shelf loaded offline with no
     material CSS and no data. */,
  "./library.js",
  "./lib/catalogue.json",
  "./lib/materials.json",
  "./lib/search-index.json",
  "./lib/mat/6-glass.css",
  "./lib/mat/7-magazine.css",
  "./lib/mat/8-lamp.css",
  "./lib/books/1.json",
  "./lib/books/2.json",
  "./lib/books/3.json",
  "./lib/books/4.json",
  "./lib/books/5.json",
  "./lib/books/6.json",
  "./lib/books/7.json",
  "./lib/books/8.json",
  "./lib/books/9.json",
  "./lib/books/10.json",
  "./lib/books/11.json",
  "./lib/books/12.json",
  "./lib/books/13.json",
  "./lib/books/14.json",
  "./lib/books/15.json",
  "./lib/books/16.json",
  "./lib/books/17.json",
  "./lib/books/18.json",
  "./lib/books/19.json",
  "./lib/books/20.json",
  "./lib/books/21.json",
  "./lib/books/22.json",
  "./lib/books/23.json",
  "./lib/books/24.json",
  "./lib/books/25.json",
  "./lib/books/26.json",
  "./lib/books/27.json",
  "./lib/books/28.json",
  "./lib/books/29.json",
  "./lib/books/30.json",
  "./lib/books/31.json",
  "./lib/books/32.json",
  "./lib/books/33.json",
  "./lib/books/34.json"];

self.addEventListener("install", (e) => {
  /* cache: "reload" so a fresh install never keeps a copy the HTTP cache still holds */
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (u) => {
      try { const r = await fetch(u, { cache: "reload" }); if (r && r.ok) await c.put(u, r); } catch {}
    }));
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith("version.json")) return;            // always ask the server
  if (url.pathname.indexOf("/.well-known/") === 0) return;      // and the app-links file: a stale copy of a fingerprint is worse than none
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res && res.ok) { const c = await caches.open(CACHE); c.put(e.request, res.clone()); }
      return res;
    } catch { return hit || Response.error(); }
  })());
});
