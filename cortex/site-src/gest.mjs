import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];
for(const lang of ['en','ar']){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'});await wait(2000);
 await p.tap('[data-app="notes"]');await wait(900);
 const n0=await p.evaluate(()=>[...document.querySelectorAll('.window')].filter(w=>!w.classList.contains('min')&&getComputedStyle(w).visibility!=='hidden').length);
 const rtl=lang==='ar';const sx=rtl?410:2,ex=rtl?250:160;
 const cdp=await p.target().createCDPSession();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:400}]});
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+(ex-sx)*i/8,y:402}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(900);
 const n1=await p.evaluate(()=>[...document.querySelectorAll('.window')].filter(w=>!w.classList.contains('min')&&getComputedStyle(w).visibility!=='hidden').length);
 const ok=n0===1&&n1===0&&!errs.length;console.log(ok?'ok':'FAIL',lang,n0,n1,errs);if(!ok)f.push(lang);await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
