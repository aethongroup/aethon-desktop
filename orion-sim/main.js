const {app,BrowserWindow,Menu,session,shell}=require('electron');
const HOSTS=['orion-2t5.pages.dev','lucid-aethon.pages.dev','aethonforge.pages.dev','redline-monitor.pages.dev','prism-axd.pages.dev','aethon-eon.pages.dev','aethongroup.pages.dev','github.com'];
const okUrl=u=>{try{const x=new URL(u);return x.protocol==='https:'&&HOSTS.some(h=>x.hostname===h||x.hostname.endsWith('.'+h))}catch(e){return false}};const path=require('path');const fs=require('fs');
const SHOT=process.env.ORION_SHOTDIR||'';
// fresh data folder per exe version: a new exe always starts at the installer (earlier versions' installed state is not reused)
app.setPath('userData',path.join(app.getPath('appData'),'ORION-0.3.4'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function mk(){
 const w=new BrowserWindow({width:1280,height:800,minWidth:360,minHeight:520,backgroundColor:'#07090f',title:'ORION by DATUM',autoHideMenuBar:true,show:false,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 Menu.setApplicationMenu(null);
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!(/^(file|devtools|chrome-extension|data|blob):/.test(d.url)||okUrl(d.url))}));
 w.once('ready-to-show',()=>w.show());
 w.loadFile(path.join(__dirname,'index.html'));
 w.webContents.setWindowOpenHandler(({url})=>{if(okUrl(url))shell.openExternal(url);return {action:'deny'}});
 if(SHOT)w.webContents.once('did-finish-load',()=>shots(w).catch(e=>{fs.writeFileSync(path.join(SHOT,'error.txt'),String(e&&e.stack||e));app.exit(2)}));
 return w}
async function ev(w,js){return w.webContents.executeJavaScript("(()=>{const __r=("+js+");return (typeof __r==='object'||typeof __r==='function')?null:__r})()",true)}
async function snap(w,n){const img=await w.webContents.capturePage();fs.writeFileSync(path.join(SHOT,n+'.png'),img.toPNG())}
async function waitFor(w,js,ms=60000){const t=Date.now();while(Date.now()-t<ms){if(await ev(w,"!!("+js+")"))return true;await sleep(200)}throw new Error('timeout: '+js)}
const RUN2=process.env.ORION_RUN2==='1';
async function shots(w){
 fs.mkdirSync(SHOT,{recursive:true});
 if(RUN2){const log=[];const L2=s=>{log.push(s);fs.writeFileSync(path.join(SHOT,'log.txt'),log.join('\n'))};
  await sleep(120);await snap(w,'0-boot');
  L2('first frame data-pal '+await ev(w,"document.documentElement.getAttribute('data-pal')"));
  L2('first frame light '+await ev(w,"document.documentElement.classList.contains('light')"));
  L2('saved '+await ev(w,"localStorage.getItem('orion.v1')"));
  await sleep(1500);await snap(w,'0-boot-late');
  L2('late data-pal '+await ev(w,"document.documentElement.getAttribute('data-pal')"));
  app.exit(0);return}
 const log=[];const L=s=>{log.push(s);fs.writeFileSync(path.join(SHOT,'log.txt'),log.join('\n'))};
 L('platform '+process.platform+' electron '+process.versions.electron+' exe '+process.execPath);
 await sleep(500);await snap(w,'0-boot');L('userData '+app.getPath('userData'));await ev(w,"(()=>{const j=JSON.parse(localStorage.getItem('orion.v1')||'{}');j.v=1;j.pal='sand';j.settings=Object.assign({},j.settings,{pal:'sand',theme:'light'});localStorage.setItem('orion.v1',JSON.stringify(j));return 1})()");
 L('preset saved palette sand + light for the second run');
 await waitFor(w,"!!document.querySelector('.icard')",60000);await sleep(600);await snap(w,'1-installer-welcome');L('installer shown');
 const click=s=>ev(w,"document.querySelector('"+s+"').click()");
 await click('#bNext');await sleep(400);await snap(w,'2-installer-license');await click('#lacc');await click('#bNext');await sleep(300);
 await click('[data-n="1"]');await sleep(600);await snap(w,'3-installer-network');await click('#bNext');await sleep(300);await snap(w,'4-installer-disk');await click('#bNext');await sleep(300);
 await ev(w,"(()=>{const n=document.querySelector('#un');n.value='Boda';n.dispatchEvent(new Event('input'));const p=document.querySelector('#up');p.value='orion';p.dispatchEvent(new Event('input'));const q=document.querySelector('#up2');q.value='orion';q.dispatchEvent(new Event('input'))})()");
 await snap(w,'5-installer-account');await click('#bNext');await sleep(300);await click('#plk [data-v=aurora]');await click('#pin [data-i=write]');await sleep(400);await snap(w,'6-installer-personalise');await click('#bNext');await sleep(300);await snap(w,'7-installer-lucid');await click('#bNext');await sleep(300);await snap(w,'8-installer-review');await click('#bNext');await sleep(3000);await snap(w,'9-installing');
 await waitFor(w,"!document.querySelector('#ip')&&!!document.querySelector('#bNext')&&JSON.parse(localStorage.getItem('orion.v1')||'{}').installed",90000);await sleep(400);L('install done');await snap(w,'10-installer-done');
 await click('#bNext');
 await waitFor(w,"!!document.querySelector('#lb')&&document.querySelector('#login:not(.hidden)')",60000);await sleep(500);await snap(w,'11-first-run-lock-greeting');
 await ev(w,"(()=>{const p=document.querySelector('#lp');p.value='orion'})()");await click('#lb');
 await waitFor(w,"!!document.querySelector('#bar #surf')",20000);await sleep(800);await snap(w,'12-desktop-pill');L('desktop, no dock: '+await ev(w,"!document.querySelector('.dock')"));
 await ev(w,"__orion.openApp('notes')");await sleep(500);
 await ev(w,"(()=>{const t=document.querySelector('.win textarea');t.value='Meeting on Thursday with the DATUM team. We review the ORION launch plan. We must prepare the demo before the meeting.';t.dispatchEvent(new Event('input',{bubbles:true}))})()");
 await click('.win .dot.x');await sleep(500);
 await click('#blu');await sleep(500);
 await ev(w,"lucidAsk('summarize this')");await ev(w,"lucidAsk('how many words?')");await sleep(300);await snap(w,'13-lucid-over-maximised-note');
 L('lucid answers: '+await ev(w,"[...document.querySelectorAll('#sbody .lm.l .bub')].map(x=>x.innerText).slice(-2).join(' || ')"));
 await click('#sc');await sleep(500);await click('#cin');await sleep(500);await snap(w,'14-morph-card');await click('#sx');await sleep(500);await snap(w,'15-morph-panel');
 await ev(w,"(()=>{const c=document.querySelector('#cin');c.value='note';c.dispatchEvent(new Event('input'))})()");await sleep(300);await snap(w,'16-command-surface');
 await click('#sc');await sleep(400);await click('#bs');await sleep(500);await snap(w,'17-shelf');await click('#shelfbg');await sleep(300);
 await ev(w,"__orion.openApp('set')");await sleep(500);await ev(w,"document.querySelector('#ubc').click()");await sleep(2500);
 await ev(w,"document.querySelector('#updbox').scrollIntoView()");await sleep(300);await snap(w,'18-update-check');
 L('update box: '+await ev(w,"document.querySelector('#ust').innerText"));
 await ev(w,"(()=>{const b=document.querySelector('#srs');b.scrollIntoView();b.click()})()");await sleep(500);await snap(w,'19-confirm-gate');
 L('done');
 await ev(w,"(()=>{const j=JSON.parse(localStorage.getItem('orion.v1')||'{}');j.v=1;j.installed=true;j.pal='sand';j.settings=Object.assign({},j.settings,{pal:'sand',theme:'light'});localStorage.setItem('orion.v1',JSON.stringify(j));return 1})()");
 L('saved for the second run: palette sand, theme light, installed');
 setTimeout(()=>app.exit(0),300)}
app.whenReady().then(()=>{mk();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)mk()})});
app.on('window-all-closed',()=>app.quit());
