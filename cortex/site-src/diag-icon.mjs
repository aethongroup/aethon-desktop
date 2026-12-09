import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/dg-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2600);
const chain=await p.evaluate(()=>{
  const tile=document.querySelector('.app-icon .itile')||document.querySelector('.itile');
  const out=[]; let el=tile;
  while(el && el!==document.documentElement){ const c=getComputedStyle(el);
    out.push({el:el.tagName.toLowerCase()+'.'+(el.className||'').toString().slice(0,60), bg:c.backgroundImage.slice(0,60), bgc:c.backgroundColor, sh:c.boxShadow.slice(0,50), br:c.borderRadius});
    el=el.parentElement; }
  return out;
});
console.log(JSON.stringify(chain,null,1));
await b.close(); s.kill();
