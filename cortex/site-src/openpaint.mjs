// v5.146: the opening screen must leave when the app's chrome is painted, not on a clock.
// Records, per case: when the overlay became invisible, whether app chrome was up at that moment,
// and for the blocked cases it keeps screenshots at fixed wall times.
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});

async function one(name,{lang='en',block=0,blockAt=150,shots=[]}){
  const p=await b.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument((lang,block,blockAt)=>{
    localStorage.setItem('omni.lang',lang); localStorage.setItem('omni.welcome','1');
    sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0');
    window.__rec={t0:performance.now(),gone:null,chrome:null,chromeAtGone:null,vis:[]};
    const chromeUp=()=>{try{const r=document.getElementById('root');if(!r||r.hidden)return false;const s=document.getElementById('screen');if(!s)return false;for(const c of s.children){const b=c.getBoundingClientRect();if(b.width>0&&b.height>0)return true;}}catch(e){}return false;};
    setInterval(()=>{const t=Math.round(performance.now());const o=document.getElementById('cortexopen');
      if(o){const cs=getComputedStyle(o);const hidden=cs.visibility==='hidden'||+cs.opacity===0;
        if(!window.__rec.gone&&hidden){window.__rec.gone=t;window.__rec.chromeAtGone=chromeUp();}
        if(window.__rec.vis.length<40&&t%100<40)window.__rec.vis.push([t,+cs.opacity]);}
      if(!window.__rec.chrome&&chromeUp())window.__rec.chrome=t;},30);
    if(block)setTimeout(()=>{const s=Date.now();while(Date.now()-s<block);},blockAt);
  },lang,block,blockAt);
  const t0=Date.now();
  await p.goto(BASE+'/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000}).catch(e=>errs.push('goto '+e.message.slice(0,60)));
  for(const ms of shots){ const dt=ms-(Date.now()-t0); if(dt>0) await wait(dt); await p.screenshot({path:`/tmp/op-${name}-${ms}.png`}); }
  await wait(Math.max(0,4200-(Date.now()-t0)));
  const rec=await p.evaluate(()=>window.__rec);
  console.log(name, JSON.stringify({gone:rec.gone,chrome:rec.chrome,chromeAtGone:rec.chromeAtGone,errs:errs.slice(0,2)}));
  await p.close();
}

await one('en-normal',{lang:'en'});
await one('ar-normal',{lang:'ar'});
await one('block2s',{lang:'en',block:2000,blockAt:150,shots:[1200,2600]});
await one('block3s',{lang:'en',block:3200,blockAt:150,shots:[1200,2600,3400]});
await b.close();
