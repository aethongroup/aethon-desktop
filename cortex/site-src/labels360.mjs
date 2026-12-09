import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/lb-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const [w,lang] of [[360,'ar'],[360,'en']]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:w,height:778,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2900);
  const r=await p.evaluate(()=>{
    const items=[...document.querySelectorAll('.home.os .os-grid .app-icon')].map(e=>{
      const n=e.querySelector('.ai-name'); const t=e.querySelector('.itile')||e;
      const rb=e.getBoundingClientRect(); const rn=n.getBoundingClientRect();
      const lh=parseFloat(getComputedStyle(n).lineHeight)||14;
      return {name:n.textContent.trim(), row:Math.round(rb.y), iconY:Math.round(t.getBoundingClientRect().y), labelH:Math.round(rn.height), lines:Math.round(rn.height/lh), itemH:Math.round(rb.height)};
    });
    const rows={}; items.forEach(i=>{(rows[i.row]=rows[i.row]||[]).push(i);});
    return Object.entries(rows).map(([y,list])=>({y:+y, n:list.length, iconYs:[...new Set(list.map(i=>i.iconY))], maxLines:Math.max(...list.map(i=>i.lines)), tallest:list.reduce((a,b)=>b.lines>a.lines?b:a)}));
  });
  console.log(w,lang,JSON.stringify(r.map(x=>({y:x.y,n:x.n,iconYs:x.iconYs,lines:x.maxLines,tallest:x.tallest.name.slice(0,28)}))));
  await p.screenshot({path:'/downloads/glass/lbl360-'+lang+'.png'});
  await p.close();
}
await b.close(); srv.kill();
