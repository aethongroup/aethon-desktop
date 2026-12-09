// fresh browser per case (no service worker carry-over), one screenshot each
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));

async function one(name,delay,atMs){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/p6-'+name+'-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1');
    sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0');
    window.__mark=performance.now();
  });
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(delay); r.continue().catch(()=>{}); });
  await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000});
  const before=await p.evaluate(()=>Math.round(performance.now()));
  if(atMs>before) await wait(atMs-before);
  await p.screenshot({path:`/tmp/op6-${name}.png`});
  const after=await p.evaluate(()=>({at:Math.round(performance.now()),hidden:(()=>{const o=document.getElementById('cortexopen');if(!o)return true;const cs=getComputedStyle(o);return cs.visibility==='hidden'||+cs.opacity===0;})(),chrome:(()=>{const r=document.getElementById('root');if(!r||r.hidden)return false;const s=document.getElementById('screen');if(!s)return false;for(const c of s.children){const b=c.getBoundingClientRect();if(b.width>0&&b.height>0)return true;}return false;})()}));
  console.log(name,'delay='+delay,'page-time at shot',before,'-',after.at,JSON.stringify(after));
  await b.close();
}

await one('mark-slow',6000,800);
await one('gone-normal',0,1500);
await b.close();
