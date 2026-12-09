import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const URL = process.env.U;
if (!URL) {
  console.error('FAIL: U is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: U=https://<deployment>.cortex-datum.pages.dev/ node aud.mjs');
  process.exit(1);
}
const langs=(process.env.L||'en').split(','); const themes=(process.env.T||'dark').split(',');
for(const lang of langs)for(const th of themes){
 const p=await b.newPage(); const errs=[];
 p.on('pageerror',e=>errs.push('PE '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push('CE '+m.text().slice(0,120))}); p.on('requestfailed',r=>errs.push('RF '+r.url().slice(0,90)));
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
 await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((lang,th)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',lang);localStorage.setItem('omni.theme',JSON.stringify(th));},lang,th);
 await p.goto(URL,{waitUntil:'networkidle2'}); await wait(2500);
 const ids=await p.evaluate(()=>Object.keys(window.__omni.APPS));
 const res=[];
 for(const id of ids){
  try{
  await p.evaluate(id=>window.__omni.wm.openApp(id),id); await wait(500);
  const r=await p.evaluate(()=>{const w=[...document.querySelectorAll('.window')].pop(); if(!w) return {nowin:1}; const bd=w.querySelector('.w-body')||w; const R=w.getBoundingClientRect();
   const over=[...w.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+2&&getComputedStyle(e).position!=='fixed'}).length;
   const empty=(bd.innerText||'').trim().length<2 && !bd.querySelector('canvas,img,iframe,video');
   return {w:Math.round(R.width),over,empty,sx:document.documentElement.scrollWidth>innerWidth+2,untr:/undefined|\[object|NaN/.test(bd.innerText)}});
  if(r.nowin||r.over>0||r.empty||r.sx||r.untr) res.push(id+':'+JSON.stringify(r));
  await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>{const c=w.querySelector('.w-close');c&&c.click()})}); await wait(150);
  }catch(e){res.push(id+' EXC '+e.message.slice(0,80))}
 }
 console.log(lang,th,ids.length,'apps; issues:',JSON.stringify(res),'errs:',JSON.stringify([...new Set(errs)].slice(0,8)));
 await p.close();
}
await b.close();
