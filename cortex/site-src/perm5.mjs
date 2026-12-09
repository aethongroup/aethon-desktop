import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];
for(const [lang,theme,native] of [['en','emerald',0],['ar','frost',0],['en','emerald',1],['ar','glass',1]]){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l,t,n)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.theme',JSON.stringify(t));
  if(n){const st={camera:'denied'};window.OmniNative={listApps:()=>'[]',permState:id=>st[id]||'off',requestPerm:id=>{st[id]='on'},openPermSettings:()=>true,openAppSettings:()=>true,isLauncher:()=>false,hasAllFilesAccess:()=>false};}},lang,theme,native);
 await p.goto('http://localhost:8765/#/app/settings',{waitUntil:'networkidle2'});await wait(2500);
 const r=await p.evaluate(()=>{const rows=[...document.querySelectorAll('.perm-row')].map(r=>r.querySelector('b').textContent+':'+r.querySelector('.perm-b').textContent);return{rows,signin:!!document.querySelector('#st-signin'),emoji:!!document.querySelector('.aeth-auth button')&&getComputedStyle(document.querySelector('.aeth-auth')).display!=='none'};});
 const need=native?9:5; const ok=r.rows.length>=need&&r.signin&&!r.emoji&&!errs.length;
 if(native){await p.evaluate(()=>document.querySelector('[data-pg="cam"]')&&document.querySelector('[data-pg="cam"]').click());}
 console.log(ok?'ok':'FAIL',lang,native?'native':'web',JSON.stringify(r.rows),errs);if(!ok)f.push(lang+native);
 await p.screenshot({path:`/tmp/perm5-${lang}-${native}.png`});await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
