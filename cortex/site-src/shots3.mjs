import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/s3-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
async function shot(name,{theme='emerald',lang='en',openWin=false}={}) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((th,lg)=>{localStorage.setItem('omni.lang',JSON.stringify(lg));localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.theme',JSON.stringify(th));},theme,lang);
  await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
  await wait(2600);
  const st=await p.evaluate(()=>({th:document.body.getAttribute('data-theme'),lang:document.documentElement.lang}));
  if(openWin){
    const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings|الإعدادات/i.test(e.textContent||'')); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
    await p.touchscreen.tap(t.x,t.y); await wait(2800);
  }
  await p.screenshot({path:'/downloads/glass/'+name+'.png'});
  console.log(name, JSON.stringify(st));
  await p.close();
}
await shot('d-home',{});
await shot('l-home',{theme:'frost'});
await shot('d-win',{openWin:true});
await shot('l-win',{theme:'frost',openWin:true});
await shot('ar-home',{lang:'ar'});
await shot('ar-win',{lang:'ar',openWin:true});
await b.close(); srv.kill();
