import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
for (const lang of ['en','ar']) {
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
 await p.setUserAgent(UA);await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(l=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);sessionStorage.setItem('omni.unlocked','1')},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2',timeout:20000});await wait(1800);
 await p.evaluate(()=>window.__omni.wm.openApp('cloud'));await wait(1500);
 await p.screenshot({path:`/tmp/cloud-${lang}.png`});
 const r=await p.evaluate(()=>{const t=document.body.innerText.replace(/\s+/g,' ');return {len:t.length,eng:[...new Set((t.match(/\b[A-Za-z]{4,}\b/g)||[]))].slice(0,10),head:t.slice(0,90)}});
 console.log(lang,'len',r.len,'ENG',JSON.stringify(r.eng),'|',JSON.stringify(r.head),'errs',errs.length,errs.slice(0,1));
 await p.close();
}
await b.close();
