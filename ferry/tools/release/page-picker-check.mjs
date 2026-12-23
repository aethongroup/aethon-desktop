#!/usr/bin/env node
/* page-picker-check.mjs - which picker each control asks the app for, without a device.
 *
 * THE RULE, written here because this is where the page is judged:
 *
 *   A control is what it asks the app for. "Choose folder" that asks for the file picker is a
 *   mislabelled control, and a screenshot of it looks exactly like a correct one.
 *
 * On 2026-12-14 the gate pressed the folder control on the emulator and the app logged that the page
 * asked for the FILE picker. Nothing in the repo could say whether the page was wired wrong or the
 * tap landed on the neighbour, because only a device could be asked. This asks the page directly:
 * a stub bridge records which method each control calls, so the wiring is a fact before any device
 * runs, and the device run is then only about the tap.
 *
 * usage: node ferry/tools/release/page-picker-check.mjs [--page ferry/page/index.html]
 */
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const page = resolve(arg('page', 'ferry/page/index.html'));
const PORT = 9334;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox',
  '--disable-gpu', '--user-data-dir=/tmp/cprof-picker-check', 'about:blank'], { stdio: 'ignore' });

let list = null;
for (let i = 0; i < 60; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (list && list.length) break; } catch (e) {}
  await sleep(250);
}
if (!list || !list.length) { console.error('no chrome to ask'); process.exit(2); }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise(r => ws.addEventListener('open', r));
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
await send('Page.enable'); await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
window.__calls = [];
window.FerryNative = new Proxy({}, { get: (t, k) => {
  if (k === 'pickShare') return function () { window.__calls.push('pickShare'); };
  if (k === 'pickFolder') return function () { window.__calls.push('pickFolder'); };
  if (typeof k === 'string' && /^[a-z]/.test(k)) return function (a) { window.__calls.push(k + (a ? ':' + a : '')); };
  return undefined;
}});
` });
await send('Page.navigate', { url: 'file://' + page + '?drag=0' });
await sleep(3500);
const js = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.value;

const rows = await js('Array.from(document.querySelectorAll("[data-row]")).map(function(n){return n.getAttribute("data-row")})');
const cases = [
  { control: 'folder', want: 'pickFolder', why: 'the folder control must ask for the folder picker' },
  { control: 'files', want: 'pickShare', why: 'the files control must ask for the file picker' },
];
let fail = 0;
if (!rows || !rows.length) { console.log('FAIL - the page reported no controls at all'); process.exit(1); }
for (const c of cases) {
  await js(`window.__calls=[]; var n=document.querySelector('[data-row="${c.control}"]'); if(n) n.click(); 1`);
  await sleep(250);
  const calls = (await js('window.__calls.slice()')) || [];
  const picker = calls.find(x => x === 'pickShare' || x === 'pickFolder');
  const noted = calls.find(x => x.indexOf('note:control pressed:') === 0);
  if (picker === c.want) {
    console.log(`ok - ${c.control}: ${c.why} (asked for ${picker}${noted ? ', page said ' + noted.split(':').pop() : ''})`);
  } else {
    console.log(`FAIL - ${c.control}: asked for ${picker || 'no picker at all'}, wanted ${c.want}`);
    fail = 1;
  }
}
console.log(fail ? 'FAILED' : 'every control asks for the picker its label names');
ws.close(); chrome.kill();
process.exit(fail);
