import puppeteer from 'puppeteer-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const ROOT = '/tmp/apk/assets';
const types = { '.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.mp4':'video/mp4','.txt':'text/plain' };
const srv = http.createServer(async (req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  try{ const b=await readFile(path.join(ROOT,p)); res.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'}); res.end(b);}catch{ const b=await readFile(path.join(ROOT,'index.html')); res.writeHead(200,{'content-type':'text/html'}); res.end(b);} });
await new Promise(r=>srv.listen(8801,'127.0.0.1',r));
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage'] });

async function sweep(url){
  const p = await b.newPage(); p.setDefaultTimeout(8000);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{ localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.lang','en'); });
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
  await new Promise(r=>setTimeout(r,5000));
  const names = await p.evaluate(()=>[...document.querySelectorAll('.app-icon')].map(e=>(e.textContent||'').replace(/\s+/g,' ').trim()));
  const out = {};
  for (const n of names){
    try{
      await p.evaluate((n)=>{ const t=[...document.querySelectorAll('.app-icon')].find(e=>(e.textContent||'').replace(/\s+/g,' ').trim()===n); if(t) t.click(); }, n);
      await new Promise(r=>setTimeout(r,1600));
      out[n] = await p.evaluate(()=>{
        const w = document.querySelector('.window') || document.body;
        const txt=(e)=>(e.textContent||'').replace(/\s+/g,' ').trim();
        return { btns:[...w.querySelectorAll('button')].map(txt).filter(t=>t&&t.length<32),
                 fields:[...w.querySelectorAll('input,textarea,select')].map(e=>(e.type||e.tagName)+':'+(e.placeholder||e.name||'')).filter(Boolean),
                 heads:[...w.querySelectorAll('h1,h2,h3,.row,.tabs button')].map(txt).filter(t=>t&&t.length<40).slice(0,14) };
      });
      await p.keyboard.press('Escape');
      await new Promise(r=>setTimeout(r,700));
    }catch(e){ out[n] = { error: String(e).slice(0,60) }; }
  }
  await p.close(); return out;
}
const pkg = await sweep('http://127.0.0.1:8801/');
const live = await sweep('https://cortex-datum.pages.dev/');
srv.close(); await b.close();
let diffs = 0;
for (const app of Object.keys(live)){
  const a = JSON.stringify(pkg[app]||null), c = JSON.stringify(live[app]||null);
  if (a !== c){ diffs++; console.log('DIFF ' + app); console.log('  packaged ' + a.slice(0,300)); console.log('  live     ' + c.slice(0,300)); }
}
console.log('apps compared: ' + Object.keys(live).length + ', differing: ' + diffs);
