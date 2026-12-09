import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE=process.env.BASE||'http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=BASE.includes('localhost')?spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}):null; if(s) await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/wd-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
await wait(2500);
// open Settings
const tile=await p.evaluate(()=>{const el=[...document.querySelectorAll('button.app-icon')].find(e=>/Settings/i.test(e.textContent||'')); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
await p.touchscreen.tap(tile.x,tile.y);
await wait(1200);
const info=await p.evaluate(()=>{
  const w=document.querySelector('.window'); if(!w) return {win:false};
  const dots=[...w.querySelectorAll('.w-dots button')].map(b=>{const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); return {cls:b.className,x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),bg:cs.backgroundColor,text:(b.textContent||'').trim(),before:getComputedStyle(b,'::before').content};});
  const wr=w.getBoundingClientRect();
  return {win:true, cls:w.className, rect:[Math.round(wr.x),Math.round(wr.y),Math.round(wr.width),Math.round(wr.height)], dots, bodyTop:Math.round(w.querySelector('.w-body').getBoundingClientRect().y)};
});
console.log(JSON.stringify(info,null,1).slice(0,1200));
await p.screenshot({path:'/downloads/window/dots-390.png'}).catch(async()=>{await p.screenshot({path:'/tmp/dots-390.png'});});
await b.close(); if(s) s.kill();
