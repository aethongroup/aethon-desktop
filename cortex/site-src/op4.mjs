import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const prof='/tmp/prof4-'+Date.now();
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:prof,args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1');
  sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0');
  window.__s=[]; setInterval(()=>{const o=document.getElementById('cortexopen');
    const cs=o?getComputedStyle(o):null; const mk=o?o.querySelector('div[style*="background-image"]'):null;
    window.__s.push([Math.round(performance.now()), o?1:0, cs?+cs.opacity:-1, cs?cs.visibility:'-', mk?+getComputedStyle(mk).opacity:-1, o?Math.round(o.getBoundingClientRect().width):0]);},100);
});
await p.setCacheEnabled(false);
await p.setRequestInterception(true);
p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(4000); r.continue().catch(()=>{}); });
const t0=Date.now();
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000});
for(const ms of [400,1200]){ const dt=ms-(Date.now()-t0); if(dt>0) await wait(dt); await p.screenshot({path:`/tmp/op4-${ms}.png`}); }
await wait(2500);
const s=await p.evaluate(()=>window.__s.filter((_,i)=>i%3===0));
console.log(JSON.stringify(s));
await b.close();
