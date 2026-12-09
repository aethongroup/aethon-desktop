import puppeteer from 'puppeteer-core';
import fs from 'fs';
const lang=process.argv[2]||'en', theme=process.argv[3]||'frost', only=process.argv[4];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const p = await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:1100,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument((lang,theme)=>{localStorage.setItem('omni.lang',lang);localStorage.setItem('omni.theme',JSON.stringify(theme));},lang,theme);
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(3000);
const ids = await p.evaluate(()=>Object.keys(window.__omni.APPS).filter(i=>i!=='home'));
console.log(ids.join(' '));
fs.mkdirSync('/tmp/lm',{recursive:true});
// low-contrast scan
const scan = () => p.evaluate(() => {
  const lum=c=>{const m=c.match(/[\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};
  const bgOf=el=>{let e=el;while(e){const c=getComputedStyle(e).backgroundColor;const m=c.match(/[\d.]+/g);if(m&&(m.length<4||+m[3]>.5))return c;e=e.parentElement}return 'rgb(233,238,248)'};
  const bad=[];document.querySelectorAll('body *').forEach(el=>{ if(!el.childNodes.length)return; const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!own)return; const r=el.getBoundingClientRect(); if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight)return; const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity===0)return; if(cs.webkitTextFillColor==='rgba(0, 0, 0, 0)')return; const fg=cs.color,bg=bgOf(el); const a=lum(fg),bb=lum(bg); const cr=(Math.max(a,bb)+.05)/(Math.min(a,bb)+.05); if(cr<3.2)bad.push((el.id||el.className||el.tagName).toString().slice(0,40)+' "'+el.textContent.trim().slice(0,24)+'" '+cr.toFixed(1)+' fg='+fg+' bg='+bg)});
  return bad.slice(0,15)});
console.log('HOME', JSON.stringify(await scan(),null,0));
await p.screenshot({path:`/tmp/lm/${lang}-${theme}-home.png`});
for (const id of ids) { if(only&&!only.split(',').includes(id))continue;
  await p.evaluate(id=>window.__omni.wm.openApp(id),id); await wait(900);
  console.log(id.toUpperCase(), JSON.stringify(await scan()));
  await p.screenshot({path:`/tmp/lm/${lang}-${theme}-${id}.png`});
  await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove())}); await wait(150);
}
console.log('errs',JSON.stringify(errs)); await b.close();
