import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for (const [tag,w,h,ins] of [['landscape',844,390,{t:0,b:21,l:44,r:44}],['landscape-flat',844,390,{t:0,b:0,l:0,r:0}],['portrait',412,915,{t:44,b:34,l:0,r:0}]]) {
  const p=await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto('http://127.0.0.1:8899/?cb='+tag,{waitUntil:'networkidle2'});
  await wait(2400);
  await p.addStyleTag({content:`:root{--sat:${ins.t}px;--sab:${ins.b}px;--sal:${ins.l}px;--sar:${ins.r}px}`});
  await wait(300);
  const m=await p.evaluate(()=>{
    const scr=document.getElementById('screen'), home=scr.querySelector('.home.os');
    const dock=document.querySelector('.os-dock'), tb=document.getElementById('topbar');
    const R=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,r:b.right,b:b.bottom}};
    const tiles=[...scr.querySelectorAll('.itile')];
    const d=R(dock), t=R(tb);
    const hitDock=tiles.filter(e=>{const r=R(e);return r.x<d.x+d.w&&r.x+r.w>d.x&&r.y<d.y+d.h&&r.y+r.h>d.y}).length;
    const hitTop=tiles.filter(e=>{const r=R(e);return r.y<t.y+t.h&&r.y+r.h>t.y}).length;
    const grid=scr.querySelector('.os-grid');
    return {scrollH:scr.scrollHeight, clientH:scr.clientHeight, tiles:tiles.length, hitDock, hitTop,
      dock:{y:Math.round(d.y),h:Math.round(d.h),bottom:Math.round(d.b)}, screen:{y:Math.round(R(scr).y),bottom:Math.round(R(scr).b)},
      grid:{y:Math.round(R(grid).y),h:Math.round(R(grid).h)}, cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length};
  });
  await p.screenshot({path:`/downloads/land-after-${tag}.png`});
  console.log(tag, JSON.stringify(m));
  await p.close();
}
await b.close();
