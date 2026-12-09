import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
for (const lang of ['en','ar']) {
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
 await p.setUserAgent(UA);await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(l=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);sessionStorage.setItem('omni.unlocked','1')},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2',timeout:20000});await wait(1800);
 const st=await p.evaluate(()=>({notes:(JSON.parse(localStorage.getItem('omni.notes')||'[]')).length,todos:(JSON.parse(localStorage.getItem('omni.todos')||'[]')).length,files:(JSON.parse(localStorage.getItem('omni.files')||'[]')).length,seed:localStorage.getItem('omni.seeded.v1')}));
 console.log(lang,'seed',JSON.stringify(st),'errs',errs.length);
 for(const app of ['notes','todo','files','packages','network']){
  await p.evaluate(a=>window.__omni.wm.openApp(a),app);await wait(700);
  await p.screenshot({path:`/tmp/s-${app}-${lang}.png`});
  const t=await p.evaluate(()=>{const w=[...document.querySelectorAll('.window')].pop()||document.body;return w.innerText.replace(/\s+/g,' ').slice(0,120)});
  console.log(' ',app,'|',JSON.stringify(t));
  await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(x=>x.click()));await wait(200);
 }
 await p.close();
}
await b.close();
