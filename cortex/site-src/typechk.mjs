import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/ty-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const lum=(r,g,bl)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(bl)};
const ratio=(a,b)=>{const L1=lum(...a),L2=lum(...b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
const px=async(p,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
for (const [w,lang] of [[390,'ar'],[390,'en']]) {
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:w,height:842,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2900);
  const info=await p.evaluate(()=>{const n=document.querySelector('.os-grid .ai-name'); const cs=getComputedStyle(n);
    const b=n.getBoundingClientRect(); return {fs:cs.fontSize, fw:cs.fontWeight, color:cs.color, box:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};});
  const bg=await px(p, info.box[0]+2, info.box[1]+info.box[3]-2);
  const col=(info.color.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
  console.log(w,lang,JSON.stringify(info),'bg rgb('+bg+')','contrast',ratio(col,bg)+':1');
  await p.screenshot({path:'/downloads/glass/type-'+w+'-'+lang+'.png'});
  await p.close();
}
await b.close(); srv.kill();
