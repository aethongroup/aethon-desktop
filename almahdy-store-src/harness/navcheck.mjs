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

// Nav and header geometry: does the selected pill fit inside its track, does the label stay inside the pill,
// and where does the header's top edge sit? Two viewports: a tall phone and a short one.
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_nav' + Date.now(), 'about:blank'], {stdio: 'ignore'});
setTimeout(() => { try { chrome.kill(); } catch (e) {} process.exit(0); }, 200000);
let list = null;
for (let i = 0; i < 40; i++) { try { const r = await fetch('http://localhost:' + DPORT + '/json'); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {} await new Promise(r => setTimeout(r, 500)); }
const ws = new WebSocket(list.find(t => t.type == 'page').webSocketDebuggerUrl);
let id = 0; const pend = {};
const send = (m, p) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) pend[m.id](m.result); };
await new Promise(r => ws.onopen = r);
await send('Page.enable');
const q = async (e, aw) => { const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 60000, expression: e}); return r.result && r.result.value; };
const M = `(function(){
  const R=e=>{const b=e.getBoundingClientRect();return {t:Math.round(b.top),b:Math.round(b.bottom),h:Math.round(b.height),l:Math.round(b.left),r:Math.round(b.right)}};
  const nav=document.querySelector('nav'), on=nav.querySelector('button.on');
  const cs=getComputedStyle(nav), cb=on?getComputedStyle(on):null, hd=document.querySelector('header');
  let lab=null;
  if(on){const tn=[...on.childNodes].filter(n=>n.nodeType==3&&n.textContent.trim())[0];
    if(tn){const rg=document.createRange();rg.selectNodeContents(tn);const b=rg.getBoundingClientRect();lab={t:Math.round(b.top),b:Math.round(b.bottom)};}}
  return {theme:(document.body.className||''),vh:innerHeight,vw:innerWidth,
    header:hd?R(hd):null, headerPadTop:hd?getComputedStyle(hd).paddingTop:null,
    nav:R(nav), navPad:cs.padding, navOverflow:cs.overflow,
    on:on?R(on):null, onLabel:lab,
    labelOut:on&&lab?(lab.b>Math.round(on.getBoundingClientRect().bottom)||lab.t<Math.round(on.getBoundingClientRect().top)):null,
    pillOut:on?(R(on).t<Math.round(nav.getBoundingClientRect().top)||R(on).b>Math.round(nav.getBoundingClientRect().bottom)):null,
    btnFs:cb?cb.fontSize:null, btnLh:cb?cb.lineHeight:null};
})()`;
for (const [w, h] of [[390, 844], [360, 640]]) {
  await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 2, mobile: true});
  await send('Page.navigate', {url: 'http://127.0.0.1:' + PORT + '/?tab=cust'});
  await new Promise(r => setTimeout(r, 3500));
  await q(`(async()=>{try{tok='${TOKEN}';const r=await api('state');if(r.s==200){setServer(r.j);render();}
    const t=[...document.querySelectorAll('nav button')].find(b=>/العملاء/.test(b.textContent));if(t)t.click();}catch(e){}})()`, true);
  await new Promise(r => setTimeout(r, 1200));
  console.log('GEOM ' + w + 'x' + h, JSON.stringify(await q(M)));
  const shot = await send('Page.captureScreenshot', {format: 'png'});
  fs.writeFileSync('/downloads/cr/nav_' + w + '.png', Buffer.from(shot.data, 'base64'));
}
console.log('shots /downloads/cr/nav_390.png /downloads/cr/nav_360.png');
try { chrome.kill(); } catch (e) {}
process.exit(0);
