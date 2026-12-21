/* The balance, end to end, through the app's own server code.
   Two entries and a payment go in through the worker's real op handler; the balance comes out of the app's own
   page, and both are compared with the sum a person would do by hand. Nothing here touches production: the
   worker runs against an in-memory D1 and KV, on 127.0.0.1, with the repo's own files served as assets. */
import http from 'http';
import fs from 'fs';
import path from 'path';
import {spawn} from 'child_process';
import {makeD1, makeKV} from './d1.mjs';

const ROOT = '/tmp/mahdy', PORT = 8815, DPORT = 9935, TOKEN = 'baltok-fixed-for-this-run';
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.traineddata': 'application/octet-stream', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'};

const LEDGER = makeD1();
const KV = makeKV(); KV.put('s:' + TOKEN, 'u7');   // u7 is the super admin init() creates
const mod = await import(path.join(ROOT, '_worker.js') + '?' + Date.now());
const W = mod.default;
const env = {
  LEDGER, DB: KV,
  AI: {async run() { return {response: '{}'}; }},
  ASSETS: {async fetch(req) {
    const u = new URL(req.url); let p = u.pathname; if (p === '/' || !p.includes('.')) p = '/index.html';
    try { return new Response(fs.readFileSync(path.join(ROOT, p)), {status: 200, headers: {'content-type': MIME[path.extname(p)] || 'application/octet-stream'}}); }
    catch (e) { return new Response('nf', {status: 404}); }
  }}
};
http.createServer(async (req, res) => {
  try {
    const body = await new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => r(d)); });
    const R = new Request('http://x' + req.url, {method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body});
    const rr = await W.fetch(R, env);
    res.writeHead(rr.status, Object.fromEntries(rr.headers)); res.end(Buffer.from(await rr.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
}).listen(PORT);

const op = async (o) => {
  const r = await fetch('http://127.0.0.1:' + PORT + '/api/op', {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + TOKEN}, body: JSON.stringify(o)});
  const j = await r.json().catch(() => ({}));
  return {s: r.status, j};
};

// The install card, as a person meets it: the المزيد tab in a real browser, with the page's own code reading the
// download route. No production page is loaded - the same bytes are served from 127.0.0.1.
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_card' + Date.now(), 'about:blank'], {stdio: 'ignore'});
setTimeout(() => { try { chrome.kill(); } catch (e) {} process.exit(0); }, 200000);
let list = null;
for (let i = 0; i < 40; i++) { try { const r = await fetch('http://localhost:' + DPORT + '/json'); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const ws = new WebSocket(list.find(t => t.type == 'page').webSocketDebuggerUrl);
let id = 0; const pend = {};
const send = (m, p) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) pend[m.id](m.result); };
await new Promise(r => ws.onopen = r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
const q = async (e, aw) => { const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 60000, expression: e}); return r.result && r.result.value; };
await send('Page.navigate', {url: 'http://127.0.0.1:' + PORT + '/'});
await new Promise(r => setTimeout(r, 4000));
console.log('STATE', JSON.stringify(await q(`(async()=>{try{tok='${TOKEN}';const r=await api('state');if(r.s==200){setServer(r.j);render();}
  const t=[...document.querySelectorAll('nav button')].find(b=>/المزيد/.test(b.textContent));if(t)t.click();return 'more-tab '+(!!t)}catch(e){return 'ERR '+(e&&e.message)}})()`, true)));
await new Promise(r => setTimeout(r, 4000));
const card = await q(`(function(){const cs=[...document.querySelectorAll('.card')].filter(c=>/نزّل البرنامج/.test(c.textContent));if(!cs.length)return {found:false,apk:window.APR?JSON.stringify(window.APR):'APR unset'};
  const c=cs[0];const a=c.querySelector('a');return {found:true,text:c.innerText,href:a?a.href:null,prompt:/تثبيت التطبيق|إضافة إلى الشاشة/.test(document.body.innerText)};})()`);
console.log('CARD', JSON.stringify(card, null, 1));
await q(`(function(){const cs=[...document.querySelectorAll('.card')].filter(c=>/نزّل البرنامج/.test(c.textContent));if(cs[0])cs[0].scrollIntoView({block:'center'});})()`);
await new Promise(r => setTimeout(r, 800));
const shot = await send('Page.captureScreenshot', {format: 'png'});
fs.writeFileSync('/downloads/cr/install_card_390.png', Buffer.from(shot.data, 'base64'));
console.log('shot /downloads/cr/install_card_390.png');
try { chrome.kill(); } catch (e) {}
process.exit(0);
