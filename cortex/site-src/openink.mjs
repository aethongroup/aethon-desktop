import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
p.goto(U+'/?cb=ink',{waitUntil:'domcontentloaded'}).catch(()=>{});
await wait(700);           // overlay up, motion early: capture the settled still
await p.screenshot({path:'/downloads/web-open-first.png'});
console.log(JSON.stringify(await p.evaluate(()=>{
  const ov=document.getElementById('cortexopen'); if(!ov) return {ov:false};
  const kids=[...ov.querySelectorAll('div')];
  const mk=kids.find(e=>(e.style.backgroundImage||'').includes('cortex-mark'));
  const r=mk?mk.getBoundingClientRect():null;
  return {ov:true, box:r?[Math.round(r.width),Math.round(r.height)]:null};
})));
await b.close();
