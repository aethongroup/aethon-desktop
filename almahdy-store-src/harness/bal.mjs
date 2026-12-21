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

// The two entries and the payment, exactly as the app would send them.
// The ids the server assigns, not ones guessed here: a customer and two items first, then read them back.
for (const [name, o] of [
  ['addCust', {type: 'addCust', n: 'حسن عبدالله'}],
  ['addItem', {type: 'addItem', n: 'أسمنت أسود (طن)', p: 4200, u: 'طن', stock: 12}],
  ['addItem', {type: 'addItem', n: 'طوب أحمر عادي', p: 2200, u: 'ألف', stock: 15}]
]) {
  const r = await op(o);
  console.log('OP', name, '->', r.s);
}
const mid = await fetch('http://127.0.0.1:' + PORT + '/api/state', {headers: {authorization: 'Bearer ' + TOKEN}}).then(r => r.json());
const CID = mid.custs[0].id;
const I1 = mid.items.find(x => x.n == 'أسمنت أسود (طن)').id;
const I2 = mid.items.find(x => x.n == 'طوب أحمر عادي').id;
console.log('IDS', JSON.stringify({CID, I1, I2}));
for (const [name, o] of [
  ['sale 1', {type: 'sale', c: CID, lines: [{item: I1, q: 2, p: 4200}], paid: 5000}],
  ['sale 2', {type: 'sale', c: CID, lines: [{item: I2, q: 1, p: 2200}], paid: 0}],
  ['payment', {type: 'custPay', c: CID, a: 2000, id: 'p1'}],
  // The same payment sent again, byte for byte, as a double tap on a slow line does. If the server counted it
  // once the balance would be 3,600; if it counts it twice the balance must be 1,600 and the page must show 1,600.
  ['payment again (same id)', {type: 'custPay', c: CID, a: 2000, id: 'p1'}]
]) {
  const r = await op(o);
  console.log('OP', name, '->', r.s, r.s == 200 ? '' : JSON.stringify(r.j).slice(0, 120));
  if (name == 'payment again (same id)') console.log('DUP REFUSED', r.s != 200 && r.j && r.j.error == 'dup' ? 'yes' : 'NO');
}
const st = await fetch('http://127.0.0.1:' + PORT + '/api/state', {headers: {authorization: 'Bearer ' + TOKEN}}).then(r => r.json());
const salesTotal = (st.sales || []).reduce((a, s) => a + s.total, 0);
const paidOnSales = (st.sales || []).reduce((a, s) => a + s.paid, 0);
const paidAsPayments = (st.log || []).filter(l => l.t == 'cpay').reduce((a, l) => a + l.a, 0);
console.log('SERVER STATE', JSON.stringify({sales: (st.sales || []).length, salesTotal, paidOnSales, payments: (st.log || []).filter(l => l.t == 'cpay').length, paidAsPayments}));
console.log('BY HAND', salesTotal, '-', paidOnSales, '-', paidAsPayments, '=', salesTotal - paidOnSales - paidAsPayments);

// The app's own page, reading the same state, computing its own balance.
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_bal' + Date.now(), 'about:blank'], {stdio: 'ignore'});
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
const q = async (e, aw) => { const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 60000, expression: e}); return r.result && r.result.value; };
await send('Page.navigate', {url: 'http://127.0.0.1:' + PORT + '/?tab=cust'});
await new Promise(r => setTimeout(r, 4000));
const page = await q(`(async()=>{try{
  tok='${TOKEN}';
  const r=await api('state'); if(r.s!=200) return 'state '+r.s+' '+JSON.stringify(r.j).slice(0,120);
  setServer(r.j); render();
  const c=(S.custs||[])[0];
  const bal=typeof cBal=='function'?cBal(c):null;
  const screen=(document.body.innerText||'').slice(0,900);
  return {cust:c?c.n:null, balance:bal, screen:screen};
}catch(e){return 'ERR '+(e&&e.stack||e)}})()`, true);
console.log('PAGE', JSON.stringify(page, null, 1));
await q(`(function(){try{if(typeof custOne=='function'&&S.custs[0])custOne(S.custs[0].id)}catch(e){}})()`);
await new Promise(r => setTimeout(r, 1200));
const shot = await send('Page.captureScreenshot', {format: 'png'});
fs.writeFileSync('/downloads/cr/balance_390.png', Buffer.from(shot.data, 'base64'));
console.log('SCREEN', JSON.stringify(await q(`(function(){return (document.body.innerText||'').slice(0,700)})()`)));
console.log('shot /downloads/cr/balance_390.png');
try { chrome.kill(); } catch (e) {}
process.exit(0);
