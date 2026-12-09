import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const [tag,U] of [['live','https://cortex-datum.pages.dev'],['local','http://127.0.0.1:8899']]){
  const p=await b.newPage();
  await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto(U+'/?cb=wc'+tag,{waitUntil:'networkidle2'});
  await wait(3200);
  await p.addStyleTag({content:':root{--sat:44px;--sab:34px;--sal:0px;--sar:0px}'});
  await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(2000);
  await p.screenshot({path:`/downloads/wc-${tag}.png`});
  console.log(tag, JSON.stringify(await p.evaluate(()=>{
    const w=document.querySelector('.window'); const r=w.getBoundingClientRect();
    return {cls:w.className, rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};
  })));
  await p.close();
}
await b.close();
