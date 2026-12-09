// The device condition a local browser never reproduces: no animation frames at all.
// On Android the WebView can stop producing frames while the activity hands over, so requestAnimationFrame
// never calls back while setTimeout and setInterval keep running. A hide path that waits for frames then
// stalls until the 8 s backstop and still passes every ordinary test.
// This test kills rAF outright, plays the app's "up" report in from a timer at 1500 ms, and requires the
// mark to leave on the timer path, with the diagnostic line showing frames=0.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const REPORT_AT = 1500, BACKSTOP = 8000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/noraf-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  // no frame will ever be delivered
  window.requestAnimationFrame = function () { return 0; };
  window.cancelAnimationFrame = function () {};
  window.__gone = null;
  const t0 = Date.now();
  const tick = setInterval(() => {
    const o = document.getElementById('cortexopen');
    if (o) { const cs = getComputedStyle(o); if (cs.visibility === 'hidden' || +cs.opacity === 0) { if (window.__gone == null) window.__gone = Math.round(performance.now()); clearInterval(tick); } }
  }, 20);
  // the app's own report, played in on a timer: the app's chrome appears, sized and visible
  setTimeout(() => {
    let r = document.getElementById('root');
    if (!r) { r = document.createElement('div'); r.id = 'root'; document.body.appendChild(r); }
    r.hidden = false;
    let sc = document.getElementById('screen');
    if (!sc) { sc = document.createElement('div'); sc.id = 'screen'; r.appendChild(sc); }
    const tile = document.createElement('div');
    tile.style.cssText = 'width:80px;height:80px;background:#0b2a1e';
    sc.appendChild(tile);
  }, REPORT_AT);
});
const msgs = [];
p.on('console', (m) => msgs.push(m.text()));
await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
await wait(BACKSTOP + 1200);
const gone = await p.evaluate(() => window.__gone);
await b.close();
if (server) server.kill();
const up = (msgs.map((t) => t.match(/\[cortex\] open up now=(\d+) chrome=(\d) frames=(\d+)/)).find(Boolean)) || [];
const backstop = (msgs.map((t) => t.match(/\[cortex\] open backstop fired now=(\d+)/)).find(Boolean) || [])[1];
console.log(`no-raf: app reported at ${up[1] || 'never'} ms with frames=${up[3] ?? '?'}, mark gone ${gone ?? 'never'} ms, backstop ${backstop ?? 'not fired'}`);
const fails = [];
if (!up.length) fails.push('the app never reported itself up on the timer path');
if (up.length && up[3] !== '0') fails.push(`frames=${up[3]} — rAF was not actually starved, so this did not test the device condition`);
if (gone == null) fails.push('the mark never left');
else if (gone > REPORT_AT + 3000) fails.push(`the mark left at ${gone} ms — the hide waited for frames (backstop ${backstop ?? 'not logged'})`);
if (backstop != null) fails.push(`the backstop fired at ${backstop} ms (opening rule violated)`);
if (fails.length) { console.error('no-raf gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('no-raf gate: passed (hid on the timer path with no frames delivered)');
