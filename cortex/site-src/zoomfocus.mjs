import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','ar');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'networkidle2',timeout:40000});await wait(2500);
const st=()=>p.evaluate(()=>{const vv=window.visualViewport;const i=document.querySelector('#hs-input');return {scale:vv?+vv.scale.toFixed(4):null,vvw:vv?Math.round(vv.width):null,fs:i?getComputedStyle(i).fontSize:null,focused:document.activeElement&&document.activeElement.id}});
console.log('before focus', JSON.stringify(await st()));
await p.evaluate(()=>document.querySelector('#hs-input').focus());
await wait(800);
console.log('after focus ', JSON.stringify(await st()));
await p.screenshot({path:'/tmp/zp-focus.png'});
const sizes=await p.evaluate(()=>{
  const out=[];
  for(const el of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea, select')){
    const cs=getComputedStyle(el);
    if(cs.display==='none')continue;
    out.push({id:el.id||el.className.slice(0,18),fs:cs.fontSize});
  }
  return out;
});
console.log('fields', JSON.stringify(sizes));
await b.close();
