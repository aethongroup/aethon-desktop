import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let fails=[];const ok=(c,m)=>{if(!c)fails.push(m)};
for(const lang of ['en','ar']){
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.evaluateOnNewDocument((l)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.homeScroll','"pages"');window.OmniNative={listApps:()=>'[]',isLauncher:()=>true,openSystemApp:()=>true}},lang);
await p.goto('http://localhost:8765/?launcher=1',{waitUntil:'networkidle2'}); await wait(2000);
const vis=()=>p.evaluate(()=>[...document.querySelectorAll('.window')].filter(w=>getComputedStyle(w).visibility!=='hidden'&&!w.classList.contains('min')).map(w=>w.querySelector('.w-title').textContent));
const wins=()=>p.evaluate(()=>document.querySelectorAll('.window').length);
const tapHome=async(sel)=>{await p.tap(sel);await wait(700)};
const back=async()=>{await p.tap('.window.sheet.focus .w-close');await wait(500)};
// topbar/titlebar visibility
ok(await p.evaluate(()=>getComputedStyle(document.getElementById('topbar')).display==='none'),'topbar hidden');
// 1) home -> about -> browser(from about) -> files(from browser) 3 deep via app tiles inside apps
await tapHome('[data-app="about"]'); let v=await vis(); ok(v.length===1,'about only '+v);
await p.evaluate(()=>window.__omni.wm.openApp('browser')); await wait(600); v=await vis(); ok(v.length===1,'browser only');
await p.evaluate(()=>window.__omni.wm.openApp('files')); await wait(600); v=await vis(); ok(v.length===1,'files only');
const tb=await p.evaluate(()=>{const t=document.querySelector('.window.focus .titlebar');const r=t.getBoundingClientRect();const kids=[...t.children].filter(c=>getComputedStyle(c).display!=='none').map(c=>c.className);return {h:Math.round(r.height),kids}});
console.log(lang,'titlebar',JSON.stringify(tb)); ok(tb.kids.length===1&&tb.kids[0]==='w-actions'&&tb.h<=44,'only back button');
if(lang==='en') await p.screenshot({path:'/tmp/n-files.png'});
const names=[];names.push((await vis())[0]);
await back(); v=await vis(); names.push(v[0]); ok(v.length===1&&v[0]!==names[0],'back -> browser');
await back(); v=await vis(); names.push(v[0]); ok(v.length===1,'back -> about');
await back(); v=await vis(); ok(v.length===0&&await wins()===0,'back -> home'); names.push('home');
console.log(lang,'stack order',JSON.stringify(names));
// 2) android back (popstate) semantic: history.back
await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(500); await p.evaluate(()=>window.__omni.wm.openApp('timer')); await wait(500);
await p.evaluate(()=>window.dispatchEvent(new PopStateEvent('popstate'))); await wait(600); v=await vis(); ok(v.length===1&&v[0]!==names[0],'popstate -> notes '+v);
await p.evaluate(()=>window.dispatchEvent(new PopStateEvent('popstate'))); await wait(600); ok(await wins()===0,'popstate -> home');
// 3) reopening an app already in stack: A,B then open A from B -> back returns B
await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(400); await p.evaluate(()=>window.__omni.wm.openApp('todo')); await wait(400); await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(500);
let t1=(await vis())[0]; await back(); let t2=(await vis())[0]; ok(t1!==t2&&t2,'reopen A from B then back -> B ('+t1+'>'+t2+')'); await back(); ok(await wins()===0,'then home'); 
await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(c=>c.click())); await wait(300);
// 4) openAddress from home (search) then back -> home
await p.evaluate(()=>window.__omni.openAddress('omni://world/x')); await wait(600); ok((await vis()).length===1,'address opens browser'); await back(); ok(await wins()===0,'back from address -> home');
// 5) minimize returns to previous
await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(300); await p.evaluate(()=>window.__omni.wm.openApp('todo')); await wait(500);
await p.evaluate(()=>document.querySelector('.window.focus .w-min').click()); await wait(400); v=await vis(); ok(v.length===1,'min -> previous visible '+v);
if(lang==='ar') await p.screenshot({path:'/tmp/n-ar.png'});
await p.close();}
console.log('FAILS',JSON.stringify(fails)); await b.close();
