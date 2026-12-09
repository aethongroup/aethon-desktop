import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/rc-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
for (const t of [3000, 8000, 15000]) { await wait(t===3000?3000:(t-((t===8000)?3000:8000)));
  const s=await p.evaluate(()=>{const btn=document.getElementById('datumAccountBtn'); return btn?btn.textContent.trim():'<none>';});
  console.log('t='+t+'ms label:', JSON.stringify(s)); }
await p.screenshot({path:'/downloads/glass/ar-home.png'});
await b.close(); srv.kill();
