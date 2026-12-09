import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE=process.env.BASE||'http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const server=BASE.includes('localhost')?spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}):null; if(server) await wait(900);
async function run(at){
 const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/tp-'+at+'-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
 const p=await b.newPage(); await p.setUserAgent(UA);
 await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
 await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
 const t0=Date.now();
 await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
 // wait until the Settings tile exists and is on screen
 let box=null;
 for(let i=0;i<80&&!box;i++){ try{ box=await p.evaluate(()=>{const el=[...document.querySelectorAll('button.app-icon')].find(e=>/Settings/i.test(e.textContent||'')); if(!el) return null; const b=el.getBoundingClientRect(); if(b.width<10) return null; return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),at:Math.round(performance.now())};}); }catch{} if(!box) await wait(50); }
 const nowAt=Date.now()-t0;
 while(Date.now()-t0<at) await wait(10);
 const overlay=await p.evaluate(()=>{const o=document.getElementById('cortexopen'); if(!o) return 'gone'; const cs=getComputedStyle(o); return cs.visibility==='hidden'||+cs.opacity===0?'gone':'up op='+cs.opacity;});
 const before=await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,400));
 await p.touchscreen.tap(box.x,box.y);
 await wait(1200);
 const after=await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,400));
 const win=await p.evaluate(()=>!!document.querySelector('[class*=win],[class*=sheet],[class*=panel],[class*=appview]'));
 await b.close();
 return {at, tileAt:box.at, tileSeenAt:nowAt, overlayAtTap:overlay, changed:before!==after, win, before:before.slice(0,120), after:after.slice(0,160)};
}
const a=await run(2500); const c=await run(700);
if(server) server.kill();
console.log('tap at 2500ms:', JSON.stringify(a,null,1));
console.log('tap at 700ms:', JSON.stringify(c,null,1));
