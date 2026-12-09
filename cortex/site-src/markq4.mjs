import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/mq2-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setViewport({width:1280,height:720,deviceScaleFactor:1});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.setCacheEnabled(false);
await p.setRequestInterception(true);
p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(5000); if(r.url().includes('cortex-mark.png')) await wait(5000); r.continue().catch(()=>{}); });
const nav=p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<40;i++){try{await p.evaluate(async()=>{while(performance.now()<1150) await new Promise(r=>setTimeout(r,20));});break;}catch(e){await wait(80)}}
const box=await p.evaluate(()=>{const o=document.getElementById('cortexopen');
 const mk=o?[...o.querySelectorAll('div')].find(x=>(getComputedStyle(x).backgroundImage||'').includes('data:image/webp')):null;
 if(!mk) return null; const r=mk.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),src:getComputedStyle(mk).backgroundImage.length};});
console.log('cortex mark box', JSON.stringify(box));
if(box) await p.screenshot({path:'/tmp/q-cortex-1280.png',clip:{x:Math.max(0,box.x+box.w/2-160),y:Math.max(0,box.y+box.h/2-160),width:320,height:320}});
await nav; await b.close();
