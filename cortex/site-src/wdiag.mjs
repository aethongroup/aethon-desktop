import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE='http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/wdi-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
await wait(2400);
const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('button.app-icon')].find(e=>/Settings/i.test(e.textContent||'')); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
await p.touchscreen.tap(t.x,t.y); await wait(3000);
console.log(JSON.stringify(await p.evaluate(()=>{
  const d=document.querySelector('.w-dots .w-close'); if(!d) return {none:true};
  const cs=getComputedStyle(d); const r=d.getBoundingClientRect();
  const stack=document.elementsFromPoint(r.x+r.width/2, r.y+r.height/2).slice(0,6).map(e=>({t:e.tagName.toLowerCase(),c:(e.className||'').toString().slice(0,28),id:e.id,pe:getComputedStyle(e).pointerEvents,z:getComputedStyle(e).zIndex}));
  const hit=document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
  const tb=document.querySelector('.titlebar'); const tcs=tb?getComputedStyle(tb):null;
  const w=document.querySelector('.window'); const wcs=getComputedStyle(w);
  return {vis:cs.visibility, op:cs.opacity, disp:cs.display, bg:cs.backgroundColor, color:cs.color, z:cs.zIndex,
    rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
    hit:hit?(hit.id||hit.className||hit.tagName).toString().slice(0,40):'none', stack,
    tb:{disp:tcs.display,pos:tcs.position,z:tcs.zIndex,ov:tcs.overflow,h:tcs.height,bg:tcs.backgroundColor},
    win:{z:wcs.zIndex,pos:wcs.position,ov:wcs.overflow},
    bodyFirstChild: (()=>{const bd=w.querySelector('.w-body'); const c=bd&&bd.firstElementChild; return c?{cls:(c.className||'').toString().slice(0,30),pos:getComputedStyle(c).position,z:getComputedStyle(c).zIndex}:null;})()};
})));
await p.screenshot({path:'/tmp/clip.png', clip:{x:0,y:0,width:140,height:44}});
await b.close(); s.kill();
