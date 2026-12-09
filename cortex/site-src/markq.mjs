import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/mq-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
// 1. the shared splash at a desktop window size, 1 CSS px = 1 px
let p=await b.newPage();
await p.setViewport({width:1280,height:800,deviceScaleFactor:1});
await p.goto('http://localhost:8899/__splash-test.html',{waitUntil:'domcontentloaded'});
await wait(700);
const s1=await p.evaluate(()=>{const d=[...document.querySelectorAll('div')].find(x=>(x.style.backgroundImage||'').includes('data:image/webp'));
 return d?{w:Math.round(d.getBoundingClientRect().width),h:Math.round(d.getBoundingClientRect().height),natural:(d.style.backgroundImage.length)}:null;});
await p.screenshot({path:'/tmp/q-splash-1280.png',clip:{x:440,y:200,width:400,height:400}});
console.log('shared splash mark box', JSON.stringify(s1));
await p.close();
// 2. CORTEX's overlay at a desktop viewport
p=await b.newPage();
await p.setViewport({width:1280,height:720,deviceScaleFactor:1});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.setCacheEnabled(false);
await p.setRequestInterception(true);
p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(4000); r.continue().catch(()=>{}); });
const nav=p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
for(let i=0;i<40;i++){try{await p.evaluate(async()=>{while(performance.now()<1100) await new Promise(r=>setTimeout(r,20));});break;}catch(e){await wait(80)}}
const s2=await p.evaluate(()=>{const d=[...document.querySelectorAll('div')].find(x=>(x.style.backgroundImage||'').includes('data:image/webp'));
 return d?{w:Math.round(d.parentElement.getBoundingClientRect().width),h:Math.round(d.parentElement.getBoundingClientRect().height)}:null;});
await p.screenshot({path:'/tmp/q-cortex-1280.png',clip:{x:490,y:210,width:300,height:300}});
console.log('cortex mark box', JSON.stringify(s2));
await nav; await b.close();
