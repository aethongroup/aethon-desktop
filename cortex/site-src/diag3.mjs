import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE='http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/dg3-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
p.on('console',m=>{const t=m.text(); if(/datum|CSP|Refused|error/i.test(t)) console.log('CONSOLE', m.type(), t.slice(0,160));});
p.on('pageerror',e=>console.log('PAGEERROR', String(e).slice(0,160)));
p.on('requestfailed',r=>console.log('REQFAIL', r.url().slice(0,80), (r.failure()||{}).errorText));
p.on('response',r=>{if(r.url().includes('datumhq')) console.log('RESP', r.status(), r.url().slice(0,90));});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
await wait(2500);
console.log(JSON.stringify(await p.evaluate(()=>({
  datumFlag: !!window.__datumAccount, hasApi: !!window.DatumAccount, hasModal: !!window.AethonAuth,
  hosts: [...document.querySelectorAll('[data-datum-account]')].map(h=>({id:h.id, in: (h.closest('.os-status')?'strip':(h.closest('#topbar')?'topbar':'other')), kids:h.children.length})),
  btn: !!document.getElementById('datumAccountBtn'),
  cssInjected: !!document.getElementById('datum-account-css')
}))));
await b.close(); s.kill();
