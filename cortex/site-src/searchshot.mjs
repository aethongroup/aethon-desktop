import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
for (const lang of ['en','ar']) {
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(l=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);sessionStorage.setItem('omni.unlocked','1')},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2',timeout:20000});await wait(1600);
 await p.evaluate(()=>window.__omni.wm.openApp('search'));await wait(900);
 await p.screenshot({path:`/tmp/search-${lang}.png`});
 const t=await p.evaluate(()=>{const w=[...document.querySelectorAll('.window')].pop()||document.body;return w.innerText.replace(/\s+/g,' ').slice(0,120)});
 console.log(lang,'|',JSON.stringify(t),'errs',errs.length);
 await b.close();
}
