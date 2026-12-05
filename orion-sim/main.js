const {app,BrowserWindow,Menu,session}=require('electron');const path=require('path');const fs=require('fs');
const SHOT=process.env.ORION_SHOTDIR||'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function mk(){
 const w=new BrowserWindow({width:1280,height:800,minWidth:360,minHeight:520,backgroundColor:'#07090f',title:'ORION by DATUM',autoHideMenuBar:true,show:true,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 Menu.setApplicationMenu(null);
 session.defaultSession.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!/^(file|devtools|chrome-extension):/.test(d.url)}));
 w.loadFile(path.join(__dirname,'index.html'));
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 if(SHOT)w.webContents.once('did-finish-load',()=>shots(w).catch(e=>{fs.writeFileSync(path.join(SHOT,'error.txt'),String(e&&e.stack||e));app.exit(2)}));
 return w}
async function ev(w,js){return w.webContents.executeJavaScript(js,true)}
async function snap(w,n){const img=await w.webContents.capturePage();fs.writeFileSync(path.join(SHOT,n+'.png'),img.toPNG())}
async function waitFor(w,js,ms=60000){const t=Date.now();while(Date.now()-t<ms){if(await ev(w,js))return true;await sleep(200)}throw new Error('timeout: '+js)}
async function shots(w){
 fs.mkdirSync(SHOT,{recursive:true});
 const log=[];const L=s=>{log.push(s);fs.writeFileSync(path.join(SHOT,'log.txt'),log.join('\n'))};
 L('platform '+process.platform+' electron '+process.versions.electron+' exe '+process.execPath);
 await waitFor(w,"!!document.querySelector('.icard')",60000);await sleep(600);await snap(w,'1-installer');L('installer shown');
 const click=s=>ev(w,"document.querySelector('"+s+"').click()");
 await click('#bNext');await sleep(300);await click('#bNext');await sleep(300);
 await ev(w,"(()=>{const n=document.querySelector('#un');n.value='Boda';n.dispatchEvent(new Event('input'));const p=document.querySelector('#up');p.value='orion';p.dispatchEvent(new Event('input'));const q=document.querySelector('#up2');q.value='orion';q.dispatchEvent(new Event('input'))})()");
 await snap(w,'2-installer-user');
 await click('#bNext');await sleep(300);await click('#bNext');await sleep(3500);await snap(w,'3-installing');L('installing');
 await waitFor(w,"!document.querySelector('#ip')&&!!document.querySelector('#bNext')",90000);await sleep(400);await snap(w,'4-installer-done');L('install done');
 await click('#bNext');
 await waitFor(w,"!!document.querySelector('#lb')&&document.querySelector('#login:not(.hidden)')",60000);await sleep(500);await snap(w,'5-first-run-login');L('first run login');
 await ev(w,"(()=>{const p=document.querySelector('#lp');p.value='orion'})()");await click('#lb');
 await waitFor(w,"!!document.querySelector('#dock')",20000);await sleep(800);
 await click('[data-a=files]');await sleep(500);await click('[data-a=term]');await sleep(500);
 await ev(w,"(()=>{const i=document.querySelector('.win:last-of-type #ti');i.value='neofetch';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))})()");
 await ev(w,"(()=>{const ws=__orion.WINS();ws[0].x=120;ws[0].y=80;ws[0].el.style.left='120px';ws[0].el.style.top='80px';ws[1].x=420;ws[1].y=150;ws[1].el.style.left='420px';ws[1].el.style.top='150px'})()");
 await sleep(500);await snap(w,'6-desktop-two-windows');
 L('desktop windows: '+await ev(w,"__orion.WINS().map(x=>x.app).join(',')"));
 L('done');setTimeout(()=>app.exit(0),300)}
app.whenReady().then(()=>{mk();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)mk()})});
app.on('window-all-closed',()=>app.quit());
