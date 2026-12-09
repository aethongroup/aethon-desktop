import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
for(const lang of ['en','ar']){
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument((lang)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',lang);
 const st={files:false,nacc:false,home:false,calls:[]}; window.__st=st;
 window.OmniNative={listApps:()=>'[]',getIcon:()=>'',listDir:()=>'{"entries":[]}',hasAllFilesAccess:()=>st.files,requestAllFilesAccess:()=>{st.calls.push('files')},
  listNotifications:()=>'[]',hasNotificationAccess:()=>st.nacc,requestNotificationAccess:()=>{st.calls.push('nacc')},isLauncher:()=>st.home,openHomeSettings:()=>{st.calls.push('home');return true}};
 let perm='default'; Object.defineProperty(window,'Notification',{value:{get permission(){return perm},requestPermission:async()=>{window.__st.calls.push('notif');perm=window.__deny?'denied':'granted';return perm}},configurable:true});
},lang);
await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(2000);
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const rows=()=>p.evaluate(()=>[...document.querySelectorAll('.perm-row')].map(r=>({n:r.querySelector('b').textContent,b:r.querySelector('.perm-b').textContent,btns:[...r.querySelectorAll('button')].map(x=>x.textContent)})));
let r=await rows(); console.log(lang,JSON.stringify(r));
ok(r.length===4,'4 rows '+r.length); ok(r.filter(x=>x.btns.length).length===4,'4 grantable');
// scroll to perms and tap through
await p.evaluate(()=>document.querySelector('#st-perms').scrollIntoView());
// deny notifications
await p.evaluate(()=>{window.__deny=true}); await p.tap('[data-pg="notif"]'); await wait(700);
r=await rows(); ok(r[0].btns.length===2,'denied shows Retry+settings'); 
await p.evaluate(()=>{window.__deny=false}); await p.tap('[data-pg="notif"]'); await wait(700);
r=await rows(); ok(r[0].btns.length===0,'notif granted -> no btn');
for(const id of ['nacc','files','home']){ await p.tap(`[data-pg="${id}"]`); await wait(300);}
let calls=await p.evaluate(()=>window.__st.calls); ok(['nacc','files','home'].every(x=>calls.includes(x)),'native calls '+calls);
await p.evaluate(()=>{Object.assign(window.__st,{files:true,nacc:true,home:true})}); await p.evaluate(()=>window.dispatchEvent(new Event('focus'))); await wait(500);
r=await rows(); ok(r.every(x=>x.btns.length===0),'all ON after return '+JSON.stringify(r));
await p.evaluate(()=>window.__omni.wm.openApp('settings'));
await p.close();}
// browser w/o native
const p=await b.newPage(); await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>localStorage.setItem('aethon_splash_i','0'));
await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(1500);
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const n=await p.evaluate(()=>document.querySelectorAll('.perm-row').length); console.log('plain browser rows',n); ok(n>=2,'plain rows');
console.log('FAILS',JSON.stringify(fails)); await b.close();
