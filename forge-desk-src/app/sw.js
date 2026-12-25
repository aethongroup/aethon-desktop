const C="forge-v735a457";
/* English - the app's fixed default - is precached at install, so an installed app opened offline still
   speaks the language it opens in. The device's language is not read here: a service worker that
   precached whatever the device said was the same device detection the app itself no longer does (his
   rule, 2026-12-25). Any other language the person picks is cached by the fetch handler below, the first
   time it is used. */
const BASE=["/","/icons/forge.svg","/icons/forge-192.png","/manifest.webmanifest","/fonts/plex-arabic-400.woff2","/fonts/plex-arabic-700.woff2","/datum-mark.svg","/datum-mark-mono-dark.svg"];
const LANGS=["/i18n/en.json"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(BASE).then(()=>Promise.all(LANGS.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting())));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/"))return;
 e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match("/"))));
});
