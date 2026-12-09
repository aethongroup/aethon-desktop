import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const U='https://cortex-datum.pages.dev';
const AUDIT = `(function(){
  const sat=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat'))||0;
  const sab=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab'))||0;
  const sal=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sal'))||0;
  const sar=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sar'))||0;
  const vw=innerWidth, vh=innerHeight;
  const scrollers=[...document.querySelectorAll('*')].filter(e=>{const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowY+s.overflowX)&&e.getBoundingClientRect().height>0;});
  function clipRect(el){
    let r=el.getBoundingClientRect();
    let box={x:r.left,y:r.top,r:r.right,b:r.bottom};
    let p=el.parentElement;
    while(p){const s=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(s.overflowY+s.overflowX)){const q=p.getBoundingClientRect();box={x:Math.max(box.x,q.left),y:Math.max(box.y,q.top),r:Math.min(box.r,q.right),b:Math.min(box.b,q.bottom)};}p=p.parentElement;}
    return box;
  }
  const isContent=el=>{
    if(['BUTTON','INPUT','A','SELECT','TEXTAREA','IMG','SVG','LABEL'].includes(el.tagName))return true;
    for(const n of el.childNodes) if(n.nodeType===3&&n.textContent.trim().length) return true;
    return false;
  };
  const out={sat,sab,sal,sar,vw,vh,minTop:1e9,maxBottom:-1e9,minLeft:1e9,maxRight:-1e9,viol:[]};
  for(const el of document.querySelectorAll('body *')){
    if(el.closest('#wp')||el.closest('[aria-hidden="true"]'))continue;
    const s=getComputedStyle(el);
    if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)===0)continue;
    if(!isContent(el))continue;
    const r=clipRect(el);
    if(r.r-r.x<=0.5||r.b-r.y<=0.5)continue;
    out.minTop=Math.min(out.minTop,r.y);out.maxBottom=Math.max(out.maxBottom,r.b);
    out.minLeft=Math.min(out.minLeft,r.x);out.maxRight=Math.max(out.maxRight,r.r);
    const bad=[];
    if(r.y<sat-0.5)bad.push('under-top-bar');
    if(r.b>vh-sab+0.5)bad.push('under-gesture-bar');
    if(r.x<sal-0.5)bad.push('under-left-notch');
    if(r.r>vw-sar+0.5)bad.push('under-right-notch');
    if(bad.length&&out.viol.length<8)out.viol.push({sel:el.tagName+'.'+(el.className||'').toString().slice(0,24),bad,y:Math.round(r.y),b:Math.round(r.b),x:Math.round(r.x),r:Math.round(r.r),txt:(el.textContent||'').trim().slice(0,24)});
  }
  out.minTop=Math.round(out.minTop);out.maxBottom=Math.round(out.maxBottom);out.minLeft=Math.round(out.minLeft);out.maxRight=Math.round(out.maxRight);
  return out;
})()`;

async function surface(page, name){
  const a=await page.evaluate(AUDIT);
  const topOk=a.minTop>=a.sat-0.5, botOk=a.maxBottom<=a.vh-a.sab+0.5, leftOk=a.minLeft>=a.sal-0.5, rightOk=a.maxRight<=a.vw-a.sar+0.5;
  console.log(`${name.padEnd(18)} insets t${a.sat} b${a.sab} l${a.sal} r${a.sar} | content top=${a.minTop} bottom=${a.maxBottom} left=${a.minLeft} right=${a.maxRight} | ${topOk&&botOk&&leftOk&&rightOk?'CLEAR':'VIOLATION '+JSON.stringify(a.viol)}`);
  return {name,ok:topOk&&botOk&&leftOk&&rightOk,viol:a.viol};
}

const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const results=[];
for(const [tag,w,h,ins] of [['portrait',412,915,{t:44,b:34,l:0,r:0}],['landscape',844,390,{t:0,b:21,l:44,r:44}]]){
  console.log('===== '+tag+' '+w+'x'+h);
  const p=await b.newPage();
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto(U+'/?cb=sa'+tag,{waitUntil:'networkidle2'});
  await wait(3200);
  await p.addStyleTag({content:`:root{--sat:${ins.t}px;--sab:${ins.b}px;--sal:${ins.l}px;--sar:${ins.r}px}`});
  await wait(300);
  results.push(await surface(p,'home'));

  // an open app window with an input
  await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(1200);
  results.push(await surface(p,'window:notes'));
  await p.screenshot({path:`/downloads/sa-${tag}-window.png`});
  await p.evaluate(()=>document.querySelectorAll('.window').forEach(w=>w.remove())); await wait(400);

  // language modal
  await p.evaluate(()=>document.getElementById('lang-modal').hidden=false); await wait(500);
  results.push(await surface(p,'lang-modal'));
  await p.evaluate(()=>document.getElementById('lang-modal').hidden=true); await wait(300);

  // notifications
  await p.evaluate(()=>document.getElementById('notif-panel').hidden=false); await wait(500);
  results.push(await surface(p,'notifications'));
  await p.evaluate(()=>document.getElementById('notif-panel').hidden=true); await wait(300);

  // start menu
  await p.evaluate(()=>document.dispatchEvent(new CustomEvent('omni:start'))); await wait(700);
  results.push(await surface(p,'start-menu'));
  await p.evaluate(()=>{const s=document.getElementById('start-menu');if(s)s.hidden=true}); await wait(300);

  // settings -> about, scrolled to the end
  await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(1400);
  await p.evaluate(()=>{const sc=document.getElementById('screen');sc.scrollTop=sc.scrollHeight;
    const w=document.querySelector('.window .w-body')||document.querySelector('.window');if(w)w.scrollTop=w.scrollHeight;});
  await wait(600);
  results.push(await surface(p,'settings-bottom'));
  await p.screenshot({path:`/downloads/sa-${tag}-settings.png`});
  await p.evaluate(()=>document.querySelectorAll('.window').forEach(w=>w.remove())); await wait(300);

  // lock screen
  await p.evaluate(()=>window.__omniLock&&window.__omniLock()); await wait(800);
  results.push(await surface(p,'lock-screen'));
  await p.screenshot({path:`/downloads/sa-${tag}-lock.png`});
  await p.evaluate(()=>{const l=document.getElementById('lockscreen');if(l)l.remove();sessionStorage.setItem('omni.unlocked','1')});
  await p.close();
}
await b.close();
const bad=results.filter(r=>!r.ok);
console.log('\nSURFACES CHECKED: '+results.length+'  CLEAR: '+(results.length-bad.length)+'  VIOLATIONS: '+bad.length);
