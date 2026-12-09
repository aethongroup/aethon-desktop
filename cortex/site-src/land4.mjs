import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for (const [tag,w,h,ins] of [['landscape',844,390,{t:0,b:21,l:44,r:44}],['portrait',412,915,{t:44,b:34,l:0,r:0}]]) {
  const p=await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto('http://127.0.0.1:8899/?cb='+tag,{waitUntil:'networkidle2'});
  await wait(2400);
  await p.addStyleTag({content:`:root{--sat:${ins.t}px;--sab:${ins.b}px;--sal:${ins.l}px;--sar:${ins.r}px}`});
  await wait(300);
  await p.screenshot({path:`/downloads/lay-${tag}-top.png`});
  const m=await p.evaluate(()=>{
    const scr=document.getElementById('screen'), dock=document.querySelector('.os-dock'), tb=document.getElementById('topbar');
    const R=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom,r:b.right}};
    const tiles=[...scr.querySelectorAll('.itile')];
    const d=R(dock), t=R(tb);
    const inter=(r,q)=>r.x<q.x+q.w&&r.x+r.w>q.x&&r.y<q.y+q.h&&r.y+r.h>q.y;
    return {tiles:tiles.length, hitDock:tiles.filter(e=>inter(R(e),d)).length, hitTop:tiles.filter(e=>inter(R(e),t)).length,
      scrBox:{y:Math.round(R(scr).y),b:Math.round(R(scr).b)}, dock:{y:Math.round(d.y),b:Math.round(d.b)}, scrollH:scr.scrollHeight, clientH:scr.clientHeight};
  });
  // scroll to the bottom and check the last row clears the dock
  const m2=await p.evaluate(()=>{
    const scr=document.getElementById('screen'); scr.scrollTop=scr.scrollHeight;
    const dock=document.querySelector('.os-dock'); const d=dock.getBoundingClientRect();
    const tiles=[...scr.querySelectorAll('.itile')]; const last=tiles[tiles.length-1].getBoundingClientRect();
    return {lastBottom:Math.round(last.bottom), dockTop:Math.round(d.top), clear: last.bottom <= d.top};
  });
  await wait(300);
  await p.screenshot({path:`/downloads/lay-${tag}-bottom.png`});
  console.log(tag, JSON.stringify(m), JSON.stringify(m2));
  await p.close();
}
await b.close();
