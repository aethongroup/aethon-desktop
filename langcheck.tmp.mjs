import WebSocket from 'ws';
const t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', {method:'PUT'})).json();
const ws = new WebSocket(t.webSocketDebuggerUrl, {perMessageDeflate:false});
let id=0; const p=new Map();
ws.on('message', m=>{const d=JSON.parse(m); if(d.id&&p.has(d.id)){p.get(d.id)(d);p.delete(d.id);}});
await new Promise(r=>ws.on('open',r));
const send=(method,params={})=>new Promise(res=>{const i=++id;p.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true});return r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,100));};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Page.navigate',{url:'https://lucid-aethon.pages.dev/?cb='+Date.now()});
await wait(9000);
const READ=`JSON.stringify({build:(document.querySelector('meta[name=lucid-build]')||{}).content,lang:document.documentElement.lang,dir:document.documentElement.dir,
 ph:((document.querySelector('[data-i18n-ph]')||{}).placeholder||'').slice(0,30),
 texts:[...document.querySelectorAll('[data-i18n]')].slice(0,4).map(n=>n.textContent.trim().slice(0,24))})`;
const pick=async c=>{await ev(`(function(){var s=document.querySelector('#setLang');s.value='${c}';s.dispatchEvent(new Event('change'));return 1})()`); await wait(7000);};
console.log('start   ', await ev(READ));
await pick('he-IL'); console.log('he-IL   ', await ev(READ));
await pick('en');    console.log('back en ', await ev(READ));
await pick('lb-LU'); console.log('lb-LU   ', await ev(READ));
await pick('en');    console.log('back en ', await ev(READ));
ws.close(); process.exit(0);
