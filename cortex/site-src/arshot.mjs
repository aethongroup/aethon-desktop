import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/ar-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const w of [360,390]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:w,height:Math.round(w*2.16),isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2800);
  const g=await p.evaluate(()=>{const gr=document.querySelector('.os-grid'); const cs=gr?getComputedStyle(gr):null;
    const ic=gr?[...gr.querySelectorAll('.app-icon')].slice(0,4).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width)];}):[];
    return {cols:cs?cs.gridTemplateColumns:null, dir:cs?cs.direction:null, gridW:gr?Math.round(gr.getBoundingClientRect().width):null, firstFour:ic,
      legal:document.querySelector('.os-legal')?document.querySelector('.os-legal').textContent.trim():null};});
  console.log(w, JSON.stringify(g));
  await p.screenshot({path:'/downloads/glass/ar-'+w+'.png'});
  await p.close();
}
// desktop footer text
const d=await b.newPage(); await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
await d.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.uiMode',JSON.stringify('desktop'));});
await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
console.log('desk legal', JSON.stringify(await d.evaluate(()=>{const l=document.querySelector('.os-legal');return l?l.textContent.trim():null;})));
await d.screenshot({path:'/downloads/glass/desk-home.png'});
await d.close(); await b.close(); srv.kill();
