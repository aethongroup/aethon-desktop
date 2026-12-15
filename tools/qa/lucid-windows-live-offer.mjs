import {writeFile} from 'node:fs/promises';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const old='1.10.49';
const live='https://datum-dl.pages.dev/version/lucid/windows';
const target=await fetch(live,{signal:AbortSignal.timeout(12000)}).then(r=>{if(!r.ok)throw Error(`Live feed HTTP ${r.status}`);return r.json();});
const parse=v=>v.split('.').map(Number);
const newer=(a,b)=>{const x=parse(a),y=parse(b),i=x.findIndex((n,j)=>n!==y[j]);return i>=0&&x[i]>y[i];};
if(target.state!=='build'||!/^\d+\.\d+\.\d+$/.test(target.version)||!newer(target.version,old))throw Error(`Not measured: ${live} must name a build newer than ${old}; got ${target.state}/${target.version}`);
console.log(`Live route reports ${target.version}; looking for a real shell push and a visible, unobscured card for that version after the opening screen leaves.`);
let page;
for(let i=0;i<35;i++){
  const list=await fetch('http://127.0.0.1:9338/json/list',{signal:AbortSignal.timeout(900)}).then(r=>r.json()).catch(()=>[]);
  page=list.find(p=>p.type==='page'&&p.url.startsWith('file:')&&p.url.includes('app.asar'));
  if(page)break;
  await delay(1000);
}
if(!page)throw Error('Not measured: no packaged file: renderer was available.');
const ws=new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('CDP open timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('CDP connection failed'));},{once:true});});
let id=0;
function call(method,params={}){return new Promise((resolve,reject)=>{const seq=++id;const timer=setTimeout(()=>{ws.removeEventListener('message',read);reject(Error('CDP timed out: '+method));},5000);function read(e){const r=JSON.parse(e.data);if(r.id!==seq)return;clearTimeout(timer);ws.removeEventListener('message',read);if(r.error)reject(Error(r.error.message));else resolve(r.result);}ws.addEventListener('message',read);ws.send(JSON.stringify({id:seq,method,params}));});}
const expression=`(()=>{const c=document.querySelector('#otacard'),button=c?.querySelector('.ota-go');const st=c&&getComputedStyle(c),r=c?.getBoundingClientRect(),br=button?.getBoundingClientRect(),hit=br&&document.elementFromPoint(br.left+br.width/2,br.top+br.height/2);return {url:location.href,cover:!!document.querySelector('#lucidopen,#lucidopen-pre'),receivesPointer:!!(button&&hit&&button.contains(hit)),events:(window.__lucidOtaLog||[]).slice(-22),card:c&&{text:c.innerText,button:button?.innerText,display:st.display,visibility:st.visibility,opacity:st.opacity,width:r.width,height:r.height,onscreen:r.top>=0&&r.bottom<=innerHeight}};})()`;
try{
 let snap,seen=false;
 for(let i=0;i<25;i++){
  const r=await call('Runtime.evaluate',{expression,returnByValue:true});
  if(r.exceptionDetails)throw Error('Renderer read failed');
  snap=r.result.value;
  const e=snap.events; const c=snap.card;
  seen=e.some((s,i)=>s.what==='state'&&s.extra?.status==='available'&&s.extra.current===old&&s.extra.version===target.version&&e.slice(0,i).some(x=>x.what==='pushed'))&&!snap.cover&&snap.receivesPointer&&!!(c&&c.text.includes(target.version)&&c.button&&c.display!=='none'&&c.visibility==='visible'&&Number(c.opacity)>0&&c.width>0&&c.height>0&&c.onscreen);
  if(seen)break;
  await delay(1000);
 }
 await writeFile('proof/renderer.json',JSON.stringify(snap,null,2));
 const shot=await call('Page.captureScreenshot',{format:'png'});
 await writeFile('proof/offer.png',Buffer.from(shot.data,'base64'));
 console.log(JSON.stringify(snap));
 if(!seen){console.error(`FAIL: expected a shell push and visible ${target.version} offer; see renderer snapshot.`);process.exitCode=1;}
 else console.log(`PASS: packaged ${old} received and rendered the real ${target.version} offer. Install was not attempted.`);
}finally{ws.close();}
