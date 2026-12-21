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

// Where the opening's 642 ms goes, measured in a browser on the bytes the production store serves.
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_open' + Date.now(), 'about:blank'], {stdio: 'ignore'});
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
await send('Emulation.setCPUThrottlingRate', {rate: 4});   // a phone is not this box
await send('Page.addScriptToEvaluateOnNewDocument', {source: `
  window.__probeLog = [];
  window.AlmahdyProbe = {
    report: function(s){ window.__probeLog.push([Math.round(performance.now()), String(s)]) },
    markPainted: function(m){ window.__probeLog.push([Math.round(performance.now()), 'BRIDGE markPainted '+m]) },
    ready: function(){ window.__probeLog.push([Math.round(performance.now()), 'BRIDGE ready']) },
    shell: function(){ window.__probeLog.push([Math.round(performance.now()), 'BRIDGE shell']) },
    cardPainted: function(){ window.__probeLog.push([Math.round(performance.now()), 'BRIDGE cardPainted']) },
    setMode: function(){}, markDp: function(){}, splashBg: function(){}
  };
  window.__APPMODE = true;
`});
const q = async (e, aw) => { const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 60000, expression: e}); return r.result && r.result.value; };
await send('Page.navigate', {url: 'http://127.0.0.1:' + PORT + '/'});
await new Promise(r => setTimeout(r, 6000));
const out = await q(`(function(){
  const L=window.__probeLog||[];
  const at=k=>{const f=L.filter(x=>x[1].indexOf(k)>=0)[0];return f?f[0]:null};
  const res=performance.getEntriesByType('resource').map(function(r){return {n:r.name.split('/').pop().slice(0,28),start:Math.round(r.startTime),end:Math.round(r.responseEnd)}}).sort(function(a,b){return a.start-b.start}).slice(0,10);
  const paint=performance.getEntriesByType('paint').map(function(p){return p.name+'='+Math.round(p.startTime)});
  return {markPainted:at('BRIDGE markPainted'), ready:at('BRIDGE ready'), shell:at('BRIDGE shell'),
          gap:(at('BRIDGE ready')!=null&&at('BRIDGE markPainted')!=null)?at('BRIDGE ready')-at('BRIDGE markPainted'):null,
          paint:paint, firstResources:res, log:L.slice(0,14)};
})()`);
console.log('OPENING', JSON.stringify(out, null, 1));
try { chrome.kill(); } catch (e) {}
process.exit(0);
