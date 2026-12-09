// cold-after-install vs warm: same profile, two launches.
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE;
if (!BASE) {
  console.error('FAIL: BASE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: BASE=https://<deployment>.cortex-datum.pages.dev node launchcold.mjs');
  process.exit(1);
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const prof='/tmp/cold-'+Date.now();
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:prof,args:['--no-sandbox','--disable-gpu']});
async function launch(n,cold){
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  if(cold) await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto(BASE+'/',{waitUntil:'domcontentloaded',timeout:60000});
  const t=await p.evaluate(async()=>{
    const chrome=()=>{const r=document.getElementById('root'); if(!r||r.hidden) return false; const s=document.getElementById('screen'); if(!s) return false; for(const c of s.children){const b=c.getBoundingClientRect(); if(b.width>0&&b.height>0) return true;} return false;};
    const gone=()=>{const o=document.getElementById('cortexopen'); if(!o) return true; const cs=getComputedStyle(o); return cs.visibility==='hidden'||+cs.opacity===0;};
    const t0=performance.now();
    while(!chrome()&&performance.now()-t0<15000) await new Promise(r=>setTimeout(r,15));
    const chromeAt=Math.round(performance.now());
    while(!gone()&&performance.now()-t0<15000) await new Promise(r=>setTimeout(r,15));
    const goneAt=Math.round(performance.now());
    const paints=performance.getEntriesByType('paint').map(e=>({n:e.name,t:Math.round(e.startTime)}));
    const nav=performance.getEntriesByType('navigation')[0]||{};
    return {chromeAt,goneAt,paints,nav:{ttfb:Math.round(nav.responseStart||0),dcl:Math.round(nav.domContentLoadedEventEnd||0),load:Math.round(nav.loadEventEnd||0)}};
  });
  console.log(n, cold?'cold':'warm', JSON.stringify(t));
  await p.close();
}
await launch(1,true);
await launch(2,false);
await b.close();
