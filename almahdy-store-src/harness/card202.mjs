import {spawn} from 'child_process';import fs from 'fs';
const PORT=9940+Math.floor(Math.random()*9);
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_c202'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},50000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,400))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);let id=0;const pend={};
const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id])pend[m.id](m.result)};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; CPH2557) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Almahdy-Android/1.0.16'});
await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.AlmahdyProbe={report:function(){}};Element.prototype.requestFullscreen=function(){return Promise.resolve()};'});
const q=async(e)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:e});return r.result&&r.result.value};
await send('Page.navigate',{url:'http://localhost:8811/'});await new Promise(r=>setTimeout(r,3000));
console.log('CARD:',await q("(document.getElementById('enrNote')||{}).innerText"));
const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/cr/t202_card.png',Buffer.from(s.data,'base64'));
process.exit(0);
