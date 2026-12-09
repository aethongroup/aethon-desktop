import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for (const lang of ['en','ar']) {
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument((lang)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',lang);
    localStorage.setItem('omni.homeScroll','"pages"');localStorage.setItem('omni.pgCols','3');localStorage.setItem('omni.pgRows','2');},lang);
  await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(2600);
  const cdp=await p.createCDPSession();
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:(type==='touchEnd')?[]:[{x:Math.round(x),y:Math.round(y),id:1}]});
  const dock=await p.evaluate(()=>{const r=document.querySelector('.os-dock').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom};});
  const ic=await p.evaluate(()=>{const e=document.querySelector('.pg-track .app-icon');const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  const before=await p.evaluate(()=>[...document.querySelectorAll('.os-dock .app-icon')].length);
  await p.screenshot({path:`/tmp/v48-${lang}-before.png`});
  await touch('touchStart',ic.x,ic.y); await wait(540);
  const tx=(dock.l+dock.r)/2, ty=(dock.t+dock.b)/2;
  for(let i=1;i<=10;i++){ await touch('touchMove', ic.x+(tx-ic.x)*i/10, ic.y+(ty-ic.y)*i/10); await wait(30); }
  await wait(260);
  await p.screenshot({path:`/tmp/v48-${lang}-over.png`});
  await touch('touchEnd',tx,ty); await wait(700);
  const after=await p.evaluate(()=>[...document.querySelectorAll('.os-dock .app-icon')].map(x=>x.dataset.sys?'sys:'+x.dataset.sys:x.dataset.app));
  await p.screenshot({path:`/tmp/v48-${lang}-after.png`});
  await p.reload({waitUntil:'networkidle2'}); await wait(2400);
  const afterReload=await p.evaluate(()=>[...document.querySelectorAll('.os-dock .app-icon')].map(x=>x.dataset.sys?'sys:'+x.dataset.sys:x.dataset.app));
  const errs=await p.evaluate(()=>window.__errs||[]);
  console.log(lang,'dock before',before,'after',JSON.stringify(after),'reload',JSON.stringify(afterReload),'errs',JSON.stringify(errs));
  await p.close(); await ctx.close();
}
await b.close();
