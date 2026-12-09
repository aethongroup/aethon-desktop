import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/s4-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
// Arabic phone, home + window
for (const win of [false,true]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.theme',JSON.stringify('emerald'));localStorage.setItem('omni.wallpaper',JSON.stringify('aurora'));});
  await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  if(win){const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/الإعدادات|Settings/.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}});
    await p.touchscreen.tap(t.x,t.y); await wait(2800);}
  const st=await p.evaluate(()=>({lang:document.documentElement.lang,dir:document.documentElement.dir}));
  await p.screenshot({path:'/downloads/glass/ar-'+(win?'win':'home')+'.png'});
  console.log('ar', win?'win':'home', JSON.stringify(st));
  await p.close();
}
// desktop 1280x720, window floating over the wallpaper (this is where glass is visible)
const d=await b.newPage();
await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
await d.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.wallpaper',JSON.stringify('dune'));localStorage.setItem('omni.theme',JSON.stringify('emerald'));});
await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
const t=await d.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}});
await d.mouse.click(t.x,t.y); await wait(2800);
await d.screenshot({path:'/downloads/glass/desk-win.png'});
console.log('desktop shot', JSON.stringify(await d.evaluate(()=>({wall:document.body.dataset.wallpaper,ui:document.body.dataset.ui}))));
await d.close(); await b.close(); srv.kill();
