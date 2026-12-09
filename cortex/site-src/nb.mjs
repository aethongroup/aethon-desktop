import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const [n,w,h] of [['p',412,860],['land',800,360]]){
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1.4});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.homeScroll','"pages"')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
const glass=()=>p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.bottom>innerHeight-70&&r.width>150&&r.height>6&&r.height<90&&s.display!=='none'&&s.visibility!=='hidden'&&(s.backdropFilter!=='none'||s.backgroundColor!=='rgba(0, 0, 0, 0)')&&!e.closest('.pg-track')}).map(e=>e.tagName+'#'+e.id+'.'+e.className));
console.log(n,'home glass at bottom:',JSON.stringify(await glass()));
console.log(JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('#topbar > *')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.id))));
await p.screenshot({path:`/tmp/nb-${n}.png`});
await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(900);
console.log(n,'window glass at bottom:',JSON.stringify(await glass())); await p.screenshot({path:`/tmp/nb-${n}-win.png`}); await p.close();}
await b.close();
