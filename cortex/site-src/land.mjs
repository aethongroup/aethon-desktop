import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');localStorage.setItem('omni.theme','"emerald"');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://127.0.0.1:8899/?cb=land',{waitUntil:'networkidle2'});
await wait(2600);
await p.screenshot({path:'/downloads/land-before.png'});
const m=await p.evaluate(()=>{
  const r=n=>{const e=document.querySelector(n);if(!e)return null;const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
  const tb=r('#topbar'), dock=r('.os-dock'), scr=r('#screen');
  const tiles=[...document.querySelectorAll('#screen .itile')].slice(0,4).map(e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}});
  const clock=r('#tb-clock');
  return {vw:innerWidth,vh:innerHeight,ui:document.body.dataset.ui,topbar:tb,dock,scr,tiles,clock,
    gridCols:getComputedStyle(document.querySelector('#screen .apps, #screen .home')).gridTemplateColumns};
});
console.log(JSON.stringify(m,null,1));
await b.close();
