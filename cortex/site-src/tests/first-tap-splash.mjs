// The shared aethon-splash.js must never eat the first click either. Same rule, different file.
// A page with a real control under the splash is loaded, the splash starts on its own, and the test
// taps the control while the splash is still up: the control must receive it.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/fts-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.setCacheEnabled(false);
const t0 = Date.now();
await p.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="margin:0;background:#04100b">
<button id="probe-btn" style="position:fixed;left:40px;top:400px;width:300px;height:120px;font-size:20px">App control</button>
<script>window.__tapped=0;document.getElementById('probe-btn').addEventListener('click',function(){window.__tapped++;});</script>
<script src="${BASE}/aethon-splash.js"></script>
</body>`, { waitUntil: 'domcontentloaded' });
let overlay = null;
for (let i = 0; i < 40 && !overlay; i++) {
  overlay = await p.evaluate(() => { const o = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).zIndex === '2147483000'); return o ? true : null; });
  if (!overlay) await wait(25);
}
while (Date.now() - t0 < 300) await wait(10);
const state = await p.evaluate(() => {
  const o = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).zIndex === '2147483000');
  const cs = o ? getComputedStyle(o) : null;
  const pt = { x: 190, y: 460 };
  const hit = document.elementFromPoint(pt.x, pt.y);
  return {
    overlay: !o ? 'absent' : (cs.visibility === 'hidden' || +cs.opacity === 0 ? 'transparent' : 'visible'),
    pe: cs ? cs.pointerEvents : 'n/a',
    hitIsOverlay: !!(o && hit && (hit === o || o.contains(hit))),
    hitId: hit ? (hit.id || hit.tagName.toLowerCase()) : 'none',
  };
});
await p.touchscreen.tap(190, 460);
await wait(400);
const tapped = await p.evaluate(() => window.__tapped);
await b.close();
if (server) server.kill();
console.log(`splash up: ${state.overlay}, pointer-events ${state.pe}, element under finger ${state.hitId}, overlay in hit path: ${state.hitIsOverlay}, control received tap: ${tapped > 0}`);
const fails = [];
if (state.overlay !== 'visible') fails.push('the splash was not up, so this trial did not test the rule');
if (state.pe !== 'none') fails.push(`the splash has pointer-events ${state.pe}, so it can eat the tap`);
if (state.hitIsOverlay) fails.push('the element under the finger is the splash, not the app');
if (!(tapped > 0)) fails.push('the tap never reached the control underneath');
if (fails.length) { console.error('splash first-tap gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('splash first-tap gate: passed');
