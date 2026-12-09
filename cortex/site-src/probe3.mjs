import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/p3-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const px=async(p,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
for (const wall of ['aurora','dune']) {
  const d=await b.newPage(); await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
  await d.evaluateOnNewDocument((wl)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.uiMode',JSON.stringify('desktop'));localStorage.setItem('omni.wallpaper',JSON.stringify(wl));},wall);
  await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  const w=await d.evaluate(()=>({wall:document.body.dataset.wallpaper, ws:getComputedStyle(document.body).backgroundImage.slice(0,80)}));
  const at=await d.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
  await d.mouse.click(at.x,at.y); await wait(2600);
  const wallPx=await px(d,1240,690);
  const winPx=await px(d,480,600);
  console.log(wall, JSON.stringify(w), 'wallpaperPx', wallPx, 'windowPx', winPx);
  await d.close();
}
await b.close(); srv.kill();
