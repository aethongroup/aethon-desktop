import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
async function run(locale, seed){
  const c=await b.createBrowserContext(); const p=await c.newPage();
  await p.evaluateOnNewDocument((l)=>{Object.defineProperty(navigator,'language',{get:()=>l});Object.defineProperty(navigator,'languages',{get:()=>[l]});},locale);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await p.goto('http://localhost:8899/?cb='+Math.random(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,1800));
  if(seed){ await p.evaluate((s)=>localStorage.setItem('omni.lang',s),seed); await p.goto('http://localhost:8899/?cb='+Math.random(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,1800)); }
  const opened=await p.evaluate(()=>{const m=document.getElementById('lang-modal'); if(!m) return false; m.hidden=false; return true;});
  await new Promise(r=>setTimeout(r,1200));
  const st=await p.evaluate(()=>{const cur=document.querySelector('.lm-item.cur'); const all=document.querySelectorAll('.lm-item'); return {items:all.length, cur:cur?cur.dataset.lang:null, htmlLang:document.documentElement.lang, dir:document.documentElement.dir};});
  return {locale, seed:seed||null, opened, ...st, p};
}
const a=await run('ar-EG'); console.log('ar-EG no stored:', JSON.stringify({opened:a.opened,items:a.items,cur:a.cur,htmlLang:a.htmlLang,dir:a.dir}));
await a.p.screenshot({path:'/downloads/lang-picker-ar.png'});
const f=await run('ar-EG','fr'); console.log('ar-EG with stored fr:', JSON.stringify({opened:f.opened,items:f.items,cur:f.cur,htmlLang:f.htmlLang,dir:f.dir}));
await b.close();
