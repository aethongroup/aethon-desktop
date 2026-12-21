/* Which words the page's own OCR produced for the ledger sheet, before any of the reader's geometry runs.
   The question: the reader returns four items for a sheet with five, and the missing one is a short word
   (جبس). A cell that never arrived and a cell that arrived and was dropped are different bugs with
   different fixes, and this tells them apart.
   The page keeps its raw OCR text in RAWLOG only when DIAG is on, and DIAG is a const in the shipped page.
   So this probe serves a COPY of index.html with that one constant flipped, in memory, and never writes it
   to the tree. Only the logging differs: the reading path is the shipped one. */
import http from 'http';
import fs from 'fs';
import path from 'path';
import {spawn} from 'child_process';

const ROOT = '/tmp/mahdy', PORT = 8817, DPORT = 9937;
const MIME = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json',
  '.png':'image/png','.css':'text/css','.woff2':'font/woff2','.wasm':'application/wasm','.traineddata':'application/octet-stream'};
const srv = http.createServer((req,res)=>{
  const u = new URL(req.url,'http://x'); let p = u.pathname;
  if (p.startsWith('/api/')) { res.writeHead(401,{'content-type':'application/json'}); res.end('{"error":"auth"}'); return; }
  try {
    let b = fs.readFileSync(path.join(ROOT, p === '/' ? '/index.html' : p));
    if (p === '/' || p === '/index.html') {
      const s = b.toString('utf8');
      const t = process.env.NOPATCH ? s : s.replace('const DIAG=false;','const DIAG=true;');
      console.log('DIAG FLIPPED', t !== s);
      b = Buffer.from(t,'utf8');
    }
    res.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream','cache-control':'no-store'});
    res.end(b);
  } catch(e){ res.writeHead(404); res.end('nf'); }
}).listen(PORT);

const chrome = spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
  '--remote-debugging-port='+DPORT,'--user-data-dir=/tmp/ud_p10'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{ try{chrome.kill()}catch(e){}; process.exit(0); }, 170000);
let list=null;
for(let i=0;i<40;i++){ try{ const r=await fetch('http://localhost:'+DPORT+'/json'); if(r.ok){ list=await r.json(); if(list.length)break } }catch(e){} await new Promise(r=>setTimeout(r,500)); }
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0; const pend={};
const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pend[m.id])pend[m.id](m.result)};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
const q=async(e,aw)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:!!aw,timeout:200000,expression:e});return r.result&&r.result.value};
await send('Page.navigate',{url:'http://localhost:'+PORT+'/?demo=1'});
await new Promise(r=>setTimeout(r,8000));
const dbg = await send('Runtime.evaluate',{returnByValue:true,expression:'(function(){return {rs:document.readyState,diag:(typeof DIAG),sp:(typeof sendPaper),sr:(typeof SR),body:(document.body?document.body.innerHTML.length:0),title:document.title}})()'});
console.log('DBG', JSON.stringify(dbg.result&&dbg.result.value), JSON.stringify(dbg.exceptionDetails&&dbg.exceptionDetails.text));
console.log('HTML HEAD', JSON.stringify((await q('(function(){return document.documentElement.outerHTML.slice(0,300)})()'))));
await q("(function(){S.me.su=1;S.me.photo=1;S.me.perm={sell:1,cust:1,tot:1,work:1,daily:1,stock:1};"
  +"S.custs=[{id:'c1',n:'حسن عبدالله'},{id:'c2',n:'أحمد صالح'},{id:'c3',n:'محمد سوية'},{id:'c4',n:'شريف عطوة'}];"
  +"S.workers=[{id:'w1',n:'عامل 1',r:'عزّائة'},{id:'w2',n:'عامل 2',r:'تريسكل'}];render();return 1})()");
const b = fs.readFileSync('/downloads/cr/ledger-sheet.png').toString('base64');
const r = await q(`(async()=>{try{const bin=atob(${JSON.stringify(b)});const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const fl=new File([u],'sheet.png',{type:'image/png'});await sendPaper({files:[fl]});return 'ok'}catch(e){return 'ERR '+e}})()`, true);
console.log('READ', r);
await new Promise(x=>setTimeout(x,3000));
const rl = await q('(function(){try{return (window.RAWLOG||[]).map(function(x){return {src:x.src,conf:x.conf,txt:x.txt}}) }catch(e){return "ERR "+e}})()');
for (const e of (rl||[])) {
  const txt = String(e.txt||'');
  console.log('--- OCR TEXT ('+e.src+' conf='+e.conf+', '+txt.length+' chars) ---');
  console.log(txt);
  console.log('CONTAINS جبس:', txt.indexOf('جبس')>=0, '| CONTAINS نقل:', txt.indexOf('نقل')>=0, '| CONTAINS طوب:', txt.indexOf('طوب')>=0);
}
console.log('ROWS', JSON.stringify(await q('(function(){try{return SR.map(function(x){return {nm:x.nm,item:x.item,q:x.q,note:x.note}}) }catch(e){return "ERR "+e}})()')));
try{chrome.kill()}catch(e){}
process.exit(0);
