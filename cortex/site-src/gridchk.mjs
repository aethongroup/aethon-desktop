import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/gc-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const [w,lang] of [[360,'ar'],[390,'ar'],[390,'en']]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:w,height:Math.round(w*2.16),isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2900);
  const r=await p.evaluate(()=>{
    const cells=[...document.querySelectorAll('.home.os .os-grid .app-icon')].map(e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width)};});
    const rows={}; cells.forEach(c=>{(rows[c.y]=rows[c.y]||[]).push(c.x);});
    const ys=Object.keys(rows).map(Number).sort((a,b)=>a-b);
    const last=ys[ys.length-1];
    const gr=document.querySelector('.home.os .os-grid').getBoundingClientRect();
    return {count:cells.length, perRow:ys.map(y=>rows[y].length), lastRowX:rows[last], lastRowCentred: rows[last].length===1 ? Math.abs((rows[last][0]+cells.find(c=>c.y===last).w/2) - (gr.x+gr.width/2))<6 : null, grid:[Math.round(gr.x),Math.round(gr.width)], firstRowX:rows[ys[0]]};
  });
  console.log(w,lang,JSON.stringify(r));
  await p.screenshot({path:'/downloads/glass/grid-'+w+'-'+lang+'.png'});
  await p.evaluate(()=>{const s=document.querySelector('#screen'); s.scrollTop=s.scrollHeight;}); await wait(500);
  await p.screenshot({path:'/downloads/glass/grid-'+w+'-'+lang+'-end.png'});
  await p.close();
}
await b.close(); srv.kill();
