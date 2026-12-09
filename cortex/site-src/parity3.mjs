import puppeteer from 'puppeteer-core';
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const mode = process.argv[2];                 // pkg | live
const ROOT = '/tmp/apk/assets';
const types = { '.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.mp4':'video/mp4','.txt':'text/plain' };
let srv = null;
if (mode === 'pkg') {
  srv = http.createServer(async (req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
    try{ const b=await readFile(path.join(ROOT,p)); res.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'}); res.end(b);}catch{ const b=await readFile(path.join(ROOT,'index.html')); res.writeHead(200,{'content-type':'text/html'}); res.end(b);} });
  await new Promise(r=>srv.listen(8801,'127.0.0.1',r));
}
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage(); p.setDefaultTimeout(6000);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{ localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.lang','en'); });
await p.goto(mode==='pkg'?'http://127.0.0.1:8801/':'https://cortex-datum.pages.dev/',{waitUntil:'domcontentloaded',timeout:60000});
await new Promise(r=>setTimeout(r,5000));
const names = await p.evaluate(()=>[...document.querySelectorAll('.app-icon')].map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()));
const out = { build: await p.evaluate(()=>document.querySelector('meta[name=build]')?.content||null), apps:{} };
for (const n of names){
  try{
    await p.evaluate((n)=>{ const t=[...document.querySelectorAll('.app-icon')].find(e=>(e.textContent||'').replace(/\s+/g,' ').trim()===n); if(t) t.click(); }, n);
    await new Promise(r=>setTimeout(r,1300));
    out.apps[n] = await p.evaluate(()=>{ const w=document.querySelector('.window')||document.body; const txt=(e)=>(e.textContent||'').replace(/\s+/g,' ').trim();
      return { btns:[...w.querySelectorAll('button')].map(txt).filter(t=>t&&t.length<32),
               fields:[...w.querySelectorAll('input,textarea,select')].map(e=>(e.type||e.tagName)+':'+(e.placeholder||e.name||'')).filter(Boolean),
               heads:[...w.querySelectorAll('h1,h2,h3,.row,.tabs button')].map(txt).filter(t=>t&&t.length<40).slice(0,12) }; });
    await p.keyboard.press('Escape'); await new Promise(r=>setTimeout(r,500));
  }catch(e){ out.apps[n]={error:String(e).slice(0,50)}; }
}
await b.close(); if (srv) srv.close();
await writeFile('/tmp/parity-'+mode+'.json', JSON.stringify(out));
console.log(mode, 'build', out.build, 'apps', Object.keys(out.apps).length);
