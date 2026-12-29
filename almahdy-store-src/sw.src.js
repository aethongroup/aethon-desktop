/* THE CACHE IS NAMED AFTER THE PAGE IT HOLDS, NOT AFTER THE VERSION IT BELONGS TO.
   It was mahdy-__BUILD__ - the label - and a label only moves when the version does, so two deploys under one
   version produced a worker with the same name, the same bytes and the same cache: the browser had nothing to
   install and kept serving the page it already had. Measured 2026-12-29 on production: a returning browser ran
   the previous page while the store served the fixed one, and only unregistering the worker cleared it. The
   hash is index.html's own, written by build.py after the page is built, so any change to the page moves the
   name, installs a new worker and drops the old cache in activate. */
const C='mahdy-__BUILD__-__PAGEHASH__';
/* The shell list is built from the same label the page stamps into its own asset URLs, so the two
   cannot disagree: a build that bumps the query also bumps the list, and no asset is left behind with
   a version the page no longer asks for. Typed numbers were why the header logo was missing from the
   shell and showed as a torn image on the first offline launch after every deploy. */
const V='__BUILD__';
const SHELL=['/','/manifest.webmanifest','/icon-192.png?v='+V,'/icon-512.png?v='+V,'/apple-touch-icon.png?v='+V,'/logo-hdr.png?v='+V,'/mark-512.png?v='+V,'/favicon-16.png?v='+V,'/favicon-32.png?v='+V,'/favicon.ico','/fonts/fonts.css','/fonts/cairo-arabic.woff2','/fonts/cairo-latin.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(SHELL.map(u=>fetch(u,{cache:'reload'}).then(r=>{if(r.ok)return c.put(u,r)}).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.pathname.startsWith('/api/')||u.origin!=location.origin)return;
const nav=(u.pathname=='/'||e.request.mode=='navigate');
/* THE QUERY IS PART OF THE KEY. It was nav?'/':url, so every navigation collapsed to one entry and the
   fallback matched with ignoreSearch - which meant a ?demo URL could be answered, offline or on a slow
   network, by the cached page fetched for plain '/', and the demo link lost its flag to a cache that could
   not tell the two apart. The page is identical for every query string today, so nothing was crossed yet;
   the key was wrong anyway, and a link that carries meaning in its query is exactly the case that punishes it. */
const key=nav?(u.pathname+(u.search||'')):e.request.url;
const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(key,c))}return r});
/* exact first, then the bare path, then the shell: a demo load that was never cached still gets the app,
   but it no longer silently stands in for the demo page itself. */
const fall=()=>caches.match(key).then(r=>r||caches.match(u.pathname)).then(r=>r||caches.match('/'));
if(nav){e.respondWith(net.catch(fall));return}
e.respondWith(Promise.race([net,new Promise((_,rej)=>setTimeout(()=>rej('t'),4000))]).catch(fall))});
