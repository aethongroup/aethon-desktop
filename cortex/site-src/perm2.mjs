import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let fails=[]; const ok=(c,m)=>{ if(!c){fails.push(m);console.log('FAIL:',m);} else console.log('ok  ',m); };
for(const lang of ['en','ar']){
  const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
  await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument((lang)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',lang);
    const st={files:false,nacc:false,home:false,calls:[]}; window.__st=st;
    window.OmniNative={listApps:()=>'[]',getIcon:()=>'',listDir:()=>'{"entries":[]}',hasAllFilesAccess:()=>st.files,requestAllFilesAccess:()=>{st.calls.push('files')},
      listNotifications:()=>'[]',hasNotificationAccess:()=>st.nacc,requestNotificationAccess:()=>{st.calls.push('nacc')},isLauncher:()=>st.home,openHomeSettings:()=>{st.calls.push('home');return true}};
    let perm='default'; Object.defineProperty(window,'Notification',{value:{get permission(){return perm},requestPermission:async()=>{window.__st.calls.push('notif');perm=window.__deny?'denied':'granted';return perm}},configurable:true});
  },lang);
  await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
  await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
  // click via the page (a headless focus event re-renders the rows and can detach a handle mid-tap)
  const click = (sel) => p.evaluate((sel)=>{ const e=document.querySelector(sel); if(!e) return false; e.click(); return true; }, sel);
  const rows=()=>p.evaluate(()=>[...document.querySelectorAll('.perm-row')].map(r=>({n:r.querySelector('b').textContent,btns:r.querySelectorAll('button').length})));
  let r=await rows(); ok(r.length===4, lang+' 4 permission rows');
  await p.evaluate(()=>{window.__deny=true}); ok(await click('[data-pg="notif"]'), lang+' tapped Allow (notifications)'); await wait(700);
  r=await rows(); ok(r[0].btns===2, lang+' denied shows Retry + Open settings: '+JSON.stringify(r[0]));
  await p.evaluate(()=>{window.__deny=false}); await click('[data-pg="notif"]'); await wait(700);
  r=await rows(); ok(r[0].btns===0, lang+' granted hides the button');
  for(const id of ['nacc','files','home']){ await click(`[data-pg="${id}"]`); await wait(300); }
  const calls=await p.evaluate(()=>window.__st.calls);
  ok(['nacc','files','home'].every(x=>calls.includes(x)), lang+' native calls '+JSON.stringify(calls));
  await p.evaluate(()=>{Object.assign(window.__st,{files:true,nacc:true,home:true})}); await p.evaluate(()=>window.dispatchEvent(new Event('focus'))); await wait(600);
  r=await rows(); ok(r.every(x=>x.btns===0), lang+' all on after return: '+JSON.stringify(r.map(x=>x.btns)));
  await p.close();
}
const p=await b.newPage(); await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>localStorage.setItem('aethon_splash_i','0'));
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(1500);
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(800);
const n=await p.evaluate(()=>document.querySelectorAll('.perm-row').length); console.log('plain browser rows',n); ok(n>=2,'plain browser shows web permissions');
console.log('FAILS',JSON.stringify(fails)); await b.close();
