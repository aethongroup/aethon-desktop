import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
for(const [lang,hs] of (process.env.C?[process.env.C.split(':')]:[['en','vertical'],['ar','vertical'],['en','pages'],['ar','pages']])){
const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument((l,hs)=>{ if(!sessionStorage.getItem('i')){sessionStorage.setItem('i','1');localStorage.clear();sessionStorage.setItem('omni.unlocked','1');} localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.homeScroll',JSON.stringify(hs))},lang,hs);
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
const n=s=>p.evaluate(s=>document.querySelectorAll(s).length,s);
ok(await n('.widget')===0,lang+hs+' widgets gone'); ok(await n('#w-world')===0,'w-world'); ok(await n('#hs-input')===1,lang+hs+' search kept'); ok(await n('.app-icon')>=15,lang+hs+' icons');
const tapSel=async(sel,idx=0)=>{const r=await p.evaluate((sel,idx)=>{const b=[...document.querySelectorAll(sel)][idx]; b.scrollIntoView({block:'center'}); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}},sel,idx); await p.touchscreen.tap(r.x,r.y); await wait(500)};
const home=async()=>{await p.evaluate(()=>document.querySelectorAll('.w-close').forEach(c=>c.click())); await wait(600)};
// preset
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800); await tapSel('.wall-th[data-w]:not([data-w="aurora"])',5); await home();
if(lang==='en'&&hs==='vertical') await p.screenshot({path:'/tmp/h39-preset.png'});
const lum=async()=>p.evaluate(()=>{const c=document.createElement('canvas');return null});
// photo
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const inp=await p.$('#st-mywall'); await inp.uploadFile('/tmp/photo.jpg'); await wait(2500); await home();
ok(await p.evaluate(()=>document.getElementById('wp').style.background.includes('blob:')),lang+hs+' photo bg');
ok(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor==='rgba(0, 0, 0, 0)'),lang+hs+' body transparent');
await p.screenshot({path:`/tmp/h39-photo-${lang}-${hs}.png`});
await p.reload({waitUntil:'networkidle2'}); await wait(4000);
ok(await p.evaluate(()=>document.getElementById('wp').style.background.includes('blob:')),lang+hs+' persist');
if(lang==='en'&&hs==='vertical') await p.screenshot({path:'/tmp/h39-reload.png'});
// search toggle
await p.evaluate(()=>{localStorage.setItem('omni.homeSearch','false')}); await p.reload({waitUntil:'networkidle2'}); await wait(2000);
ok(await n('#hs-input')===0,lang+hs+' search off'); ok(await n('.app-icon')>=15,lang+hs+' icons w/o search'); ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow');
if(lang==='en'&&hs==='vertical') await p.screenshot({path:'/tmp/h39-nosearch.png'});
console.log(lang,hs,JSON.stringify(e)); await p.close();}
console.log('FAILS',JSON.stringify(fails)); await b.close();
