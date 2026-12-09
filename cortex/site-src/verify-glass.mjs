import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/');
const sharp = require2('sharp');
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/vg-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const lum=(r,g,bl)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(bl)};
const ratio=(a,b)=>{const L1=lum(...a),L2=lum(...b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
async function open(theme,wall,win){
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((th,wl)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.theme',JSON.stringify(th));localStorage.setItem('omni.wallpaper',JSON.stringify(wl));},theme,wall);
  await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2600);
  if(win){const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}});
    await p.touchscreen.tap(t.x,t.y); await wait(2800);}
  return p;
}
const px=async(p,path,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
// status strip contrast, dark and light
for (const [th,wall] of [['emerald','aurora'],['frost','aurora']]) {
  const p=await open(th,wall,false);
  const col=await p.evaluate(()=>{const e=document.querySelector('#os-status');return getComputedStyle(e).color.match(/\d+/g).map(Number).slice(0,3)});
  const bg=await px(p,'x',250,14);
  console.log(`status ${th}: text rgb(${col}) on rgb(${bg}) contrast ${ratio(col,bg)}:1`);
  await p.screenshot({path:`/downloads/glass/${th==='frost'?'l':'d'}-home.png`});
  await p.close();
}
// window translucency: same window pixel over two different wallpapers
const samples={};
for (const wall of ['aurora','dune']) {
  const p=await open('emerald',wall,true);
  samples[wall]=await px(p,'x',200,700);
  if(wall==='aurora'){await p.screenshot({path:'/downloads/glass/d-win.png'});}
  await p.close();
}
const d=samples.aurora.map((v,i)=>Math.abs(v-samples.dune[i]));
console.log('window body pixel aurora rgb('+samples.aurora+') vs dune rgb('+samples.dune+') delta '+d.join(','));
console.log('translucent =', d.some(v=>v>2));
const p2=await open('frost','aurora',true); await p2.screenshot({path:'/downloads/glass/l-win.png'}); await p2.close();
await b.close(); srv.kill();
