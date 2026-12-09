import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://localhost:8899';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.goto(BASE+'/?lang=en&cb='+Date.now(),{waitUntil:'networkidle2',timeout:45000});
await p.evaluate(()=>{ window.__omni.wm.openApp('accounts'); });
await new Promise(r=>setTimeout(r,1500));
const ids=await p.evaluate(()=>Object.keys(window.__omni.APPS));
console.log(JSON.stringify(ids));
await p.evaluate(a=>{window.__omni.wm.openApp(a);}, 'accounts');
await new Promise(r=>setTimeout(r,900));
const out=await p.evaluate(()=>{
  const g=document.querySelector('.grid-2'); if(!g) return {none:true, hash:location.hash};
  const cs=getComputedStyle(g);
  const inp=document.querySelector('#di-email');
  const lab=inp?inp.closest('label'):null;
  return {hash:location.hash, gridW:g.getBoundingClientRect().width, cols:cs.gridTemplateColumns, gridClass:g.className,
    gridW2:cs.width, inputW:inp?inp.getBoundingClientRect().width:null, labW:lab?lab.getBoundingClientRect().width:null,
    winW:(()=>{const w=g.closest('.window');return w?{w:w.getBoundingClientRect().width,h:w.getBoundingClientRect().height}:null})(), gridCS:cs.gridTemplateColumns, matches:[...document.styleSheets].length};
});
console.log(JSON.stringify(out));
await b.close();
