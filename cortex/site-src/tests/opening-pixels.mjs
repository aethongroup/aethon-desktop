// What the person actually sees, from composited frames rather than from the DOM.
// The page's first-contentful-paint is the OVERLAY's own fill, so it is never read as the app painting.
// Instead: every composited frame is inspected. A frame counts as "the app is on screen" only when the
// strips above and below the mark's own area hold pixels that are not the overlay's flat background.
// The app's own report instant comes from its '[cortex] open up' log line.
import puppeteer from 'puppeteer-core';
import sharp from '/tmp/cf/node_modules/sharp/lib/index.js';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const W = 390, H = 844;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BG = [4, 16, 11];

const server = BASE.startsWith('http://localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
await wait(900);

async function frameStats(buf) {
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
  return { top, bot, ink: top + bot, mr: Math.round(sr / n), mg: Math.round(sg / n), mb: Math.round(sb / n) };
}

async function stripInk(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, ch = info.channels;
  let top = 0, bot = 0;
  for (let y = 0; y < h; y++) {
    const band = y < h * 0.18 ? 'top' : (y > h * 0.82 ? 'bot' : null);
    if (!band) continue;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * ch;
      const d = Math.abs(data[i] - BG[0]) + Math.abs(data[i + 1] - BG[1]) + Math.abs(data[i + 2] - BG[2]);
      if (d > 36) { if (band === 'top') top++; else bot++; }
    }
  }
  return { top, bot, ink: top + bot };
}

async function run(delay) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/px-' + delay + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
    console.log('[probe] origin ' + performance.timeOrigin);
    const tick = () => {
      const o = document.getElementById('cortexopen');
      if (o) {
        const cs = getComputedStyle(o);
        if (cs.visibility === 'hidden' || +cs.opacity === 0) {
          if (!window.__goneLogged) { window.__goneLogged = 1; console.log('[probe] gone now=' + Math.round(performance.now())); }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const msgs = [];
  page.on('console', (m) => msgs.push(m.text()));
  await page.setRequestInterception(true);
  page.on('request', async (r) => { if (r.url().includes('/app.js')) await wait(delay); r.continue().catch(() => {}); });

  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push({ ts: f.metadata.timestamp * 1000, data: Buffer.from(f.data, 'base64') });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'png', maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await page.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await wait(delay + 4500);
  try { await cdp.send('Page.stopScreencast'); } catch {}
  await browser.close();

  const num = (re) => { for (const t of msgs) { const m = t.match(re); if (m) return +m[1]; } return null; };
  const origin = num(/^\[probe\] origin ([\d.]+)/);
  const upNow = num(/\[cortex\] open up now=(\d+)/);
  const backstop = num(/\[cortex\] open backstop fired now=(\d+)/);
  const goneNow = num(/\[probe\] gone now=(\d+)/);
  const rel = (epochMs) => origin == null ? null : Math.round(epochMs - origin);

  // first composited frame that shows app chrome
  let firstApp = null;
  const scanned = [];
  let sawOverlay = false;
  for (const f of frames) {
    const s = await frameStats(f.data);
    const t = rel(f.ts);
    const white = s.mr > 200 && s.mg > 200 && s.mb > 200;
    const flat = !white && s.ink < 30;          // the overlay alone: flat fill, nothing in the strips
    const kind = white ? 'blank' : (flat ? 'overlay' : 'app');
    scanned.push({ t, ink: s.ink, top: s.top, bot: s.bot, mean: `${s.mr},${s.mg},${s.mb}`, kind });
    if (flat) sawOverlay = true;
    if (firstApp == null && sawOverlay && kind === 'app') firstApp = t;
  }
  let lastSplash = null;
  for (const s of scanned) if (s.kind === 'overlay') lastSplash = s.t;
  return { upNow, backstop, goneNow, firstApp, lastSplash, frames: frames.length, scanned };
}

const out = {};
for (const [name, d] of [['normal', 0], ['slow', 3500]]) out[name] = await run(d);
if (server) server.kill();
for (const [k, v] of Object.entries(out)) {
  console.log(`\n### ${k}`);
  console.log(`  app's own report (up now=)   ${v.upNow} ms`);
  console.log(`  first composited app frame   ${v.firstApp} ms`);
  console.log(`  last overlay-only frame      ${v.lastSplash} ms`);
  console.log(`  overlay gone (opacity 0)     ${v.goneNow} ms`);
  console.log(`  backstop fired               ${v.backstop == null ? 'no' : v.backstop + ' ms'}`);
  console.log(`  report -> painted gap        ${v.upNow != null && v.firstApp != null ? v.firstApp - v.upNow : 'NOT MEASURED'} ms`);
  console.log(`  frames ${v.frames}`);
  const runs = [];
  for (const s of v.scanned) {
    if (!runs.length || runs[runs.length - 1].kind !== s.kind) runs.push({ kind: s.kind, from: s.t, to: s.t, n: 1, ink: s.ink, mean: s.mean });
    else { runs[runs.length - 1].to = s.t; runs[runs.length - 1].n++; }
  }
  console.log('  frame runs: ' + runs.map((r) => `${r.kind} ${r.from}-${r.to}ms (${r.n}f, first ink ${r.ink}, mean ${r.mean})`).join('\n              '));
}
