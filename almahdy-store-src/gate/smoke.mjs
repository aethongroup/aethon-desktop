#!/usr/bin/env node
/* The smoke gate: load the BUILT page and assert what a person sees on the login.
   It exists because a build went to production on 11 Dec 2026 whose login rendered a header and
   nothing else: one stray identifier at the top of the script threw while the page was loading,
   every definition after it never ran, and nothing between the build and the yard could see it.
   A green build is not a page. This gate is what refuses the deploy.
   Usage: node gate/smoke.mjs --url https://... | --file /path/index.html [--expect-card]
   Exit 0 = the page a person gets has the login on it. Exit 1 = it does not, with the reason. */
import {spawn} from 'child_process';
import fs from 'fs';
import path from 'path';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const URL_ARG = arg('--url', '');
const FILE_ARG = arg('--file', '');
const PORT = 9400 + Math.floor(Math.random() * 400);
const WIDTH = +(arg('--width', '390'));

let server = null;
async function serve(dir) {
  const http = await import('http');
  const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon'};
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/' || !path.extname(p)) p = '/index.html';
    try {
      const b = fs.readFileSync(path.join(dir, p));
      res.writeHead(200, {'content-type': types[path.extname(p)] || 'application/octet-stream'});
      res.end(b);
    } catch (e) { res.writeHead(404); res.end('nf'); }
  });
  await new Promise(r => server.listen(PORT, r));
  return `http://127.0.0.1:${PORT}/`;
}

const chrome = spawn(process.env.CHROME || 'google-chrome',
  ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
   '--remote-debugging-port=' + (PORT + 1), '--user-data-dir=/tmp/smoke-' + Date.now(), 'about:blank'],
  {stdio: 'ignore'});
let chromeDied = null;
chrome.on('error', (e) => { chromeDied = e; });
const done = (code, lines) => {
  for (const l of lines) console.log(l);
  try { chrome.kill(); } catch (e) {}
  if (server) try { server.close(); } catch (e) {}
  process.exit(code);
};

(async () => {
  const target = FILE_ARG ? await serve(path.dirname(path.resolve(FILE_ARG))) : URL_ARG;
  if (!target) done(1, ['SMOKE FAIL: no --url or --file given, so nothing was loaded']);
  let list = null;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT + 1}/json`); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {}
    await new Promise(r => setTimeout(r, 250));
  }
  if (!list || !list.length) {
    // Not being able to start a browser is not a finding about the page. It used to exit 1 with "SMOKE FAIL",
    // and on 2026-12-14 that redded a good tree on a runner with no browser while claiming the page does not
    // render a login. Exit 3 is the fleet's "could not measure": the caller must say NOT RUN, not FAIL.
    const which = process.env.CHROME || 'google-chrome';
    if (chromeDied) done(3, ['CANNOT MEASURE: the browser ' + which + ' could not be started (' + (chromeDied.code || chromeDied.message) + '), so nothing was measured']);
    done(3, ['CANNOT MEASURE: no browser answered on the debug port within 15s, so nothing was measured']);
  }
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
  await send('Emulation.setDeviceMetricsOverride', {width: WIDTH, height: 844, deviceScaleFactor: 2, mobile: true});
  await send('Page.navigate', {url: target});
  await new Promise(r => setTimeout(r, 6000));
  const q = async expr => {
    const r = await send('Runtime.evaluate', {returnByValue: true, expression: expr, timeout: 20000});
    if (r.exceptionDetails) return null;
    return r.result && r.result.value;
  };
  const state = await q(`(function(){var m=document.getElementById('m');
    var vis=function(el){if(!el)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0};
    var card=document.querySelector('#m .card');
    var inputs=Array.from(document.querySelectorAll('#m input'));
    var btn=Array.from(document.querySelectorAll('#m button'));
    return {main:!!m, mainLen:m?m.innerHTML.length:0, card:vis(card),
      fields:inputs.filter(vis).length, buttons:btn.filter(vis).length,
      bootfail:!!document.getElementById('bootfail'),
      text:String(document.body.innerText||'').replace(/\\s+/g,' ').trim().slice(0,120)}})()`);
  if (!state) done(1, ['SMOKE FAIL: the page could not be inspected after load']);
  const rows = [];
  const ok = (name, cond, got) => rows.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (cond ? '' : ' — got ' + JSON.stringify(got)));
  ok('the page threw nothing while loading', errors.length === 0, errors.slice(0, 3));
  ok('there is more than the header on the page', state.mainLen > 200, state.mainLen);
  ok('the page did not fall back to the boot notice', state.bootfail === false, state.bootfail);
  ok('the login card is on screen', state.card === true, state.card);
  ok('the name and PIN fields are on screen', state.fields >= 2, state.fields);
  ok('the login button is on screen', state.buttons >= 1, state.buttons);
  const red = rows.filter(r => r.startsWith('FAIL'));
  done(red.length ? 1 : 0, red.length ? rows : rows.concat(['SMOKE OK: the login renders on ' + target]));
})().catch(e => done(1, ['SMOKE FAIL: ' + String(e && e.stack || e).slice(0, 400)]));
