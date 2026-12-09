import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/dk2-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const lum=(r,g,bl)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(bl)};
const ratio=(a,b)=>{const L1=lum(...a),L2=lum(...b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
async function open(theme,wall){
  const d=await b.newPage();
  await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
  await d.evaluateOnNewDocument((th,wl)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.uiMode',JSON.stringify('desktop'));localStorage.setItem('omni.wallpaper',JSON.stringify(wl));localStorage.setItem('omni.theme',JSON.stringify(th));},theme,wall);
  await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  const at=await d.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el&&el.getBoundingClientRect();return r?{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}:null;});
  if(at){await d.mouse.click(at.x,at.y); await wait(2800);}
  return d;
}
const px=async(p,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
for (const [theme,name] of [['emerald','desk-win'],['frost','desk-win-light']]) {
  const d=await open(theme,'dune');
  const st=await d.evaluate(()=>{const w=document.querySelector('.window');const c=getComputedStyle(w);const r=w.getBoundingClientRect();return {ui:document.body.dataset.ui,bg:c.backgroundColor,bf:c.backdropFilter,rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};});
  console.log(name, JSON.stringify(st));
  await d.screenshot({path:'/downloads/glass/'+name+'.png'});
  await d.close();
}
// translucency at 1280: same pixel inside the floating window over two wallpapers
const s={};
for (const wall of ['aurora','dune']) { const d=await open('emerald',wall);
  const r=await d.evaluate(()=>{const w=document.querySelector('.window').getBoundingClientRect();return [Math.round(w.x+w.width/2), Math.round(w.y+w.height-30)];});
  s[wall]=await px(d,r[0],r[1]); await d.close(); }
const dd=s.aurora.map((v,i)=>Math.abs(v-s.dune[i]));
console.log('desktop window pixel aurora rgb('+s.aurora+') vs dune rgb('+s.dune+') delta '+dd.join(',')+' translucent='+dd.some(v=>v>2));
await b.close(); srv.kill();
