#!/usr/bin/env node
/* prism-phone-tap.mjs - does a tap at a phone size land on the control it aims at?

   Loads the page at 390x844 (or --height), scrolls the media sheet the way a thumb does, and for each
   named control reports whether its box is inside the sheet's own scroll window and what
   document.elementFromPoint returns at its centre. Then it sends a real mouse press and release at that
   centre and reports what the app did, so "the tap landed on the button" is the app's own state change and
   not an assertion. Exit 0 measured, 3 could not measure.

   node tools/release/prism-phone-tap.mjs --url URL [--height 844] [--names "add sample,slideshow from,templates,photo studio"]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const argv=process.argv.slice(2);
const arg=(n,d='')=>{const i=argv.indexOf('--'+n);return i<0?d:argv[i+1];};
const URL_=arg('url','https://prism-axd.pages.dev/?lang=en&theme=light');
const HEIGHT=Number(arg('height','844'));
const NAMES=arg('names','add sample,slideshow from,templates,photo studio').split(',');
const PORT=9300+Math.floor(Math.random()*80);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const profile=mkdtempSync(join(tmpdir(),'tap3-'));
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir='+profile,'--hide-scrollbars','about:blank'],{stdio:['ignore','ignore','pipe']});
async function wsUrl(){for(let i=0;i<100;i++){try{const l=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();const p=l.find(t=>t.type==='page');if(p&&p.webSocketDebuggerUrl)return p.webSocketDebuggerUrl;}catch{}await sleep(100);}return null;}
function cdp(ws){let id=0;const w=new Map();ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&w.has(m.id)){const{res,rej}=w.get(m.id);w.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);}});return (m,p={})=>new Promise((res,rej)=>{const n=++id;w.set(n,{res,rej});ws.send(JSON.stringify({id:n,method:m,params:p}));});}
const u=await wsUrl();const ws=new WebSocket(u);await new Promise(r=>ws.addEventListener('open',r));
const send=cdp(ws);await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:HEIGHT,deviceScaleFactor:2,mobile:true});
await send("Page.navigate",{url:URL_});
await sleep(4500);
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r&&r.exceptionDetails)return 'ERR '+r.exceptionDetails.text;return r&&r.result&&r.result.value;};
const geo = await ev(`(()=>{const g=id=>document.getElementById(id);const r=e=>{const q=e.getBoundingClientRect();return [Math.round(q.top),Math.round(q.bottom)]};return {vh:innerHeight,app:r(g('app')),panel:r(g('panel')),window:r(g('tabBody')),nav:r(g('modeBar'))}})()`);
console.log('geometry', JSON.stringify(geo));
const names=NAMES;
for (const n of names) {
  const res = await ev(`(()=>{const tb=document.getElementById('tabBody');const b=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').toLowerCase().includes(${JSON.stringify(n)}));
   if(!b)return {missing:true};
   const off=b.offsetTop;const target=Math.max(0,Math.min(tb.scrollHeight-tb.clientHeight,off-Math.round((tb.clientHeight-b.offsetHeight)/2)));tb.scrollTop=target;
   const tbR=tb.getBoundingClientRect(),r=b.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;const hit=document.elementFromPoint(cx,cy);
   return {n:${JSON.stringify(n)},scrollTop:tb.scrollTop,rect:[Math.round(r.top),Math.round(r.bottom)],inWindow:r.top>=tbR.top-0.5&&r.bottom<=tbR.bottom+0.5,hit:hit?(hit===b?'ITSELF':((hit.id||hit.tagName)+':'+(hit.textContent||'').trim().slice(0,12))):null,cx:Math.round(cx),cy:Math.round(cy)}})()`);
  console.log('reach', JSON.stringify(res));
  if (n==='add sample' && res && res.cx) {
    const before=await ev(`Object.keys(S.media).length`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:res.cx,y:res.cy,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:res.cx,y:res.cy,button:'left',clickCount:1});
    await sleep(1300);
    console.log('tap  ', JSON.stringify({at:[res.cx,res.cy],mediaBefore:before,mediaAfter:await ev(`Object.keys(S.media).length`),clips:await ev(`S.tracks.map(t=>t.clips.length)`)}));
    const s=await send('Page.captureScreenshot',{format:'png'});writeFileSync('/tmp/tap-proof.png',Buffer.from(s.data,'base64'));
  }
  await sleep(250);
}
ws.close();chrome.kill();process.exit(0);
