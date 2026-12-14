const CACHE="prism-static-vunstamped";
/* Which paths are code: a stale copy of any of these is a stale app. */
const CODE=/\.(?:js|mjs|json|css|webmanifest)$/i;

self.addEventListener("install",e=>{
  /* cache.addAll() fetches through the browser, and a plain fetch can be answered from the HTTP cache.
     That is how a new cache ends up holding the previous deploy's page: the name moves, the bytes do not.
     Fetch every precache entry with cache:"no-store" and put it ourselves; fail the install if one is not ok. */
e.waitUntil(caches.open(CACHE).then(c=>Promise.all(["index.html","soft-glass.css","manifest.webmanifest","icon-512.png","prism-intro.mp4","prism-open.js","prism-mark-inline.js","prism-mark.png","fonts/NotoSansKannada.ttf","fonts/NotoSansMyanmar.ttf","fonts/NotoSansKhmer.ttf","fonts/g/poppins-latin-400.woff2","fonts/g/poppins-latin-ext-400.woff2","fonts/g/poppins-latin-700.woff2","fonts/g/poppins-latin-ext-700.woff2","fonts/g/poppins-latin-900.woff2","fonts/g/poppins-latin-ext-900.woff2","fonts/g/montserrat-latin-400.woff2","fonts/g/montserrat-latin-ext-400.woff2","fonts/g/montserrat-latin-700.woff2","fonts/g/montserrat-latin-ext-700.woff2","fonts/g/montserrat-latin-900.woff2","fonts/g/montserrat-latin-ext-900.woff2","fonts/g/bebas-neue-latin-400.woff2","fonts/g/bebas-neue-latin-ext-400.woff2","fonts/g/oswald-latin-400.woff2","fonts/g/oswald-latin-ext-400.woff2","fonts/g/oswald-latin-700.woff2","fonts/g/oswald-latin-ext-700.woff2","fonts/g/playfair-display-latin-400.woff2","fonts/g/playfair-display-latin-ext-400.woff2","fonts/g/playfair-display-latin-700.woff2","fonts/g/playfair-display-latin-ext-700.woff2","fonts/g/playfair-display-latin-900.woff2","fonts/g/playfair-display-latin-ext-900.woff2","fonts/g/lobster-latin-400.woff2","fonts/g/lobster-latin-ext-400.woff2","fonts/g/cairo-arabic-400.woff2","fonts/g/cairo-latin-400.woff2","fonts/g/cairo-latin-ext-400.woff2","fonts/g/cairo-arabic-700.woff2","fonts/g/cairo-latin-700.woff2","fonts/g/cairo-latin-ext-700.woff2","fonts/g/cairo-arabic-900.woff2","fonts/g/cairo-latin-900.woff2","fonts/g/cairo-latin-ext-900.woff2","fonts/g/amiri-arabic-400.woff2","fonts/g/amiri-latin-400.woff2","fonts/g/amiri-latin-ext-400.woff2","fonts/g/amiri-arabic-700.woff2","fonts/g/amiri-latin-700.woff2","fonts/g/amiri-latin-ext-700.woff2","fonts/g/audiowide-latin-ext-400.woff2","fonts/g/audiowide-latin-400.woff2","fonts/g/exo2-cyrillic-ext-400.woff2","fonts/g/exo2-cyrillic-400.woff2","fonts/g/exo2-vietnamese-400.woff2","fonts/g/exo2-latin-ext-400.woff2","fonts/g/exo2-latin-400.woff2","fonts/g/exo2-cyrillic-ext-700.woff2","fonts/g/exo2-cyrillic-700.woff2","fonts/g/exo2-vietnamese-700.woff2","fonts/g/exo2-latin-ext-700.woff2","fonts/g/exo2-latin-700.woff2","fonts/g/tajawal-arabic-400.woff2","fonts/g/tajawal-latin-400.woff2","fonts/g/tajawal-arabic-700.woff2","fonts/g/tajawal-latin-700.woff2","fonts/g/tajawal-arabic-800.woff2","fonts/g/tajawal-latin-800.woff2"].map(u=>fetch(u,{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("precache "+u+" "+r.status);return c.put(u,r);})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  if(u.pathname.indexOf("/download")===0)return;
  /* /api/ is live state: never let the cache answer it. */
  if(u.pathname.indexOf("/api/")===0)return;
  if(e.request.mode==="navigate"){
    e.respondWith(
      fetch(e.request,{cache:"no-store"}).then(r=>{
        if(r&&r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put("index.html",cp));}
        return r;
      }).catch(()=>caches.match("index.html"))
    );
    return;
  }
  /* Code is network-first: a deploy has to reach a returning user on the load it happens, not the
     one after. The old cache-first branch answered every same-origin GET from the cache and only
     revalidated behind the response, so index.html (network-first) arrived new while the app code
     and the i18n packs beside it were still the previous deploy's. */
  if(CODE.test(u.pathname)){
    e.respondWith(
      fetch(e.request,{cache:"no-store"}).then(r=>{
        if(r&&r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}
        return r;
      }).catch(()=>caches.match(e.request))
    );
    return;
  }
  /* Images, fonts and media: cache-first, where a stale copy is harmless and the offline case matters. */
  e.respondWith(
    caches.match(e.request).then(hit=>{
      if(hit)return hit;
      return fetch(e.request).then(r=>{
        if(r&&r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}
        return r;
      });
    })
  );
});
