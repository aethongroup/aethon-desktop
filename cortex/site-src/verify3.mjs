import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/v3-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const lum=(r,g,bl)=>{const f=(c)=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(bl)};
const ratio=(a,b)=>{const L1=lum(...a),L2=lum(...b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
const px=async(p,x,y)=>{const buf=await p.screenshot({clip:{x,y,width:1,height:1}});const {data}=await sharp(buf).raw().toBuffer({resolveWithObject:true});return [data[0],data[1],data[2]]};
// --- 1280 desktop, both themes: window scroll + last row reachable
for (const [theme,name] of [['emerald','desk-win'],['frost','desk-win-light']]) {
  const d=await b.newPage(); await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
  await d.evaluateOnNewDocument((th)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.uiMode',JSON.stringify('desktop'));localStorage.setItem('omni.wallpaper',JSON.stringify('dune'));localStorage.setItem('omni.theme',JSON.stringify(th));},theme);
  await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  const at=await d.evaluate(()=>{const el=[...document.querySelectorAll('.app-icon')].find(e=>/Settings/i.test(e.textContent||''));const r=el.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});
  await d.mouse.click(at.x,at.y); await wait(2600);
  const before=await d.evaluate(()=>{const bd=document.querySelector('.w-body'); const w=document.querySelector('.window');
    return {scrollH:bd.scrollHeight, clientH:bd.clientHeight, scrollable:bd.scrollHeight>bd.clientHeight, scrollbarW:bd.offsetWidth-bd.clientWidth, winH:Math.round(w.getBoundingClientRect().height)};});
  await d.evaluate(()=>{const bd=document.querySelector('.w-body'); bd.scrollTop=bd.scrollHeight;});
  await wait(500);
  const after=await d.evaluate(()=>{const sel=document.querySelector('.w-body select:last-of-type')||document.querySelector('.w-body select');
    const r=sel&&sel.getBoundingClientRect(); const w=document.querySelector('.window').getBoundingClientRect();
    return {lastRowBottom:r?Math.round(r.bottom):null, windowBottom:Math.round(w.bottom), fullyVisible: !!(r && r.bottom<=w.bottom-2), scrollTop:document.querySelector('.w-body').scrollTop};});
  console.log(name, JSON.stringify({...before,...after}));
  await d.screenshot({path:'/downloads/glass/'+name+'.png'});
  // placeholder contrast on the same page theme
  const pc=await d.evaluate(()=>{const i=document.querySelector('.os-search input'); if(!i) return null; const cs=getComputedStyle(i,'::placeholder'); return {color:cs.color, fill:cs.webkitTextFillColor};});
  const fieldBg=await px(d,640,120);
  const col=(pc&&pc.color.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
  if(col.length===3) console.log(`placeholder ${theme}: ${pc.color} on rgb(${fieldBg}) contrast ${ratio(col,fieldBg)}:1`);
  await d.close();
}
// --- Arabic 390: account label + screenshot
{
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.theme',JSON.stringify('emerald'));});
  await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2800);
  const info=await p.evaluate(()=>{const btn=document.getElementById('datumAccountBtn'); const i=document.querySelector('.os-search input');
    return {acct: btn?btn.textContent.trim():null, ph:i?i.placeholder:null, lang:document.documentElement.lang};});
  console.log('ar home', JSON.stringify(info));
  const pc=await p.evaluate(()=>{const i=document.querySelector('.os-search input'); const cs=getComputedStyle(i,'::placeholder'); return cs.color;});
  const fbg=await px(p,200,100); const col=pc.match(/[\d.]+/g).slice(0,3).map(Number);
  console.log(`placeholder ar dark: ${pc} on rgb(${fbg}) contrast ${ratio(col,fbg)}:1`);
  await p.screenshot({path:'/downloads/glass/ar-home.png'});
  await p.close();
}
// --- phone landscape
{
  const p=await b.newPage(); await p.setUserAgent(UA);
  await p.setViewport({width:800,height:360,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2600);
  const ui=await p.evaluate(()=>({ui:document.body.dataset.ui, tv:document.body.classList.contains('tv'), w:innerWidth,h:innerHeight}));
  console.log('landscape 800x360', JSON.stringify(ui));
  await p.screenshot({path:'/downloads/glass/land-800.png'});
  await p.close();
}
await b.close(); srv.kill();
