// slow-app cases: delay app.js so the app cannot paint, and watch what the opening screen does.
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const prof='/tmp/prof-'+Date.now();
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:prof,args:['--no-sandbox','--disable-gpu']});

async function one(name,delay,shots){
  const p=await b.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1');
    sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0');
    window.__rec={gone:null,chrome:null,chromeAtGone:null};
    const chromeUp=()=>{try{const r=document.getElementById('root');if(!r||r.hidden)return false;const s=document.getElementById('screen');if(!s)return false;for(const c of s.children){const b=c.getBoundingClientRect();if(b.width>0&&b.height>0)return true;}}catch(e){}return false;};
    setInterval(()=>{const t=Math.round(performance.now());const o=document.getElementById('cortexopen');
      if(o){const cs=getComputedStyle(o);const hidden=cs.visibility==='hidden'||+cs.opacity===0;
        if(!window.__rec.gone&&hidden){window.__rec.gone=t;window.__rec.chromeAtGone=chromeUp();}}
      if(!window.__rec.chrome&&chromeUp())window.__rec.chrome=t;},30);
  });
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{
    if(r.url().includes('/app.js')){ await wait(delay); }
    r.continue().catch(()=>{});
  });
  const t0=Date.now();
  await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(e=>errs.push('goto '+e.message.slice(0,50)));
  for(const ms of shots){ const dt=ms-(Date.now()-t0); if(dt>0) await wait(dt); await p.screenshot({path:`/tmp/op2-${name}-${ms}.png`}); }
  await wait(Math.max(0,delay+2600-(Date.now()-t0)));
  const rec=await p.evaluate(()=>window.__rec);
  console.log(name, 'appjs-delay='+delay, JSON.stringify({gone:rec.gone,chrome:rec.chrome,chromeAtGone:rec.chromeAtGone,errs:errs.slice(0,2)}));
  await p.close();
}

await one('slow4s',4000,[1200,2600,4600]);
await b.close();
