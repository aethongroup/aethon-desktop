import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE='http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/dg-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
for (const t of [500,1500,3000]) {
  await wait(t===500?500:t-500);
  const d=await p.evaluate(()=>{
    const host=document.querySelector('.os-status #tb-account'); const btn=document.getElementById('datumAccountBtn');
    const tb=document.getElementById('topbar'); const root=document.getElementById('root');
    return {host:!!host, hostConnected:host?host.isConnected:null, btn:!!btn, btnConnected:btn?btn.isConnected:null,
      btnParent: btn&&btn.parentElement?(btn.parentElement.id||btn.parentElement.tagName):null,
      topbarChildren: tb?tb.children.length:null, rootHidden: root?root.hidden:null,
      tbDisplay: tb?getComputedStyle(tb).display:null, btnRect: btn?JSON.stringify(btn.getBoundingClientRect().toJSON()):null,
      hasDatumScript: !!document.querySelector('script[src*="datum-account"]'),
      hostInStrip: !!document.querySelector('.os-status #tb-account'),
      statusDisplay: (()=>{const st=document.querySelector('.os-status'); return st?getComputedStyle(st).display:'none';})(),
      btnDisplay: btn?getComputedStyle(btn).display:null, btnCss: btn?btn.style.cssText.slice(0,120):null};
  });
  console.log(t, JSON.stringify(d));
}
await b.close(); s.kill();
