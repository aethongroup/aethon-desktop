import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://127.0.0.1:8899/?cb=land2',{waitUntil:'networkidle2'});
await wait(2500);
console.log(JSON.stringify(await p.evaluate(()=>{
  const scr=document.getElementById('screen');
  const home=scr.querySelector('.home.os');
  const cs=getComputedStyle(scr);
  const box=e=>{const b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};
  return {scrOverflow:cs.overflowY, scrollH:scr.scrollHeight, clientH:scr.clientHeight,
    home:home?box(home):null, homeCls:home?home.className:null,
    kids:home?[...home.children].map(e=>e.tagName+'.'+e.className+' '+JSON.stringify(box(e))).slice(0,12):[],
    html:home?home.innerHTML.replace(/\s+/g,' ').slice(0,400):''};
}),null,1));
await b.close();
