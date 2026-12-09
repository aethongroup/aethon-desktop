import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','ar');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'networkidle2',timeout:40000});await wait(2500);
console.log(JSON.stringify(await p.evaluate(()=>{
  const q=s=>document.querySelector(s);
  const r=e=>{const b=e.getBoundingClientRect();return {l:Math.round(b.left),r:Math.round(b.right),w:Math.round(b.width)}};
  const hs=q('.home-search'), inp=q('#hs-input'), btns=q('.hs-btns');
  const cs=getComputedStyle(hs);
  return {vw:document.documentElement.clientWidth,
    hs:r(hs), hsScroll:hs.scrollWidth, hsClient:hs.clientWidth, hsMargin:[cs.marginLeft,cs.marginRight], hsPad:[cs.paddingLeft,cs.paddingRight], hsW:cs.width,
    inp:r(inp), btns:r(btns), rowGap:getComputedStyle(hs).gap, dir:getComputedStyle(hs).direction};
})));
await b.close();
