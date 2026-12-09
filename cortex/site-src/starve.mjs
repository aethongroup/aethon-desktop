import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{ window.requestAnimationFrame=function(){return 0;}; window.cancelAnimationFrame=function(){}; });
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'});
const t0=Date.now(); let cleared=null;
for (let i=0;i<60;i++){
  await new Promise(r=>setTimeout(r,100));
  const s=await p.evaluate(()=>{const covers=[...document.querySelectorAll('body > div, body > section')].filter(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&parseFloat(s.zIndex||0)>1000&&parseFloat(s.opacity)>0.05&&e.getBoundingClientRect().height>200;});
    const app=document.getElementById('root'); return {covers:covers.map(e=>e.id||String(e.className).slice(0,12)), kids:app?app.children.length:0};});
  if(!s.covers.length && s.kids>0){ cleared=Date.now()-t0; break; }
}
console.log(cleared?`PASS cover gone with rAF starved at ${cleared} ms`:'FAIL cover still up with rAF starved');
const final=await p.evaluate(()=>({covers:[...document.querySelectorAll('body > div')].filter(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&parseFloat(s.zIndex||0)>1000&&parseFloat(s.opacity)>0.05;}).map(e=>e.id||String(e.className).slice(0,14))}));
console.log('remaining covers:',JSON.stringify(final.covers));
await b.close();
