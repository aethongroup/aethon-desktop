import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const UA='Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
let fails=[];
for (const [lang,theme,w,h,ui] of [['en','emerald',412,860,'phone'],['ar','frost',360,800,'phone'],['en','glass',1280,720,'desktop']]) {
  const p = await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,100)));
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:w<600,hasTouch:w<600});
  await p.evaluateOnNewDocument((l,t,ui)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.theme',JSON.stringify(t));if(ui==='desktop')localStorage.setItem('omni.uiMode','"desktop"');},lang,theme,ui);
  await p.goto(process.argv[2]||'http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2500);
  const r = await p.evaluate(()=>{const e=document.querySelector('.aeth-auth');const bt=e&&e.querySelector('button');const rc=bt&&bt.getBoundingClientRect();return{exists:!!e,disp:e&&getComputedStyle(e).display,w:rc?rc.width:0,authApi:!!(window.AethonAuth)};});
  const tag=lang+'/'+w; const ok=(!r.exists||r.disp==='none')&&r.w===0&&errs.length===0;
  console.log(ok?'ok  ':'FAIL',tag,JSON.stringify(r),errs); if(!ok)fails.push(tag);
  await p.screenshot({path:`/tmp/noemoji-${lang}-${w}.png`}); await p.close();
}
console.log('FAILS',JSON.stringify(fails)); await b.close();
