/* Where the printed ledger sheet is lost: run the shipped reader's own stages on the fixture and print
   what each one returns - raw OCR text, ocrGeo, ocrParseG. Nothing here changes the app. */
import http from 'http'; import fs from 'fs'; import path from 'path'; import {spawn} from 'child_process';
const ROOT = '/tmp/mahdy', PORT = 8814, DPORT = 9934;
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.traineddata': 'application/octet-stream', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'};
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let p = u.pathname;
  if (p.startsWith('/api/')) { res.writeHead(401, {'content-type': 'application/json'}); res.end('{"error":"auth"}'); return; }
  if (p === '/') p = '/index.html';
  try { const b = fs.readFileSync(path.join(ROOT, p)); res.writeHead(200, {'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store'}); res.end(b); }
  catch (e) { res.writeHead(404); res.end('nf'); }
}).listen(PORT);
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_pl' + Date.now(), 'about:blank'], {stdio: 'ignore'});
setTimeout(() => { try { chrome.kill(); } catch (e) {} process.exit(0); }, 240000);
let list = null;
for (let i = 0; i < 40; i++) { try { const r = await fetch('http://localhost:' + DPORT + '/json'); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const ws = new WebSocket(list.find(t => t.type == 'page').webSocketDebuggerUrl);
let id = 0; const pend = {};
const send = (m, p) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) pend[m.id](m.result); };
await new Promise(r => ws.onopen = r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
const q = async (e, aw) => { const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 220000, expression: e}); return r.result && r.result.value; };
await send('Page.navigate', {url: 'http://localhost:' + PORT + '/?demo=1'});
await new Promise(r => setTimeout(r, 5000));
const file = process.argv[2] || '/downloads/cr/ledger-sheet.png';
const b64 = fs.readFileSync(file).toString('base64');
const out = await q(`(async()=>{
 try{
  const bin=atob(${JSON.stringify(b64)});const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const fl=new File([u],'sheet.png',{type:'image/png'});
  const im0=await createImageBitmap(fl);const k=Math.min(1,2400/Math.max(im0.width,im0.height));
  const c=document.createElement('canvas');c.width=Math.round(im0.width*k);c.height=Math.round(im0.height*k);
  const cx=c.getContext('2d');cx.filter='grayscale(1) contrast(1.25)';cx.drawImage(im0,0,0,c.width,c.height);
  const du=c.toDataURL('image/png');
  const w=await tessLoad();
  const r=await w.recognize(du,{},{tsv:true,text:true,blocks:true});
  const d=r.data||{};
  const IM=await imgOf(du);
  const pg=await ocrParseG(d.tsv||'',IM,'paper',d.blocks);
  const ink=window.INKDBG||{};
  const cols=(ink.cols||[]).map(function(c){return {k:c.k,l:c.l,r:c.r,cx:c.cx,bandL:c.bandL,bandR:c.bandR}});
  const rows=(ink.rows||[]);
  const qcol=cols.filter(function(c){return c.k=='qty'})[0];
  const out={img:[IM.naturalWidth||IM.width,IM.naturalHeight||IM.height],cols:cols.map(function(c){return c.k+'@'+c.cx+'['+c.l+'..'+c.r+']'}),rowBands:rows.length,cells:[]};
  if(qcol){
    for(let i=0;i<Math.min(rows.length,7);i++){
      const y0=rows[i][0],y1=rows[i][1];
      let tv=null,cn=null;
      try{tv=await tmCell(IM,{x0:qcol.l,x1:qcol.r,y0:y0,y1:y1})}catch(e){tv={err:String(e)}}
      try{cn=await cellNum(IM,qcol.bandL!=null?qcol.bandL:qcol.l,qcol.bandR!=null?qcol.bandR:qcol.r,y0,y1)}catch(e){cn={err:String(e)}}
      out.cells.push({band:[Math.round(y0),Math.round(y1)],print:tv?{raw:tv.raw,v:tv.v}:null,cellNum:cn?{v:cn.v,conf:cn.conf,raw:cn.raw}:null});
    }
  }
  out.pg=String(pg||'').slice(0,700);
  return out;
 }catch(e){return 'ERR '+(e&&e.stack||e)}
})()`, true);
console.log(JSON.stringify(out, null, 1));
try { chrome.kill(); } catch (e) {}
process.exit(0);
