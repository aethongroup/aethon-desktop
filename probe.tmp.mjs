import WebSocket from 'ws';
const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank',{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl,{perMessageDeflate:false});
let id=0; const p=new Map();
ws.on('message',m=>{const d=JSON.parse(m); if(d.id&&p.has(d.id)){p.get(d.id)(d);p.delete(d.id);}});
await new Promise(r=>ws.on('open',r));
const send=(method,params={})=>new Promise(res=>{const i=++id;p.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,150));};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Page.navigate',{url:'https://lucid-aethon.pages.dev/?cb='+Date.now()});
await wait(8000);
await ev("document.documentElement.setAttribute('lang','ar-EG');document.documentElement.setAttribute('dir','rtl');document.body.setAttribute('dir','rtl');1"); await wait(1200);
const probe = `JSON.stringify({
  btnTitle:(document.querySelector('.aeth-auth > button')||{}).title,
  btnHasMarks:/[\\u2066-\\u2069\\u200e\\u200f]/.test((document.querySelector('.aeth-auth > button')||{}).title||''),
  h2:(document.querySelector('.aeth-m h2')||{}).textContent,
  h2HasMarks:/[\\u2066-\\u2069\\u200e\\u200f]/.test((document.querySelector('.aeth-m h2')||{}).textContent||'')})`;
console.log('ar-EG:', await ev(probe));
ws.close(); process.exit(0);
