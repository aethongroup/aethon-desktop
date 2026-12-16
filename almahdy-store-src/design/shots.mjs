import {spawn} from 'child_process';
import fs from 'fs';
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=9340','--user-data-dir=/tmp/uds'+Date.now(),'--allow-file-access-from-files','about:blank'], {stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},120000);
let list=null;
for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:9340/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
if(!list){console.log('NO CHROME');process.exit(1)}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};
const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id])pend[m.id](m.result)};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');
const W=ms=>new Promise(r=>setTimeout(r,ms));
for(const [f,out] of [['/downloads/mahdy3/design/A.html','icons_sheet_A'],['/downloads/mahdy3/design/B.html','icons_sheet_B']]){
  await send('Emulation.setDeviceMetricsOverride',{width:760,height:1160,deviceScaleFactor:2,mobile:false});
  await send('Page.navigate',{url:'file://'+f});
  await W(2000);
  const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
  fs.writeFileSync('/downloads/cr/'+out+'.png',Buffer.from(r.data,'base64'));
  console.log('shot',out);
}
try{chrome.kill()}catch(e){}
process.exit(0);
