#!/usr/bin/env node
/* The boot-guard gate: prove that a page whose app script throws while loading still shows a person
   something they can act on. It takes the BUILT page, copies it aside, injects a throw at the top of
   the app's own script (after the guard, before everything the app defines - exactly the shape of
   11 Dec 2026), loads the copy, and asserts the guard put a notice on screen.
   It fails if the guard is missing from the page, or if the page is blank with a throw on it.
   Usage: node gate/bootguard.mjs --file /tmp/dist/index.html
   Exit 0 = the guard caught the throw and the page is usable. Exit 1 = it did not, with the reason. */
import {spawn} from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const FILE = arg('--file', '');
if (!FILE) { console.log('BOOTGUARD FAIL: no --file given, so nothing was loaded'); process.exit(1); }
const SRC = path.resolve(FILE);
if (!fs.existsSync(SRC)) { console.log('BOOTGUARD FAIL: ' + SRC + ' does not exist, so nothing was loaded'); process.exit(1); }
const dir = path.dirname(SRC);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bootguard-'));
fs.cpSync(dir, tmp, {recursive: true});

let html = fs.readFileSync(SRC, 'utf8');
const rows = [];
const done = (code, extra) => {
  for (const l of rows.concat(extra || [])) console.log(l);
  try { chrome.kill(); } catch (e) {}
  if (server) try { server.close(); } catch (e) {}
  process.exit(code);
};
if (!/\/\*boot-guard:end\*\//.test(html)) {
  console.log('BOOTGUARD FAIL: the built page carries no boot guard, so a throw at load leaves it blank');
  process.exit(1);
}
/* inject after the app script's opening tag: the throw lands before every definition the app makes */
const g = html.indexOf('/*boot-guard:end*/');
const open = html.indexOf('<script', g);
if (open < 0) { console.log('BOOTGUARD FAIL: the app script could not be located after the guard'); process.exit(1); }
const after = html.indexOf('>', open) + 1;
const injected = html.slice(0, after) + '\nthrow new Error("BOOTGUARD-SELFTEST: thrown on purpose at the top of the app script");\n' + html.slice(after);
fs.writeFileSync(path.join(tmp, 'index.html'), injected);

const PORT = 9800 + Math.floor(Math.random() * 400);
let server = null;
async function serve(d) {
  const http = await import('http');
  const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon'};
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/' || !path.extname(p)) p = '/index.html';
    try {
      const b = fs.readFileSync(path.join(d, p));
      res.writeHead(200, {'content-type': types[path.extname(p)] || 'application/octet-stream'});
      res.end(b);
    } catch (e) { res.writeHead(404); res.end('nf'); }
  });
  await new Promise(r => server.listen(PORT, r));
  return `http://127.0.0.1:${PORT}/`;
}

const chrome = spawn(process.env.CHROME || 'google-chrome',
  ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
   '--remote-debugging-port=' + (PORT + 1), '--user-data-dir=/tmp/bg-' + Date.now(), 'about:blank'],
  {stdio: 'ignore'});

(async () => {
  const target = await serve(tmp);
  let list = null;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT + 1}/json`); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  if (!list || !list.length) done(1, ['BOOTGUARD FAIL: the browser never started, so nothing was measured']);
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  let id = 0; const pend = {}; const errors = [];
  const send = (m, p) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method: m, params: p})); });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push(String((d.exception && (d.exception.description || d.exception.value)) || d.text).split('\n')[0]);
    }
    if (m.id && pend[m.id]) pend[m.id](m.result);
  };
  await new Promise(r => ws.onopen = r);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
  await send('Page.navigate', {url: target});
  await new Promise(r => setTimeout(r, 7000));
  const q = async expr => {
    const r = await send('Runtime.evaluate', {returnByValue: true, expression: expr, timeout: 20000});
    if (r.exceptionDetails) return null;
    return r.result && r.result.value;
  };
  const st = await q(`(function(){var m=document.getElementById('m'),n=document.getElementById('bootfail');
    var vis=function(el){if(!el)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0};
    var btn=n?n.querySelector('button'):null;
    return {notice:!!n, visible:vis(n), btn:!!btn&&vis(btn), btnText:btn?String(btn.textContent||'').trim():'',
      splash:!!document.getElementById('spl'), mainLen:m?m.innerHTML.length:0,
      text:n?String(n.innerText||'').replace(/\\s+/g,' ').trim().slice(0,300):'',
      body:String(document.body.innerText||'').replace(/\\s+/g,' ').trim().slice(0,200)}})()`);
  if (!st) done(1, ['BOOTGUARD FAIL: the page could not be inspected after load']);
  const ok = (name, cond, got) => rows.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (cond ? '' : ' — got ' + JSON.stringify(got)));
  ok('the injected throw fired while the page loaded', errors.some(e => /BOOTGUARD-SELFTEST/.test(e)), errors.slice(0, 3));
  ok('the guard put a notice on screen', st.notice === true && st.visible === true, {notice: st.notice, visible: st.visible});
  ok('the notice offers a button to press', st.btn === true && st.btnText.length > 0, {btn: st.btn, text: st.btnText});
  ok('the notice names the failure, so it can be reported', /BOOTGUARD-SELFTEST/.test(st.text), st.text.slice(0, 120));
  ok('the opening mark is gone, so the notice is not covered', st.splash === false, st.splash);
  ok('the screen is not empty', st.mainLen > 100, st.mainLen);
  const red = rows.filter(r => r.startsWith('FAIL'));
  if (red.length) done(1, red);
  console.log('--- what a person sees:\n' + st.text);
  done(0, ['BOOTGUARD OK: a throw at the top of the app script leaves a usable page']);
})().catch(e => done(1, ['BOOTGUARD FAIL: ' + String(e && e.stack || e).slice(0, 400)]));
