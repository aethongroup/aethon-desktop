import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const U = process.env.BASE;
if (!U) {
  console.error('FAIL: BASE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: BASE=https://<deployment>.cortex-datum.pages.dev node sasweep2.mjs');
  process.exit(1);
}
const AUDIT=`(function(){
  const cs=getComputedStyle(document.documentElement);
  const g=k=>parseFloat(cs.getPropertyValue(k))||0;
  const sat=g('--sat'),sab=g('--sab'),sal=g('--sal'),sar=g('--sar');
  const vw=innerWidth,vh=innerHeight;
  function clip(el){let r=el.getBoundingClientRect(),b={x:r.left,y:r.top,r:r.right,b:r.bottom};let p=el.parentElement;
    while(p){const s=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(s.overflowY+s.overflowX)){const q=p.getBoundingClientRect();b={x:Math.max(b.x,q.left),y:Math.max(b.y,q.top),r:Math.min(b.r,q.right),b:Math.min(b.b,q.bottom)};}p=p.parentElement;}return b;}
  const isContent=el=>['BUTTON','INPUT','A','SELECT','TEXTAREA','IMG','LABEL'].includes(el.tagName)||[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  const out={sat,sab,sal,sar,vw,vh,minTop:1e9,maxBottom:-1e9,minLeft:1e9,maxRight:-1e9,count:0,viol:[]};
  for(const el of document.querySelectorAll('body *')){
    if(el.closest('#wp')||el.closest('[aria-hidden="true"]'))continue;
    const s=getComputedStyle(el);
    if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)===0)continue;
    if(!isContent(el))continue;
    const r=clip(el); if(r.r-r.x<=0.5||r.b-r.y<=0.5)continue;
    // occlusion: the point must actually belong to this element
    const cx=(r.x+r.r)/2, cy=(r.y+r.b)/2;
    if(cx<0||cy<0||cx>vw||cy>vh)continue;
    const hit=document.elementFromPoint(cx,cy);
    if(!hit||!(el===hit||el.contains(hit)||hit.contains(el)))continue;
    out.count++;
    out.minTop=Math.min(out.minTop,r.y);out.maxBottom=Math.max(out.maxBottom,r.b);
    out.minLeft=Math.min(out.minLeft,r.x);out.maxRight=Math.max(out.maxRight,r.r);
    const bad=[];
    if(r.y<sat-0.5)bad.push('top');
    if(r.b>vh-sab+0.5)bad.push('bottom');
    if(r.x<sal-0.5)bad.push('left');
    if(r.r>vw-sar+0.5)bad.push('right');
    if(bad.length&&out.viol.length<6)out.viol.push({el:el.tagName+'.'+String(el.className||'').slice(0,20),bad,y:Math.round(r.y),b:Math.round(r.b),x:Math.round(r.x),r:Math.round(r.r),t:(el.textContent||'').trim().slice(0,20)});
  }
  out.minTop=Math.round(out.minTop);out.maxBottom=Math.round(out.maxBottom);out.minLeft=Math.round(out.minLeft);out.maxRight=Math.round(out.maxRight);
  return out;})()`;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let total=0,bad=0;
async function surface(p,name){
  const a=await p.evaluate(AUDIT); total++;
  const ok=a.minTop>=a.sat-0.5&&a.maxBottom<=a.vh-a.sab+0.5&&a.minLeft>=a.sal-0.5&&a.maxRight<=a.vw-a.sar+0.5;
  if(!ok)bad++;
  console.log(`${name.padEnd(20)} ${ok?'CLEAR':'VIOLATION'}  top=${a.minTop}(sat ${a.sat}) bottom=${a.maxBottom}(lim ${a.vh-a.sab}) left=${a.minLeft}(sal ${a.sal}) right=${a.maxRight}(lim ${a.vw-a.sar}) els=${a.count}`+(ok?'':'\n   '+JSON.stringify(a.viol)));
}
for(const [tag,w,h,ins] of [['portrait',412,915,{t:44,b:34,l:0,r:0}],['landscape',844,390,{t:0,b:21,l:44,r:44}]]){
  console.log('===== '+tag);
  const p=await b.newPage();
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto(U+'/?cb=s2'+tag,{waitUntil:'networkidle2'});
  await wait(3200);
  await p.addStyleTag({content:`:root{--sat:${ins.t}px;--sab:${ins.b}px;--sal:${ins.l}px;--sar:${ins.r}px}`});
  await wait(400);
  await surface(p,'home');
  await p.evaluate(()=>{const sc=document.getElementById('screen');sc.scrollTop=sc.scrollHeight;}); await wait(400);
  await surface(p,'home-scrolled');
  await p.evaluate(()=>{const sc=document.getElementById('screen');sc.scrollTop=0;}); await wait(300);
  await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(1300);
  await surface(p,'window:notes');
  await p.screenshot({path:`/downloads/s2-${tag}-window.png`});
  await p.evaluate(()=>document.querySelectorAll('.window').forEach(w=>w.remove())); await wait(400);
  await p.evaluate(()=>document.getElementById('lang-modal').hidden=false); await wait(500);
  await surface(p,'lang-modal'); await p.evaluate(()=>document.getElementById('lang-modal').hidden=true); await wait(300);
  await p.evaluate(()=>document.getElementById('notif-panel').hidden=false); await wait(500);
  await surface(p,'notifications'); await p.evaluate(()=>document.getElementById('notif-panel').hidden=true); await wait(300);
  await p.evaluate(()=>document.dispatchEvent(new CustomEvent('omni:start'))); await wait(800);
  await surface(p,'start-menu');
  await p.screenshot({path:`/downloads/s2-${tag}-start.png`});
  await p.evaluate(()=>{const s=document.getElementById('start-menu');if(s)s.hidden=true}); await wait(300);
  await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(1500);
  await p.evaluate(()=>{const sc=document.getElementById('screen');sc.scrollTop=sc.scrollHeight;const w=document.querySelector('.window .w-body');if(w)w.scrollTop=w.scrollHeight;}); await wait(700);
  await surface(p,'settings-bottom');
  await p.screenshot({path:`/downloads/s2-${tag}-settings.png`});
  await p.evaluate(()=>document.querySelectorAll('.window').forEach(w=>w.remove())); await wait(300);
  await p.evaluate(()=>window.__omniLock&&window.__omniLock()); await wait(900);
  await surface(p,'lock-screen');
  await p.screenshot({path:`/downloads/s2-${tag}-lock.png`});
  await p.close();
}
await b.close();
console.log(`\nSURFACES ${total}  CLEAR ${total-bad}  VIOLATIONS ${bad}`);
