import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE=process.env.BASE||'http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=BASE.includes('localhost')?spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}):null; if(s) await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/sh-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const theme of ['dark','light']) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((th)=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.theme',th);},theme);
  await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
  await wait(2600);
  await p.evaluate((th)=>{try{document.body.dataset.theme=th;}catch(e){}},theme);
  await wait(600);
  await p.screenshot({path:'/downloads/glass/home-'+theme+'.png'});
  // open a window over the wallpaper
  const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('button.app-icon')].find(e=>/Settings/i.test(e.textContent||'')); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
  await p.touchscreen.tap(t.x,t.y); await wait(2600);
  await p.screenshot({path:'/downloads/glass/window-'+theme+'.png'});
  await p.close();
}
await b.close(); if(s) s.kill();
console.log('shots done');
