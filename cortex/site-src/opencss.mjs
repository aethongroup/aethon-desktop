// The opening screen must fade and hide on the compositor: with requestAnimationFrame dead and the
// main thread blocked for 2.5s, it still has to be gone by 1.15s.
import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');
  // kill the frame loop: nothing here may depend on requestAnimationFrame
  window.requestAnimationFrame = function(){ return 0; };
});
const t0=Date.now();
await p.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:40000});
// as soon as the overlay exists, block the main thread for 2.5s (the shell-loading stall PRISM measured)
await wait(120);
const blocked = await p.evaluate(()=>{
  const el=document.getElementById('cortexopen');
  const before = el ? {anim:getComputedStyle(el).animationName, opacity:getComputedStyle(el).opacity} : null;
  const end=Date.now()+2500; while(Date.now()<end){}
  const now=el?getComputedStyle(el):null;
  return {before, after:{opacity:now?now.opacity:null, visibility:now?now.visibility:null}, stillInDom:!!document.getElementById('cortexopen')};
});
console.log('overlay at 120ms:', JSON.stringify(blocked.before));
console.log('after a 2.5s main-thread block:', JSON.stringify(blocked.after), 'still in DOM:', blocked.stillInDom);
await wait(1600);
const late = await p.evaluate(()=>{const el=document.getElementById('cortexopen');if(!el)return {gone:true};const cs=getComputedStyle(el);return {gone:false,opacity:cs.opacity,visibility:cs.visibility};});
console.log('at ~4.2s:', JSON.stringify(late), 'elapsed', Date.now()-t0,'ms');
await p.screenshot({path:'/tmp/opencss-after.png'});
await b.close();
