import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function one(name,delay){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/p16-'+name+'-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(delay); r.continue().catch(()=>{}); });
  const nav=p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:90000}).catch(()=>{});
  let st=null;
  for(let i=0;i<100;i++){ try{ st=await p.evaluate(async()=>{
    const now=()=>performance.now();
    const chrome=()=>{const r=document.getElementById('root'); if(!r||r.hidden) return false; const s=document.getElementById('screen'); if(!s) return false; for(const c of s.children){const b=c.getBoundingClientRect(); if(b.width>0&&b.height>0) return true;} return false;};
    const gone=()=>{const o=document.getElementById('cortexopen'); if(!o) return true; const cs=getComputedStyle(o); return cs.visibility==='hidden'||+cs.opacity===0;};
    const t0=now(); let chromeAt=null, sizes=[];
    while(now()-t0<14000){
      if(!chromeAt&&chrome()) chromeAt=Math.round(now());
      const o=document.getElementById('cortexopen');
      const mk=o?o.querySelector('div[style*="inset:0"]'):null;
      if(o&&Math.round(now())%400<20) sizes.push([Math.round(now()), Math.round(o.children[o.children.length-1].getBoundingClientRect().width)]);
      if(gone()) break;
      await new Promise(r=>setTimeout(r,15));
    }
    return {chromeAt, goneAt:Math.round(now()), chromeAtGone:chrome(), sizes:sizes.slice(0,10)};
  }); break; }catch(e){ if(i===99) throw e; await wait(80);} }
  console.log(name,'app.js+'+delay+'ms', JSON.stringify(st));
  await nav; await b.close();
}
await one('normal','0');
await one('slow3.5s','3500');
await one('never','12000');
await b.close();
