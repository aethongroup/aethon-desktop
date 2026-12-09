#!/usr/bin/env node
/* Photograph the update card in a language, from the shipped page.
 *
 * The card only appears when an update is waiting, which a fresh browser never has, so this asks the
 * page's own hook (window.__lucidOta.show) to draw it and then reads what it drew. The words come from
 * the packs, which is the whole point: after the translator fix the Arabic card has to come from
 * lucid-web/i18n/ar-EG.js and not from an Arabic literal in the page.
 *
 *   node tools/release/ota-card-shot.mjs <baseUrl> <lang> <out.png>
 */
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const [, , BASE = 'http://127.0.0.1:8791', LANG = 'ar-EG', OUT = '/tmp/ota-card.png'] = process.argv;
const PORT = 9334 + Math.floor(Math.random() * 200);
const CHROME = process.env.CHROME || 'google-chrome';

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=412,900', '--remote-debugging-port=' + PORT,
  '--user-data-dir=/tmp/ota-shot-' + PORT, 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(u);
      return await r.json();
    } catch (e) { await sleep(250); }
  }
  throw new Error('the browser never answered on ' + u);
};

let failures = 0;
try {
  const list = await get('http://127.0.0.1:' + PORT + '/json');
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : undefined;
  };

  await send('Page.enable');
  await send('Page.navigate', { url: BASE + '/?lang=' + encodeURIComponent(LANG) });
  await sleep(3500);

  const doc = await ev('document.documentElement.lang + "|" + document.documentElement.dir');
  console.log('document: ' + doc);

  const shown = await ev('(function(){var a=window.__lucidOta||window.__aethonOta;if(!a)return "no hook";a.show("v99");return "shown"})()');
  console.log('card: ' + shown);
  await sleep(600);

  const card = await ev('(function(){var n=document.getElementById("otacard");if(!n)return null;var g=n.querySelector(".ota-go"),x=n.querySelector(".ota-x");return JSON.stringify({text:n.querySelector(".ota-txt").textContent,go:g?g.textContent:"",xLabel:x?x.getAttribute("aria-label"):"",visible:getComputedStyle(n).display!=="none"&&n.className.indexOf("up")>=0})})()');
  console.log('card text: ' + card);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('wrote ' + OUT + ' (' + fs.statSync(OUT).size + ' bytes)');

  /* The verdict: an Arabic card whose words are Latin script means the pack was bypassed. */
  let c = null;
  try { c = JSON.parse(card); } catch (e) { }
  const arabic = /[\u0600-\u06FF]/;
  if (!c || !c.visible) { console.log('FAIL: the card was not on screen'); failures++; }
  else if (LANG.startsWith('ar') && !arabic.test(c.go + c.xLabel)) { console.log('FAIL: the card is not in Arabic: go="' + c.go + '" close="' + c.xLabel + '"'); failures++; }
  else if (LANG === 'en' && (c.go !== 'Refresh' || c.xLabel !== 'Close')) { console.log('FAIL: the English card says go="' + c.go + '" close="' + c.xLabel + '"'); failures++; }
  else console.log('ok: the card is on screen and speaking ' + LANG);
  ws.close();
} catch (e) {
  console.log('FAIL: ' + e.message);
  failures++;
} finally {
  chrome.kill('SIGKILL');
}
console.log(failures === 0 ? 'PASS' : 'FAIL');
process.exit(failures === 0 ? 0 : 1);
