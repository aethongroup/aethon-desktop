var SW = `/* The cache name is the build the page reports, read from /version.json at install. A fixed name meant
   a new build kept writing into the old cache, and the old entries were only cleared when this file
   itself changed. Reading the build makes every deploy a new cache, and activate deletes the rest. */
let V=null;
async function cacheName(){ if(V) return V; try{ const r=await fetch('/version.json',{cache:'no-store'}); const j=await r.json(); V='sentrix-shell-'+String(j.build||'unknown'); }catch(e){ V='sentrix-shell-unknown'; } return V; }
const SHELL=['/icon-192.png?v=3','/icon-512.png?v=3','/icon-maskable.png?v=3','/apple-touch-icon.png?v=3','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(cacheName().then(n=>caches.open(n)).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(cacheName().then(n=>caches.keys().then(k=>Promise.all(k.filter(x=>x!==n).map(x=>caches.delete(x))))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/hooks/')||u.pathname.startsWith('/c/')||u.pathname.startsWith('/i18n/')||u.pathname==='/connect'||u.pathname==='/logout')return;
 if(r.mode==='navigate'||u.pathname==='/'){
 e.respondWith(fetch(r).then(async res=>{const cp=res.clone();caches.open(await cacheName()).then(c=>c.put('/',cp));return res}).catch(()=>caches.match('/').then(m=>m||new Response('Offline',{status:503}))));
 return;
 }
 /* Network first, cache only as the offline fallback. The old branch answered every non-navigation
    GET from the cache and never revalidated, so the shell files (icons, manifest) could go stale
    until the worker itself changed. Online, the network answers; offline, the pre-cached shell does. */
 e.respondWith(fetch(r).catch(()=>caches.match(r).then(m=>m||new Response('Offline',{status:503}))));
});`;