import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const lang of ['en','ar']){
const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument((l)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('theme','frost');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l)},lang);
await p.goto(process.env.U||'http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2500);
await p.screenshot({path:`/tmp/f-home-${lang}.png`});
for(const id of ['calc','settings','store']){ await p.evaluate(id=>{window.__omni.wm.openApp(id)},id); await wait(900); await p.screenshot({path:`/tmp/f-${id}-${lang}.png`}); await p.evaluate(()=>document.querySelectorAll('.w-close').forEach(c=>c.click())); await wait(400);}
console.log(lang,JSON.stringify(e)); await p.close();}
await b.close();
