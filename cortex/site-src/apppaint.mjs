// Where the app's own paint lands, with and without the opening overlay.
// Without the overlay (cortex-open.js blocked) the frames show the app alone, so "first paint" and
// "full chrome" are the app's real numbers. With the overlay, the frames only say when the overlay
// became transparent, which is compared against the app's own report and the mark's departure.
import puppeteer from 'puppeteer-core';
import sharp from '/tmp/cf/node_modules/sharp/lib/index.js';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899', CHROME = '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BG = [4, 16, 11];

async function stats(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, ch = info.channels;
  let top = 0, bot = 0, sr = 0, sg = 0, sb = 0;
  for (let y = 0; y < h; y++) {
    const band = y < h * 0.18 ? 'top' : (y > h * 0.82 ? 'bot' : null);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * ch;
      sr += data[i]; sg += data[i + 1]; sb += data[i + 2];
      if (!band) continue;
      const d = Math.abs(data[i] - BG[0]) + Math.abs(data[i + 1] - BG[1]) + Math.abs(data[i + 2] - BG[2]);
      if (d > 36) { if (band === 'top') top++; else bot++; }
    }
  }
  const n = w * h;
  return { ink: top + bot, white: sr / n > 200 && sg / n > 200 && sb / n > 200 };
}

async function run({ block = false, delay = 0, label = '' }) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/ap-' + label + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
    console.log('[probe] origin ' + performance.timeOrigin);
    const tick = () => {
      const o = document.getElementById('cortexopen');
      if (o) { const cs = getComputedStyle(o); if (!window.__g && (cs.visibility === 'hidden' || +cs.opacity === 0)) { window.__g = 1; console.log('[probe] gone now=' + Math.round(performance.now())); } }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const msgs = [];
  page.on('console', (m) => msgs.push(m.text()));
  await page.setRequestInterception(true);
  page.on('request', async (r) => {
    if (block && r.url().includes('cortex-open.js')) return r.abort().catch(() => {});
    if (delay && r.url().includes('/app.js')) await wait(delay);
    r.continue().catch(() => {});
  });
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push({ ts: f.metadata.timestamp * 1000, data: Buffer.from(f.data, 'base64') });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
  await page.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await wait(delay + 3600);
  try { await cdp.send('Page.stopScreencast'); } catch {}
  await browser.close();

  const num = (re) => { for (const t of msgs) { const m = t.match(re); if (m) return +m[1]; } return null; };
  const origin = num(/^\[probe\] origin ([\d.]+)/);
  const up = num(/\[cortex\] open up now=(\d+)/);
  const backstop = num(/\[cortex\] open backstop fired now=(\d+)/);
  const gone = num(/\[probe\] gone now=(\d+)/);
  const series = [];
  for (const f of frames) {
    const t = Math.round(f.ts - origin);
    if (t < 0) continue;
    const s = await stats(f.data);
    if (s.white) continue;
    series.push({ t, ink: s.ink });
  }
  const plateau = Math.max(0, ...series.filter((s) => s.t > (delay || 0) + 400).map((s) => s.ink));
  const firstPaint = (series.find((s) => s.ink >= 30) || {}).t ?? null;
  const fullChrome = plateau ? (series.find((s) => s.ink >= plateau * 0.9) || {}).t ?? null : null;
  return { up, backstop, gone, firstPaint, fullChrome, plateau, n: series.length };
}

const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);
const offFast = await run({ block: true, label: 'off-fast' });
const offSlow = await run({ block: true, delay: 3500, label: 'off-slow' });
const onFast = await run({ label: 'on-fast' });
const onSlow = await run({ delay: 3500, label: 'on-slow' });
if (server) server.kill();
const row = (n, o) => console.log(n.padEnd(22), 'first paint', String(o.firstPaint).padStart(5), '| full chrome', String(o.fullChrome).padStart(5), '| app report', String(o.up).padStart(5), '| mark gone', String(o.gone).padStart(5), o.backstop ? '| BACKSTOP ' + o.backstop : '');
row('app alone, fast', offFast);
row('app alone, slow', offSlow);
row('overlay, fast', onFast);
row('overlay, slow', onSlow);
console.log('\nmark leaves after the app\'s full chrome by:',
  (onFast.gone != null && offFast.fullChrome != null ? onFast.gone - offFast.fullChrome : 'n/a'), 'ms fast,',
  (onSlow.gone != null && offSlow.fullChrome != null ? onSlow.gone - offSlow.fullChrome : 'n/a'), 'ms slow');
