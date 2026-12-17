const C='mahdy-almahdy-e5745df7141c';
/* The shell list is built from the same label the page stamps into its own asset URLs, so the two
   cannot disagree: a build that bumps the query also bumps the list, and no asset is left behind with
   a version the page no longer asks for. Typed numbers were why the header logo was missing from the
   shell and showed as a torn image on the first offline launch after every deploy. */
const V='almahdy-e5745df7141c';
const SHELL=['/','/manifest.webmanifest','/icon-192.png?v='+V,'/icon-512.png?v='+V,'/apple-touch-icon.png?v='+V,'/logo-hdr.png?v='+V,'/mark-512.png?v='+V,'/favicon-16.png?v='+V,'/favicon-32.png?v='+V,'/favicon.ico','/fonts/fonts.css','/fonts/cairo-arabic.woff2','/fonts/cairo-latin.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(SHELL.map(u=>fetch(u,{cache:'reload'}).then(r=>{if(r.ok)return c.put(u,r)}).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.pathname.startsWith('/api/')||u.origin!=location.origin)return;
const nav=(u.pathname=='/'||e.request.mode=='navigate');
const key=nav?'/':e.request.url;
const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(key,c))}return r});
const fall=()=>caches.match(key,{ignoreSearch:true}).then(r=>r||caches.match('/'));
if(nav){e.respondWith(net.catch(fall));return}
e.respondWith(Promise.race([net,new Promise((_,rej)=>setTimeout(()=>rej('t'),4000))]).catch(fall))});
