import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE=process.env.BASE||'http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=BASE.includes('localhost')?spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}):null; if(s) await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/vz-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
for(let i=0;i<120;i++){ await wait(100); const ok=await p.evaluate(()=>{const e=document.querySelector('#tb-account .datum-account-btn'); if(!e) return false; const r=e.getBoundingClientRect(); return r.width>20;}); if(ok) break; }
await wait(400);
await p.screenshot({path:'/downloads/account/final-control.png'});
const box=await p.evaluate(()=>{const e=document.querySelector('#tb-account .datum-account-btn'); const r=e.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
await p.touchscreen.tap(box.x,box.y);
for(let i=0;i<80;i++){ await wait(100); const ok=await p.evaluate(()=>!!document.querySelector('.aam .amd')); if(ok) break; }
await wait(500);
await p.screenshot({path:'/downloads/account/final-modal.png'});
const px=await p.evaluate(()=>{const d=document.querySelector('.amd'); const r=d.getBoundingClientRect(); return {w:Math.round(r.width),h:Math.round(r.height),x:Math.round(r.x),y:Math.round(r.y),bg:getComputedStyle(d).backgroundImage.slice(0,60),btn:getComputedStyle(document.querySelector('.aam .btn')).backgroundImage.slice(0,80)};});
await b.close(); if(s) s.kill();
console.log(JSON.stringify(px));
