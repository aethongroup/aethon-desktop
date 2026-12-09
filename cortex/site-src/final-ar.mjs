import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/fa-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const w of [360,390]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:w,height:Math.round(w*2.16),isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2900);
  const r=await p.evaluate(()=>{
    const gr=document.querySelector('.os-grid'); const cs=getComputedStyle(gr);
    const cells=[...gr.querySelectorAll('.app-icon')].map(e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width)};});
    const rows={}; cells.forEach(c=>{rows[c.y]=(rows[c.y]||0)+1;});
    const host=document.querySelector('#screen')||document.body;
    const legal=document.querySelector('.os-legal');
    const acct=document.getElementById('datumAccountBtn');
    return {ui:document.body.dataset.ui, dir:cs.direction, cols:cs.gridTemplateColumns, gridW:Math.round(gr.getBoundingClientRect().width),
      rows, count:cells.length, legalText:legal?legal.textContent.trim():null,
      acct:acct?acct.textContent.trim():null,
      scrollH:document.scrollingElement.scrollHeight, viewH:innerHeight,
      gridBottom:Math.round(gr.getBoundingClientRect().bottom)};
  });
  console.log(w, JSON.stringify(r));
  await p.screenshot({path:'/downloads/glass/ar-'+w+'.png'});
  await p.evaluate(()=>{const s=document.scrollingElement; s.scrollTop=s.scrollHeight;});
  await wait(600);
  await p.screenshot({path:'/downloads/glass/ar-'+w+'-end.png'});
  await p.close();
}
await b.close(); srv.kill();
