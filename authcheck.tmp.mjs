import WebSocket from 'ws';
const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank',{method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl,{perMessageDeflate:false});
let id=0; const p=new Map();
ws.on('message',m=>{const d=JSON.parse(m); if(d.id&&p.has(d.id)){p.get(d.id)(d);p.delete(d.id);}});
await new Promise(r=>ws.on('open',r));
const send=(method,params={})=>new Promise(res=>{const i=++id;p.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,120));};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Page.navigate',{url:'https://lucid-aethon.pages.dev/?cb='+Date.now()});
await wait(9000);
const READ = `JSON.stringify({lang:document.documentElement.lang,pageDir:document.documentElement.dir,
  modalDir:(document.querySelector('.aeth-m')||{}).dir,
  h2:(document.querySelector('.aeth-m h2')||{}).textContent,
  b1:((document.querySelectorAll('.aeth-m button.b')[0]||{}).textContent||'').trim().slice(0,22)})`;
console.log('build    ', await ev("(document.querySelector('meta[name=lucid-build]')||{}).content"));
console.log('en       ', await ev(READ));
await ev("document.documentElement.setAttribute('lang','ar-EG');document.documentElement.setAttribute('dir','rtl');window.__PAUTH();1"); await wait(800);
console.log('ar live  ', await ev(READ));
await ev("document.documentElement.setAttribute('lang','en');document.documentElement.setAttribute('dir','ltr');window.__PAUTH();1"); await wait(800);
console.log('back en  ', await ev(READ));
await ev("(function(){var s=document.querySelector('#setLang');s.value='he-IL';s.dispatchEvent(new Event('change'));return 1})()");
await wait(8000);
console.log('he-IL    ', await ev(READ));
console.log('-- fault: null __PTR, repaint --');
console.log('ptr now  ', await ev("window.__PTR = null; typeof window.__PTR"));
await ev("window.__PAUTH();1"); await wait(800);
console.log('he-IL x  ', await ev(READ));
ws.close(); process.exit(0);
