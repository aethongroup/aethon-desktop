import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
let first=true;
await p.evaluateOnNewDocument(()=>{ if(!sessionStorage.getItem('i')){sessionStorage.setItem('i','1');localStorage.clear();sessionStorage.setItem('omni.unlocked','1');} localStorage.setItem('aethon_splash_i','0')});
await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(2000);
const tapSel=async(sel,idx=0)=>{const r=await p.evaluate((sel,idx)=>{const b=[...document.querySelectorAll(sel)][idx]; b.scrollIntoView({block:'center'}); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}},sel,idx); await p.touchscreen.tap(r.x,r.y); await wait(500)};
const shot=async(n)=>{await p.evaluate(()=>document.querySelectorAll('.w-close').forEach(c=>c.click())); await wait(500); await p.screenshot({path:`/tmp/${n}.png`})};
const state=()=>p.evaluate(()=>({wp:document.getElementById('wp')?.style.background.slice(0,50),ls:localStorage.getItem('omni.wallpaper'),theme:document.body.dataset.theme,accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),icons:document.body.dataset.icons}));
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
// preset
await tapSel('.wall-th[data-w]:not([data-w="aurora"])',5); let s=await state(); ok(s.wp&&s.wp.includes('gradient'),'preset applied '+JSON.stringify(s)); await shot('wp-preset');
// photo via file input
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const inp=await p.$('#st-mywall'); await inp.uploadFile('/tmp/photo.jpg'); await wait(2500);
s=await state(); ok(/^"my:\d+"$/.test(s.ls||''),'photo selected '+JSON.stringify(s)); ok(s.wp&&s.wp.includes('blob:'),'photo bg '+s.wp);
await shot('wp-photo');
// reload persistence
await p.reload({waitUntil:'networkidle2'}); await wait(2500); s=await state(); ok(s.wp&&s.wp.includes('blob:'),'persist after reload '+JSON.stringify(s));
await p.screenshot({path:'/tmp/wp-reload.png'});
// appearance settings
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const names=await p.evaluate(()=>({acc:document.querySelectorAll('.swatch[data-c]').length,th:document.querySelectorAll('[data-th],[data-theme]').length,is:document.querySelectorAll('[data-is]').length}));
console.log(JSON.stringify(names));
const before=await state();
if(names.acc) {await tapSel('.swatch[data-c]',3); const a=await state(); ok(a.accent!==before.accent,'accent '+before.accent+'>'+a.accent);}
if(names.th) {await tapSel('[data-th],[data-theme]',2); const a=await state(); ok(a.theme!==before.theme,'theme '+before.theme+'>'+a.theme);}
if(names.is) {await tapSel('[data-is]',2); const a=await state(); ok(a.icons!==before.icons,'icons '+before.icons+'>'+a.icons);}
await p.reload({waitUntil:'networkidle2'}); await wait(2000); const after=await state(); console.log('after reload',JSON.stringify(after));
// native hook
await p.evaluate(()=>{window.OmniNative={pickImage(){ const c=document.createElement('canvas');c.width=64;c.height=64;const x=c.getContext('2d');x.fillStyle='#0f0';x.fillRect(0,0,64,64);window.__omniImage(c.toDataURL('image/jpeg').split(',')[1],'image/jpeg');}}});
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
console.log('native btn',await p.evaluate(()=>!!document.querySelector('#ph-native')));
console.log(JSON.stringify(e),'FAILS',JSON.stringify(fails)); await b.close();
