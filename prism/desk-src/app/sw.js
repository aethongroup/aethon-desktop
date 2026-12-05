const CACHE="prism-static-v88";
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(["index.html","manifest.webmanifest","icon-512.png","prism-intro.mp4","aethon-splash.js","aethon-auth.js","fonts/NotoSansKannada.ttf","fonts/NotoSansMyanmar.ttf","fonts/NotoSansKhmer.ttf"])).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  if(u.pathname.indexOf("/download")===0)return;
  if(e.request.mode==="navigate"){
    e.respondWith(
      fetch(e.request).then(r=>{
        if(r&&r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put("index.html",cp));}
        return r;
      }).catch(()=>caches.match("index.html"))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(hit=>{
      const net=fetch(e.request).then(r=>{
        if(r&&r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}
        return r;
      }).catch(()=>hit);
      return hit||net;
    })
  );
});
