import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/v4-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const lum=(r,g,bl)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(bl)};
const ratio=(a,b)=>{const L1=lum(...a),L2=lum(...b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
const px=async(p,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
// parse "rgb(r, g, b)" or "color(srgb r g b / a)" or "rgba(...)" into [r,g,b,a] 0-255
const parse=(s)=>{ if(!s) return null; const m=s.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
  if(m) return [Math.round(+m[1]*255),Math.round(+m[2]*255),Math.round(+m[3]*255), m[4]?+m[4]:1];
  const n=s.match(/[\d.]+/g); if(!n) return null; return [ +n[0],+n[1],+n[2], n[3]!==undefined?+n[3]:1 ]; };
for (const [theme,name] of [['emerald','desk-win'],['frost','desk-win-light']]) {
  const d=await b.newPage(); await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
  await d.evaluateOnNewDocument((th)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.uiMode',JSON.stringify('desktop'));localStorage.setItem('omni.wallpaper',JSON.stringify('dune'));localStorage.setItem('omni.theme',JSON.stringify(th));},theme);
  await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  // placeholder contrast BEFORE opening a window
  const ph=parse(await d.evaluate(()=>getComputedStyle(document.querySelector('.os-search input'),'::placeholder').color));
  const fbg=await px(d,640,120);
  const comp=ph?[0,1,2].map(i=>Math.round(ph[i]*ph[3]+fbg[i]*(1-ph[3]))):null;
  console.log(`placeholder ${theme}: composited rgb(${comp}) on rgb(${fbg}) contrast ${comp?ratio(comp,fbg):'?'}:1`);
  const at=await d.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
  await d.mouse.click(at.x,at.y); await wait(2600);
  const s1=await d.evaluate(()=>({cue:document.querySelector('.window').classList.contains('has-more'),
    scrollable:(()=>{const bd=document.querySelector('.w-body');return bd.scrollHeight-bd.clientHeight;})()}));
  await d.screenshot({path:'/downloads/glass/'+name+'.png'});
  await d.evaluate(()=>{const bd=document.querySelector('.w-body'); bd.scrollTop=bd.scrollHeight;});
  await wait(700);
  const s2=await d.evaluate(()=>{const bd=document.querySelector('.w-body'); const last=bd.lastElementChild; const lr=last?last.getBoundingClientRect():null; const w=document.querySelector('.window').getBoundingClientRect();
    return {cue:document.querySelector('.window').classList.contains('has-more'), lastTag:last?last.tagName+'.'+String(last.className).slice(0,24):null,
      lastBottom:lr?Math.round(lr.bottom):null, winBottom:Math.round(w.bottom), reachable: !!(lr && lr.bottom<=w.bottom+1 && lr.top>=w.top)};});
  console.log(name, 'at open', JSON.stringify(s1), 'at bottom', JSON.stringify(s2));
  await d.screenshot({path:'/downloads/glass/'+name+'-bottom.png'});
  await d.close();
}
await b.close(); srv.kill();
