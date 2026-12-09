import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const [tag,w,h,ins] of [['land',844,390,{t:0,b:21,l:44,r:44}],['port',412,915,{t:44,b:34,l:0,r:0}]]){
  const p=await b.newPage();
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto(U+'/?cb=final'+tag,{waitUntil:'networkidle2'});
  await wait(3000);
  await p.addStyleTag({content:`:root{--sat:${ins.t}px;--sab:${ins.b}px;--sal:${ins.l}px;--sar:${ins.r}px}`});
  await wait(300);
  await p.screenshot({path:`/downloads/final-${tag}.png`});
  console.log(tag, JSON.stringify(await p.evaluate(()=>{
    const scr=document.getElementById('screen'),dock=document.querySelector('.os-dock'),tb=document.getElementById('topbar');
    const R=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom}};
    const s=R(scr),d=R(dock),t=R(tb);
    const clip=r=>({x:Math.max(r.x,s.x),y:Math.max(r.y,s.y),r:Math.min(r.x+r.w,s.x+s.w),b:Math.min(r.y+r.h,s.b)});
    const tiles=[...scr.querySelectorAll('.itile')].map(e=>{const c=clip(R(e));return c.r>c.x&&c.b>c.y?c:null}).filter(Boolean);
    const inter=(r,q)=>r.x<q.x+q.w&&r.r>q.x&&r.y<q.y+q.h&&r.b>q.y;
    return {welcome:!!document.querySelector('.welcome'), overlay:!!document.getElementById('cortexopen'),
      tilesVisible:tiles.length, hitDock:tiles.filter(r=>inter(r,d)).length, hitTop:tiles.filter(r=>inter(r,t)).length,
      screenBottom:Math.round(s.b), dockTop:Math.round(d.y)};
  })));
  await p.close();
}
await b.close();
