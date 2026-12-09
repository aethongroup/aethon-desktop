import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
p.on('pageerror',e=>console.log('PAGEERROR',String(e&&e.message||e).slice(0,160)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang','ar');localStorage.setItem('omni.homeScroll','"pages"');});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2400);
for (const id of ['notes','todo','timer','calc']) {
  await p.evaluate((id)=>window.__omni.wm.openApp(id),id); await wait(700);
  const info=await p.evaluate(()=>{ const ws=[...document.querySelectorAll('.window')]; const w=ws[ws.length-1];
    return { wins: ws.length, title: w?(w.querySelector('.w-title')||{}).textContent:'none',
      inputs: w?w.querySelectorAll('input,textarea').length:0,
      btns: w?[...w.querySelectorAll('button')].map(x=>(x.innerText||x.getAttribute('aria-label')||'').trim().slice(0,18)):[] };
  });
  console.log(id, JSON.stringify(info));
  await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(400);
}
await b.close();
