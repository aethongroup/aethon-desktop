import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=dom',{waitUntil:'networkidle2'}); await wait(3000);
for (const id of ['settings','files']) {
  await p.evaluate(id=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp(id)},id); await wait(1000);
  console.log('=== '+id);
  console.log(await p.evaluate(()=>{
    const w=document.querySelector('.window');
    const els=[...w.querySelectorAll('button,[role=button],input,a,label')].slice(0,40);
    return els.map(e=>e.tagName+'|'+(e.className||'')+'|'+((e.getAttribute('aria-label')||e.title||'')+'|')+(e.textContent||'').replace(/\s+/g,' ').trim().slice(0,28)+(e.placeholder?' ph='+e.placeholder:'')).join('\n');
  }));
}
await b.close();
