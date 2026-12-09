// One screenshot per page load, taken at a page-time we ask for, so the shot is not drifting behind
// the clock the way a sequence of screenshots does.
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const prof='/tmp/prof5-'+Date.now();
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:prof,args:['--no-sandbox','--disable-gpu']});

async function one(name,delay,when){
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1');
    sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0');
  });
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(delay); r.continue().catch(()=>{}); });
  await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000});
  // wait in page time for the requested moment
  const pageT=await p.evaluate(async (when)=>{
    const now=()=>performance.now();
    const hidden=()=>{const o=document.getElementById('cortexopen'); if(!o) return true; const cs=getComputedStyle(o); return cs.visibility==='hidden'||+cs.opacity===0;};
    const chrome=()=>{const r=document.getElementById('root'); if(!r||r.hidden) return false; const s=document.getElementById('screen'); if(!s) return false; for(const c of s.children){const b=c.getBoundingClientRect(); if(b.width>0&&b.height>0) return true;} return false;};
    const until=when==='gone'?hidden:()=>now()>=when;
    const t0=now();
    while(!until()&&now()-t0<12000) await new Promise(r=>setTimeout(r,20));
    return {at:Math.round(now()), hidden:hidden(), chrome:chrome(), overlay:!!document.getElementById('cortexopen')};
  },when);
  await p.screenshot({path:`/tmp/op5-${name}.png`});
  const after=await p.evaluate(()=>({at:Math.round(performance.now())}));
  console.log(name,'delay='+delay,JSON.stringify(pageT),'shot-window',pageT.at,'-',after.at);
  await p.close();
}

await one('mark-at-1200',2500,1200);
await one('gone-normal','0','gone');
await one('gone-slow2s',2000,'gone');
await b.close();
