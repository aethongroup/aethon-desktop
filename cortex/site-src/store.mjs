import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=store',{waitUntil:'networkidle2'}); await wait(3000);
const before=await p.evaluate(()=>document.querySelectorAll('#screen .itile').length);
await p.evaluate(()=>window.__omni.wm.openApp('store')); await wait(1200);
const info=await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const rows=[...w.querySelectorAll('button')].map(b=>b.textContent.replace(/\s+/g,' ').trim().slice(0,20));
  const install=[...w.querySelectorAll('button')].find(b=>/install/i.test(b.textContent));
  let res='no install button';
  if(install){ install.click(); await new Promise(r=>setTimeout(r,1500));
    res='clicked; button now: '+install.textContent.trim().slice(0,20)+' | toast: '+((document.querySelector('.toast,.nt-toast')||{}).textContent||'').slice(0,60); }
  return {rows:rows.slice(0,10), res, html:w.innerText.replace(/\s+/g,' ').slice(0,160)};
});
console.log('tiles before',before,JSON.stringify(info));
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove())}); await wait(600);
const after=await p.evaluate(()=>document.querySelectorAll('#screen .itile').length);
console.log('tiles after',after,'delta',after-before);
await p.screenshot({path:'/downloads/sess3-store-home.png'});
await b.close();
