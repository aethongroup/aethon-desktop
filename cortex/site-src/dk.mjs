import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let fails=[];const ok=(c,m)=>{if(!c)fails.push(m)};
for(const [lang,w,h,native] of [['en',412,860,0],['ar',412,860,0],['en',360,640,0],['en',800,360,0],['en',412,860,1]]){
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1.4});
await p.evaluateOnNewDocument((l,nat)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.homeScroll','"pages"');window.__calls=[];
 if(nat) window.OmniNative={listApps:()=>'[]',openSystemApp:(k)=>{window.__calls.push(k);return true}};
 window.open=(u)=>{window.__calls.push('open:'+u)};
 const oc=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){window.__calls.push('a:'+this.href)};
 const ic=HTMLInputElement.prototype.click; HTMLInputElement.prototype.click=function(){window.__calls.push('in:'+this.type+':'+this.getAttribute('capture'))};
},lang,native);
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
const info=await p.evaluate(()=>{const d=document.querySelector('.sys-dock').getBoundingClientRect();const last=[...document.querySelectorAll('.pg-page .app-icon')].map(e=>e.getBoundingClientRect().bottom);return {n:document.querySelectorAll('[data-sys]').length,dockTop:d.top,dockBottom:d.bottom,ih:innerHeight,maxIcon:Math.max(...last),w:d.width,iw:innerWidth}});
console.log(lang,w,h,native,JSON.stringify(info));
ok(info.n===4,'4 dock');ok(info.dockBottom<=info.ih+1,'dock in view');ok(info.maxIcon<=info.dockTop+2,'grid not under dock '+info.maxIcon+'>'+info.dockTop);ok(info.w<=info.iw,'dock width');
for(const id of ['phone','web','msg','camera']){await p.tap(`[data-sys="${id}"]`);await wait(150);}
const calls=await p.evaluate(()=>window.__calls);console.log(JSON.stringify(calls));
if(native) ok(JSON.stringify(calls)==='["phone","browser","messages","camera"]','native calls');
else ok(calls[0]==='a:tel:'&&calls[1].startsWith('open:https')&&calls[2]==='a:sms:'&&calls[3].startsWith('in:file:environment'),'web calls');
if(lang==='en'&&w===412&&!native) await p.screenshot({path:'/tmp/v45-en.png'}); if(lang==='ar') await p.screenshot({path:'/tmp/v45-ar.png'});
await p.close();}
console.log('FAILS',JSON.stringify(fails)); await b.close();
