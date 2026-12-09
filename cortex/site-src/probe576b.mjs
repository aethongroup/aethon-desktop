import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://localhost:8899';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?lang=en&cb='+Date.now(),{waitUntil:'networkidle2',timeout:45000});
await wait(2600);
await p.evaluate(()=>window.__omni.wm.openApp('accounts'));
const m=()=>p.evaluate(()=>{const g=document.querySelector('.grid-2');if(!g)return null;const cs=getComputedStyle(g);const i=document.querySelector('#di-email');const w=g.closest('.window');return{t:Math.round(performance.now()),win:Math.round(w.getBoundingClientRect().width),grid:Math.round(g.getBoundingClientRect().width),cols:cs.gridTemplateColumns,inp:i?Math.round(i.getBoundingClientRect().width):null};});
for(const d of [650,300,500,1000,2000]){await wait(d);console.log(JSON.stringify(await m()));}
await b.close();
