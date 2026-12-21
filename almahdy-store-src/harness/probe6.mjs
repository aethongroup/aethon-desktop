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
  const w=await tessLoad();const r=await w.recognize(du,{},{tsv:true,text:true,blocks:true});const d=r.data||{};
  const IM=await imgOf(du);const W=IM.naturalWidth||IM.width,H=IM.naturalHeight||IM.height;
  // replicate ocrGeo's column discovery to see the bands and roles it chose
  const ALL=tsvWords(d.tsv||'');
  const ws=ALL.filter(function(p){return p.h>0&&(p.w/p.h)<8});
  const hs=ws.map(function(p){return p.h}).sort(function(a,b){return a-b});const medH=hs[Math.floor(hs.length/2)]||20;
  const bands=function(arr,tol){const q=arr.slice().sort(function(a,b){return a.c-b.c});const o=[];
   for(const it of q){if(o.length&&it.c-o[o.length-1][o[o.length-1].length-1].c<tol)o[o.length-1].push(it);else o.push([it])}return o};
  const cb=bands(ws.map(function(p){return {c:p.cx,w:p}}),Math.max(40,0.065*(W||1000)));
  const cols=cb.map(function(b){return {minx:Math.min.apply(null,b.map(function(p){return p.x0})),maxx:Math.max.apply(null,b.map(function(p){return p.x0+p.w}))}});
  const hdr=ws.filter(function(p){return /الاسم|الصنف|السعر|الكمية|ملاحظ|العامل/.test(p.t)}).map(function(p){return p.t+'@'+Math.round(p.cx)});
  return {cols:cols.map(function(c){return '['+c.minx+'..'+c.maxx+']'}),hdr:hdr};
 }catch(e){return 'ERR '+(e&&e.stack||e)}
})()`, true);
console.log(JSON.stringify(out, null, 1));
try { chrome.kill(); } catch (e) {}
process.exit(0);
