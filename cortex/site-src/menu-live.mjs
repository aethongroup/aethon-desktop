import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
let fails=[]; const ok=(c,m)=>{ if(!c){fails.push(m);console.log('FAIL:',m);} else console.log('ok  ',m); };
const UA='Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
for (const [lang,theme,w,h] of [['en','emerald',412,860],['ar','frost',360,640]]) {
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(String(e&&e.message||e).slice(0,120)));
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument((lang,theme)=>{ localStorage.clear();sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.lang',lang); localStorage.setItem('omni.theme',JSON.stringify(theme)); window.__copied=''; try{Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t;}},configurable:true});}catch{} },lang,theme);
  await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(3000);
  const tag=lang+'/'+w;
  const pt=await p.$eval('.pg-track .app-icon[data-app="files"], .os-grid .app-icon[data-app="files"]', el=>{const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});
  await p.mouse.move(pt.x,pt.y); await p.mouse.down(); await wait(520); await p.mouse.up(); await wait(400);
  const mi=await p.evaluate(()=>{const m=document.querySelector('.icon-menu');if(!m)return null;const r=m.getBoundingClientRect();return{acts:[...m.querySelectorAll('button')].map(b=>b.dataset.a),labels:[...m.querySelectorAll('button')].map(b=>b.innerText.trim()),x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),vw:window.innerWidth,vh:window.innerHeight};});
  ok(!!mi, tag+' live: long-press opens the menu');
  ok(mi && ['open','info','share','dock','hide','tidy'].every(a=>mi.acts.includes(a)), tag+' live: all six rows present '+JSON.stringify(mi&&mi.acts));
  ok(mi && mi.x>=8 && mi.y>=8 && mi.x+mi.w<=mi.vw-8 && mi.y+mi.h<=mi.vh-8, tag+' live: menu inside the screen');
  await p.click('.icon-menu button[data-a="share"]'); await wait(500);
  ok(/#\/app\/files$/.test(await p.evaluate(()=>window.__copied)||''), tag+' live: share copies the app link');
  await p.screenshot({path:`/tmp/live-menu-${lang}.png`});
  ok(errs.length===0, tag+' live: no page errors '+JSON.stringify(errs.slice(0,2)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails)); await b.close();
