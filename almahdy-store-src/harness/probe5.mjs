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
const out = await q(`(function(){
 try{
  S.custs=[{id:'c1',n:'حسن عبدالله'},{id:'c2',n:'أحمد صالح'},{id:'c3',n:'محمد سوية'},{id:'c4',n:'شريف عطوة'}];
  const names=['حسين عبد الله','ِ حمد صالح','محمد صالح','محمد سوية','شريف عطوة'];
  return names.map(function(n){
   const L=nameCands(n,'c');const pk=pickName(L);
   return {read:n,cands:L.map(function(x){return x.n+':'+x.s.toFixed(2)}),pick:pk.id,fix:nameFixG(n)};
  });
 }catch(e){return 'ERR '+(e&&e.stack||e)}
})()`);
console.log(JSON.stringify(out, null, 1));
try { chrome.kill(); } catch (e) {}
process.exit(0);
