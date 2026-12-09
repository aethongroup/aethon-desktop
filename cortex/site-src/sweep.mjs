import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const p=await b.newPage();const errs=[];
p.on('pageerror',e=>errs.push('PAGE '+String(e).slice(0,120)));p.on('console',m=>{if(m.type()==='error')errs.push('CON '+m.text().slice(0,120))});p.on('requestfailed',r=>errs.push('REQ '+r.url().slice(0,100)));
await p.setUserAgent(UA);await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');});
await p.goto(process.argv[2]||'http://localhost:8765/',{waitUntil:'networkidle2'});await wait(2500);
const ids=await p.evaluate(()=>Object.keys(window.__omni.APPS));
console.log('apps',ids.length,ids.join(','));
for(const id of ids){const n0=errs.length;
 await p.evaluate(i=>{location.hash='#/app/'+i},id);await wait(1200);
 const r=await p.evaluate(()=>{const w=document.querySelector('.win,#app-view,main')||document.body;return{len:document.body.innerText.length,h:document.documentElement.scrollWidth>innerWidth+2}});
 await p.screenshot({path:`/tmp/sw-${id}.png`});
 console.log(id,JSON.stringify(r),errs.slice(n0).join(' | '));
 await p.evaluate(()=>{location.hash='#/'});await wait(300);}
console.log('TOTAL ERRS',errs.length);await b.close();
