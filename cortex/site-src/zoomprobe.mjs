import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','ar');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(BASE+'/?lang=ar&cb='+Date.now(),{waitUntil:'networkidle2',timeout:40000});await wait(2600);
const m=async(tag)=>{
  const r=await p.evaluate(()=>{
    const de=document.documentElement, vv=window.visualViewport;
    let over=0,worst=null;
    for(const el of document.querySelectorAll('*')){
      const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden')continue;
      const b=el.getBoundingClientRect(); if(b.width<2)continue;
      const o=Math.round(b.right-de.clientWidth), u=Math.round(-b.left);
      if(o>1||u>1){over++; if(!worst||o>worst.o)worst={el:el.tagName+(el.id?'#'+el.id:'')+(typeof el.className==='string'&&el.className?'.'+el.className.trim().split(/\s+/)[0]:''),o,u,w:Math.round(b.width)};}
    }
    return {iw:window.innerWidth, cw:de.clientWidth, sw:de.scrollWidth, vvw:vv?Math.round(vv.width):null, scale:vv?+vv.scale.toFixed(3):null, over, worst};
  });
  console.log(tag.padEnd(26), JSON.stringify(r));
  return r;
};
await m('home');
// 1. search results open
await p.evaluate(()=>{const i=document.querySelector('#hs-input');i.value='a';i.dispatchEvent(new Event('input',{bubbles:true}));});
await wait(700); await m('search results open');
await p.screenshot({path:'/tmp/zp-search.png'});
await p.evaluate(()=>{const i=document.querySelector('#hs-input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#hs-results').hidden=true;});
await wait(300);
// 2. start menu open
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('omni:start')));
await wait(900); await m('start menu open');
await p.screenshot({path:'/tmp/zp-start.png'});
await p.evaluate(()=>{const s=document.getElementById('start-menu'); if(s)s.hidden=true;});
await wait(300);
// 3. rotation: landscape then back
await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await wait(1200); await m('landscape');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await wait(1200); await m('back to portrait');
await p.screenshot({path:'/tmp/zp-back.png'});
await b.close();
