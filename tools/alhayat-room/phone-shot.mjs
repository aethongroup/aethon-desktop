#!/usr/bin/env node
/* A FRAME IS ONLY WORTH SHOOTING IF THE PHONE RULES ARE THE ONES RUNNING.
 *
 * Measured 2026-12-25: a renderer set to 720x1280 produced a picture that showed the desk's two columns, a card ending
 * half way down the screen and a "sheet" that was really the files column - and it was read as the app, twice, before
 * anyone noticed the phone rules had never engaged. An instrument that answers a question it was not asked is the defect
 * class, not the frame.
 *
 * So this refuses to write a frame unless the phone layout is provably the one on the glass:
 *   - the files column computes display:none (the phone hides the desk's column)
 *   - the code card is drawn at phone width, not wider than the viewport
 *   - the bottom bar is present
 * Exit: 0 wrote the frame | 2 refused, with the reason.
 *
 * usage: node tools/alhayat-room/phone-shot.mjs --url <page> --out <png> [--width 720] [--height 1280]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const url = flag('--url');
const out = flag('--out');
const W = Number(flag('--width', '720'));
const H = Number(flag('--height', '1280'));
if (!url || !out) { console.error('usage: phone-shot.mjs --url <page> --out <png>'); process.exit(3); }

const PORT = 9400 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=/tmp/phone-shot-${process.pid}`, '--no-sandbox', '--disable-gpu', `--window-size=${W},${H}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore'] });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); const j = await r.json(); if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error('no chrome');
}

try {
  const ws = new WebSocket(await wsUrl());
  let n = 0; const waiting = new Map();
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++n; waiting.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  const ev = async (e) => { const r = await S('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result && r.result.value; };
  await S('Page.enable'); await S('Runtime.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
  await S('Page.navigate', { url });
  await sleep(5000);
  const check = await ev(`(() => {
    const vw = window.innerWidth;
    const tree = document.querySelector('.ws .ws-tree');
    const card = document.querySelector('.ws');
    return JSON.stringify({
      vw,
      innerWidthIsPhone: vw <= 900,
      filesColumnDisplay: tree ? getComputedStyle(tree).display : 'absent',
      cardWidth: card ? Math.round(card.getBoundingClientRect().width) : 0,
      bottomBar: !!document.querySelector('.bottom-bar, nav.bottom, .bar-bottom, nav')
    });
  })()`);
  const d = JSON.parse(check);
  const reasons = [];
  if (!d.innerWidthIsPhone) reasons.push(`the layout width is ${d.vw}, which is not a phone: the desk rules are running`);
  if (d.filesColumnDisplay !== 'none' && d.filesColumnDisplay !== 'absent') reasons.push('the files column is drawn, so the phone layout did not engage');
  if (d.cardWidth > W) reasons.push(`the card is ${d.cardWidth}px wide inside a ${W}px canvas`);
  if (!d.bottomBar) reasons.push('no bottom bar on the glass');
  if (reasons.length) {
    console.error('REFUSED: no frame written. ' + reasons.join('; '));
    chrome.kill();
    process.exit(2);
  }
  const shot = await S('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`frame written: ${out} (layout ${d.vw}px, files column ${d.filesColumnDisplay})`);
  chrome.kill();
  process.exit(0);
} catch (e) {
  console.error('COULD-NOT-RUN: ' + e.message);
  chrome.kill();
  process.exit(3);
}
