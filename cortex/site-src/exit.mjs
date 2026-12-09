import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];
for(const [lang,theme,w,h] of [['en','emerald',412,860],['ar','frost',360,800],['en','glass',1280,720]]){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setViewport({width:w,height:h,isMobile:w<600,hasTouch:w<600});
 await p.evaluateOnNewDocument((l,t)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.theme',JSON.stringify(t));window.__calls=[];window.OmniNative={listApps:()=>'[]',exitApp:()=>window.__calls.push('exit'),minimizeApp:()=>window.__calls.push('min')};},lang,theme);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'});await wait(2000);
 await p.evaluate(()=>window.__omniRequestExit());await wait(500);
 const r=await p.evaluate(()=>{const c=document.querySelector('#exit-dlg .ex-card');const rc=c&&c.getBoundingClientRect();return{n:document.querySelectorAll('#exit-dlg [data-x]').length,txt:[...document.querySelectorAll('#exit-dlg [data-x]')].map(x=>x.textContent),inView:rc&&rc.bottom<=innerHeight+1&&rc.left>=0&&rc.right<=innerWidth+1};});
 await p.screenshot({path:`/tmp/exit-${lang}-${w}.png`});
 await p.click('#exit-dlg [data-x=min]');await wait(400);await p.evaluate(()=>window.__omniRequestExit());await wait(400);await p.click('#exit-dlg [data-x=exit]');await wait(400);
 await p.evaluate(()=>window.__omniRequestExit());await wait(400);await p.click('#exit-dlg [data-x=cancel]');await wait(400);
 const c=await p.evaluate(()=>({calls:window.__calls,left:!!document.getElementById('exit-dlg')}));
 const ok=r.n===3&&r.inView&&JSON.stringify(c.calls)==='["min","exit"]'&&!c.left&&!errs.length;
 console.log(ok?'ok':'FAIL',lang,w,JSON.stringify(r),JSON.stringify(c),errs);if(!ok)f.push(lang+w);await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
