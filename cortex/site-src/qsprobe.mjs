import puppeteer from 'puppeteer-core';
const U='https://cortex-datum.pages.dev';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:360,height:800,isMobile:true,hasTouch:true,deviceScaleFactor:3});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=qs'+Date.now(),{waitUntil:'networkidle2'});
await wait(1000);
await p.touchscreen.touchStart(180,6);
for(let y=20;y<=260;y+=20){await p.touchscreen.touchMove(180,y);await wait(16);}
await p.touchscreen.touchEnd();
await wait(700);
const dom = await p.evaluate(() => {
  const tiles=[...document.querySelectorAll('#shade .qs-tile')].map(t=>({q:t.dataset.q, firstChild:t.firstElementChild&&t.firstElementChild.tagName, text:t.textContent.trim(), html:t.innerHTML.slice(0,40)}));
  const sliders=[...document.querySelectorAll('#shade .qs-slider')].map(s=>{
    const i=s.querySelector('.qs-track i'); const inp=s.querySelector('input');
    const tr=s.querySelector('.qs-track');
    const cs=getComputedStyle(inp);
    return {s:s.dataset.s, cls:s.className, fill:i&&i.style.width, fillPx:i&&Math.round(i.getBoundingClientRect().width), trackPx:Math.round(tr.getBoundingClientRect().width), inputOpacity:cs.opacity, inputAppearance:cs.appearance, inputW:Math.round(inp.getBoundingClientRect().width), inputH:Math.round(inp.getBoundingClientRect().height), disabled:inp.disabled};
  });
  const emoji=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const emojiTiles=tiles.filter(t=>emoji.test(t.text));
  return {tiles, sliders, emojiTiles: emojiTiles.length, muted: (document.querySelector('#shade .qs-sliders .muted')||{}).textContent};
});
console.log(JSON.stringify(dom,null,1));
const clip = await p.evaluate(()=>{const r=document.querySelector('#shade .qs-tiles').getBoundingClientRect(); return {x:0,y:Math.max(0,Math.round(r.y)-6),width:360,height:Math.round(r.height)+120};});
await p.screenshot({path:'/downloads/shade-tiles-3x.png', clip});
await b.close();
