import puppeteer from 'puppeteer-core';
const URL_=process.argv[2]||'http://localhost:8899/';
const probeFn = ()=>p.evaluate(()=>{
  const cover=document.getElementById('cortexboot')||[...document.querySelectorAll('body > div')].find(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&parseFloat(s.zIndex||0)>1000&&e.getBoundingClientRect().height>200;});
  if(!cover) return null;
  const ds=[...cover.querySelectorAll('*')];
  const prom=ds.filter(d=>{const s=getComputedStyle(d);
    const threeD=/matrix3d/.test(s.transform)||/rotate[XY]|translateZ/.test(s.transform);
    const anim=(s.animationName&&s.animationName!=='none')&&/filter|opacity/.test(s.animationName+s.transitionProperty);
    return (s.willChange&&s.willChange!=='auto')||s.perspective!=='none'||s.transformStyle!=='flat'||threeD||(s.filter&&s.filter!=='none')||(s.transitionProperty&&/opacity|filter/.test(s.transitionProperty))||anim;});
  return {id:cover.id||String(cover.className).slice(0,10), kids:ds.length, promoted:prom.length, what:prom.slice(0,5).map(d=>d.tagName+' wc='+(getComputedStyle(d).willChange)+' f='+(getComputedStyle(d).filter)+' tr='+(getComputedStyle(d).transformProperty||''))};
});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
try{ await p.emulateNetworkConditions({offline:false,latency:300,download:250*1024/8,upload:250*1024/8}); }catch(e){}
await p.goto(URL_+'?cb='+Date.now(),{waitUntil:'domcontentloaded'});
let best=null;
for(let i=0;i<40;i++){ await new Promise(r=>setTimeout(r,80)); const s=await probeFn(); if(s){ best=s; if(s.promoted>0) break; } }
console.log('cover probe:', JSON.stringify(best));
// control: animate a filter on a child and confirm the probe sees it
const ctl=await p.evaluate(()=>{const c=document.getElementById('cortexboot')||document.querySelector('body > div'); if(!c) return 'no cover'; const d=document.createElement('div'); d.style.cssText='position:absolute;inset:0;filter:brightness(1.2);will-change:filter'; c.appendChild(d); const s=getComputedStyle(d); return 'control added: filter='+s.filter+' wc='+s.willChange;});
console.log(ctl);
await b.close();
