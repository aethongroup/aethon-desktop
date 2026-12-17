// Proof for the microphone-denied modal: inside the app (the bridge is there)
// the settings path must be gone and the retry named; in a plain browser it
// stays, because there is no Android dialog to raise again.
import {spawn} from 'child_process';import fs from 'fs';
const B='http://localhost:8811';const PORT=9933;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_mic'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},150000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result)}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url:B+'/?demo=1'});
await new Promise(r=>setTimeout(r,5000));
const q=async(e,aw)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:!!aw,timeout:60000,expression:e});return r.result&&r.result.value};
const shot=async(n)=>{const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/cr/'+n+'.png',Buffer.from(s.data,'base64'))};
const TXT=`(function(){var e=document.getElementById('md');return e?e.innerText.split(String.fromCharCode(10)).join(' | '):'NO MODAL'})()`;
const stub=`micState=async function(){return 'denied'};`;
const res={};
await q(stub);
res.stateBrowser=await q("(async function(){return await micState()})()",true);
await q("delete window.AlmahdyProbe; micFail('paper',{name:'NotAllowedError'})",true);
await new Promise(r=>setTimeout(r,900));
res.browser=await q(TXT);
await shot('mic_browser');
await q("try{modal()}catch(e){}");
await new Promise(r=>setTimeout(r,600));
await q("window.AlmahdyProbe={report:function(){}}; micFail('paper',{name:'NotAllowedError'})",true);
await new Promise(r=>setTimeout(r,900));
res.app=await q(TXT);
await shot('mic_app');
res.hasSettingsBrowser=String(res.browser||'').includes('إعدادات المتصفح');
res.hasSettingsApp=String(res.app||'').includes('إعدادات المتصفح');
res.appNamesRetry=String(res.app||'').includes('جرّب تاني');
console.log(JSON.stringify(res,null,1));
process.exit(0);
