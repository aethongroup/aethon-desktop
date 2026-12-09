import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:390,height:800}); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.goto('http://localhost:8765/',{waitUntil:'networkidle0'});
for (const fx of ['slide','cube','fade','zoom','cards','wave']) { await p.evaluate(fx=>{const s=(k,v)=>localStorage.setItem('omni.'+k,JSON.stringify(v)); s('homeScroll','pages'); s('pageEffect',fx); s('pageWall','auto'); s('pageWallSec',5);},fx); await p.reload({waitUntil:'networkidle0'}); await p.waitForSelector('.pg-track',{timeout:8000}); await new Promise(r=>setTimeout(r,600)); await p.evaluate(()=>{const t=document.querySelector('.pg-track'); t.scrollTo({left:t.clientWidth*0.4,behavior:'instant'});}); await new Promise(r=>setTimeout(r,300)); console.log(fx, await p.evaluate(()=>document.querySelector('.pg-page').style.transform||document.querySelector('.pg-page').style.opacity||'-')); }
// vertical + desktop classic + desk modes sanity
await p.evaluate(()=>{localStorage.setItem('omni.homeScroll','"vertical"');}); await p.reload({waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,2500));
console.log('vertical rect', await p.evaluate(()=>{const r=document.querySelector('.home.os').getBoundingClientRect(); return [r.width,r.height, document.querySelectorAll('.site-pin').length]}), e);
await b.close();
