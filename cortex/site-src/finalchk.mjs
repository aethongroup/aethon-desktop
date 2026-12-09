import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/fc-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const lang of ['en','ar']) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:842,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
  await wait(400);
  const early=await p.evaluate(()=>({legal:(document.querySelector('.os-legal')||{}).textContent}));
  await wait(2600);
  const late=await p.evaluate(()=>{const el=document.querySelector('.os-legal'); const slot=document.querySelector('[data-datum-legal]'); const acct=document.getElementById('datumAccountBtn');
    return {legal:el?el.textContent.replace(/\s+/g,' ').trim():null, dir:slot?slot.getAttribute('dir'):null, acct:acct?acct.textContent.trim():null, links:el?el.querySelectorAll('a').length:0};});
  console.log(lang,'400ms',JSON.stringify(early),'3s',JSON.stringify(late));
  await p.screenshot({path:'/downloads/glass/legal-'+lang+'.png'});
  await p.close();
}
await b.close(); srv.kill();
