import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
p.goto(U+'/?cb=pair',{waitUntil:'domcontentloaded'}).catch(()=>{});
let box=null;
for(let i=0;i<60;i++){
  await wait(20);
  try{
    const st=await p.evaluate(()=>{const ov=document.getElementById('cortexopen');if(!ov)return null;
      const mk=[...ov.querySelectorAll('div')].find(e=>(e.style.backgroundImage||'').includes('mark')||(e.style.backgroundImage||'').includes('splash'));
      if(!mk)return null;const r=mk.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),Math.round(r.x),Math.round(r.y)];});
    if(st&&st[0]===115){ box=st; await p.screenshot({path:'/downloads/pair-web.png'}); break; }
  }catch(e){}
}
console.log('web box', JSON.stringify(box));
await b.close();
