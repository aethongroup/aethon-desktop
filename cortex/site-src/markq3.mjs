import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/mq3-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setViewport({width:1280,height:720,deviceScaleFactor:1});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.setCacheEnabled(false);
await p.setRequestInterception(true);
p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(5000); r.continue().catch(()=>{}); });
const nav=p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<40;i++){try{await p.evaluate(async()=>{while(performance.now()<1150) await new Promise(r=>setTimeout(r,20));});break;}catch(e){await wait(80)}}
console.log(JSON.stringify(await p.evaluate(()=>{
 const o=document.getElementById('cortexopen');
 return {t:Math.round(performance.now()), has:!!o, kids:o?o.children.length:0,
  anyWebp:[...document.querySelectorAll('*')].filter(e=>(getComputedStyle(e).backgroundImage||'').includes('webp')).length,
  bodyBg:getComputedStyle(document.body).backgroundColor};
})));
await p.screenshot({path:'/tmp/q-desktop-overlay.png'});
await nav; await b.close();
