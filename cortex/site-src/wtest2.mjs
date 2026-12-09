import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE='http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const s=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/wt2-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
await wait(2400);
const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('button.app-icon')].find(e=>/Settings/i.test(e.textContent||'')); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
await p.touchscreen.tap(t.x,t.y); await wait(2500);
await p.screenshot({path:'/tmp/t2a.png', clip:{x:0,y:0,width:140,height:44}});
// what is actually painted vs what the DOM claims: add a plain box at the same place
await p.evaluate(()=>{const d=document.createElement('div'); d.id='probe-box'; d.style.cssText='position:fixed;left:14px;top:11px;width:12px;height:12px;border-radius:50%;background:#ff5f57;z-index:99999'; document.body.appendChild(d);});
await wait(300);
await p.screenshot({path:'/tmp/t2b.png', clip:{x:0,y:0,width:140,height:44}});
console.log(JSON.stringify(await p.evaluate(()=>{
  const d=document.querySelector('.w-dots .w-close'); const r=d.getBoundingClientRect();
  const cs=getComputedStyle(d);
  const w=document.querySelector('.window');
  return {rect:[r.x,r.y,r.width,r.height], bg:cs.backgroundColor, clip:cs.clipPath, contain:cs.contain, opacity:cs.opacity,
    winFilter:getComputedStyle(w).filter, winOpacity:getComputedStyle(w).opacity, winTransform:getComputedStyle(w).transform,
    winClip:getComputedStyle(w).clipPath, winAnim:getComputedStyle(w).animationName, winBackdrop:getComputedStyle(w).backdropFilter,
    tbTransform:getComputedStyle(document.querySelector('.titlebar')).transform,
    tbBefore:(()=>{const c=getComputedStyle(document.querySelector('.titlebar'),'::before'); return {c:c.content,pos:c.position,bg:c.backgroundColor,z:c.zIndex,w:c.width,h:c.height};})(),
    tbAfter:(()=>{const c=getComputedStyle(document.querySelector('.titlebar'),'::after'); return {c:c.content,pos:c.position,bg:c.backgroundColor,z:c.zIndex,w:c.width,h:c.height};})(),
    winBefore:(()=>{const c=getComputedStyle(document.querySelector('.window'),'::before'); return {c:c.content,pos:c.position,bg:c.backgroundColor,z:c.zIndex,inset:c.inset};})(),
    dotsZ:getComputedStyle(document.querySelector('.w-dots')).zIndex,
    btnPos:getComputedStyle(document.querySelector('.w-dots .w-close')).position,
    sheetRules:(()=>{const out=[]; for (const sh of document.styleSheets){ try{ for(const r of sh.cssRules){ const t=r.cssText||''; if(/\.titlebar|w-dots|sheetIn/.test(t) && out.length<6) out.push(t.slice(0,120)); } }catch(e){} } return out;})()};
})));
await b.close(); s.kill();
