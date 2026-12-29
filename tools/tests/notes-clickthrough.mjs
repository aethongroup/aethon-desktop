// Click-through for محادثة مع نفسك: sign in on the fixture room, open the notes, save, reload, search, and - with
// crypto.subtle removed - read the plain-storage warning off the page.
//
//   node tools/tests/fixture-room.mjs --port 8124 &     # or let this start it
//   node tools/tests/notes-clickthrough.mjs [plain]
//
// The first version of this harness stored ah.room as a raw string while the app stores JSON, so the app read null and
// painted its sign-in screen - the same "written by one side, read by another" shape that costs a day. Values go in the
// way the app writes them.
import { spawn } from 'node:child_process';
import http from 'node:http';
const PORT=9345;
const PLAIN = process.argv[2]==='plain';
const NAME='zz-lane-'+Date.now().toString(36);
const PIN='482913';
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--user-data-dir=/tmp/notesC'+(PLAIN?'P':''),'--remote-debugging-port='+PORT,'about:blank'],{stdio:'ignore'});
const get=(p,m='GET')=>new Promise((res,rej)=>{const r=http.request({host:'127.0.0.1',port:PORT,path:p,method:m},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res(d));});r.on('error',rej);r.end();});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{await get('/json/version');break}catch(e){await sleep(250)}}
const tab=JSON.parse(await get('/json/new?'+encodeURIComponent('about:blank'),'PUT'));
const ws=new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let id=0; const send=(m,p)=>new Promise(res=>{const mid=++id;const h=ev=>{const o=JSON.parse(ev.data);if(o.id===mid){ws.removeEventListener('message',h);res(o.result);}};ws.addEventListener('message',h);ws.send(JSON.stringify({id:mid,method:m,params:p}));});
await send('Page.enable',{}); await send('Runtime.enable',{});
await send('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('ah.room',JSON.stringify('http://127.0.0.1:8124'))}catch(e){}
${PLAIN?"try{Object.defineProperty(crypto,'subtle',{value:undefined,configurable:true})}catch(e){}":""}`});
await send('Emulation.setDeviceMetricsOverride',{width:420,height:900,deviceScaleFactor:2,mobile:true});
const ev=async(e)=>(await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true})).result.value;
await send('Page.navigate',{url:'http://127.0.0.1:8124/'});
await sleep(3500);
// create the account on the local server, then sign in through the app's own form
await ev(`fetch('http://127.0.0.1:8124/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:${JSON.stringify(NAME)},pin:${JSON.stringify(PIN)},mode:'create'})}).then(r=>r.json())`);
await ev(`(function(){document.getElementById('nameIn').value=${JSON.stringify(NAME)};document.getElementById('pinIn').value=${JSON.stringify(PIN)};document.getElementById('nameBtn').click()})()`);
await sleep(4000);
await send('Page.navigate',{url:'http://127.0.0.1:8124/'});
await sleep(4500);
console.log('after reload, text:', (await ev(`document.body.innerText.replace(/\\s+/g,' ').slice(0,140)`)));
console.log('keys after reload:', await ev(`JSON.stringify(Object.keys(localStorage).filter(k=>k.indexOf('ah.')===0))`));
console.log('body after reload:', await ev(`document.body.innerText.replace(/\\s+/g,' ').slice(0,200)`));
console.log('data-chat values:', await ev(`JSON.stringify([...new Set([...document.querySelectorAll('[data-chat]')].map(e=>e.getAttribute('data-chat')))].slice(0,20))`));
console.log('sections:', await ev(`JSON.stringify([...document.querySelectorAll('section, .sect')].map(e=>(e.id||e.className||'').slice(0,30)).slice(0,12))`));
console.log('self entry:', await ev(`!!document.querySelector('[data-chat="self"]')`));
// open the chat section if it is behind a tab
await ev(`(function(){const b=[...document.querySelectorAll('[data-tab],[data-go],[data-nav]')].find(x=>/chat|شات/i.test((x.getAttribute('data-tab')||x.getAttribute('data-go')||x.textContent||''))); if(b)b.click()})()`);
await sleep(1500);
console.log('self entry after tab:', await ev(`!!document.querySelector('[data-chat="self"]')`));
await ev(`(function(){const b=document.querySelector('[data-chat="self"]'); if(b)b.click()})()`);
await sleep(1500);
console.log('composer:', await ev(`!!document.getElementById('ahSelfMsg')`), '| warning:', await ev(`(function(){const e=document.querySelector('.ah-selfthread .ah-att-err'); return e?e.textContent:'(none)'})()`));
await ev(`(function(){const i=document.getElementById('ahSelfMsg'); if(!i)return; i.value='فكرة مشروع: منصة مذاكرة https://example.com/prompt'; document.querySelector('[data-chat="selfsend"]').click()})()`);
await sleep(1500);
console.log('notes after save:', await ev(`document.querySelectorAll('.ah-note').length`));
console.log('warning after save:', await ev(`(function(){const e=document.querySelector('.ah-selfthread .ah-att-err'); return e?e.textContent:'(none)'})()`));
console.log('storage keys:', await ev(`JSON.stringify(Object.keys(localStorage).filter(k=>k.indexOf('ah.self')===0))`));
console.log('plaintext in encrypted blob:', await ev(`(function(){const k=Object.keys(localStorage).filter(x=>x.indexOf('ah.self.')===0&&x.indexOf('.plain')<0)[0]; if(!k)return 'no envelope'; const v=localStorage.getItem(k); return v.indexOf('example.com')>=0})()`));
await send('Page.navigate',{url:'http://127.0.0.1:8124/'});
await sleep(4000);
await ev(`(function(){const b=document.querySelector('[data-chat="self"]'); if(b)b.click()})()`);
await sleep(1800);
console.log('after reload notes:', await ev(`document.querySelectorAll('.ah-note').length`), '| warning:', await ev(`(function(){const e=document.querySelector('.ah-selfthread .ah-att-err'); return e?e.textContent.slice(0,60):'(none)'})()`));
await ev(`(function(){const s=document.getElementById('ahSelfSearch'); if(s){s.value='example'; s.dispatchEvent(new Event('input',{bubbles:true}))}})()`);
await sleep(1000);
console.log('search example ->', await ev(`document.querySelectorAll('.ah-note').length`));
await ev(`(function(){const s=document.getElementById('ahSelfSearch'); if(s){s.value='zzzz'; s.dispatchEvent(new Event('input',{bubbles:true}))}})()`);
await sleep(1000);
console.log('search zzzz ->', await ev(`document.querySelectorAll('.ah-note').length`), '|', await ev(`(function(){const p=document.querySelector('.ah-selfthread .ah-msgs .pn'); return p?p.textContent.slice(0,50):'(none)'})()`));
chrome.kill('SIGKILL'); process.exit(0);
