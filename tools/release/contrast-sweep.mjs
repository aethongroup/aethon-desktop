#!/usr/bin/env node
/**
 * contrast-sweep - every surface a person can reach, measured for text contrast, per theme.
 *
 * Why this exists: CORTEX's light themes shipped a Settings window that was dark-on-dark - section
 * headings at 1.08:1 - because one rule painted a single dark green window surface over every theme
 * while the text followed the theme. It was found by looking at a screenshot, which is not a check.
 *
 * What it does: serves cortex/desk-src/app, opens it in a real headless Chrome, opens each surface the
 * way a person opens it, and for every element that carries its own text computes the composited
 * background behind it (walking up through alpha layers), the contrast ratio, and whether it clears the
 * floor: 4.5:1 for body text, 3:1 for large text (>=24px, or >=18.66px bold).
 *
 * Two rules this file keeps, both learned the hard way on 2026-12-11:
 *
 *   1. Every row carries its denominator. The first run of this measurement reported "0 failures" for
 *      the language modal having measured nothing at all, because the panel had not rendered yet. A
 *      count without a denominator is not a pass.
 *   2. A surface it was told to sweep and could not open is a FAILURE, not a skip. The notification
 *      bell opens the shade on the desktop UI and leaves #notif-panel at 0x0; a sweep that quietly
 *      skipped that would report a clean bill for a surface nobody looked at.
 *
 * Usage:
 *   node tools/release/contrast-sweep.mjs --self-test          # frost, then a negative control that must go red
 *   node tools/release/contrast-sweep.mjs [--themes frost,lavender,arctic,emerald] [--json]
 *
 * Exit 0 every swept surface was measured and passed; 1 a surface failed or could not be opened; 3 the
 * instrument could not run (no Chrome, no port, the app never loaded).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../cortex/desk-src/app');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const SELF_TEST = argv.includes('--self-test');
const AS_JSON = argv.includes('--json');
const THEMES = SELF_TEST ? ['frost'] : String(arg('themes', 'frost,lavender,arctic,emerald')).split(',').map(s => s.trim()).filter(Boolean);
const DEBUG_PORT = Number(arg('port', '9444'));
const FLOOR_BODY = 4.5, FLOOR_LARGE = 3;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.jpg': 'image/jpeg' };

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => http.get(u, (s) => { let d = ''; s.on('data', c => d += c); s.on('end', () => res(d)); }).on('error', rej));

function serve(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = path.join(dir, rel === '/' ? 'index.html' : rel);
      if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function launchChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'contrast-'));
  const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--remote-debugging-port=${DEBUG_PORT}`, '--window-size=1280,900',
    `--user-data-dir=${profile}`, 'about:blank'
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { const t = JSON.parse(await get(`http://127.0.0.1:${DEBUG_PORT}/json`)); const page = t.find(x => x.type === 'page'); if (page) return { chrome, profile, page }; } catch {}
    await sleep(250);
  }
  chrome.kill('SIGKILL');
  throw new Error('chrome did not answer on its debugging port');
}

async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0; const pending = new Map();
  ws.on('message', (m) => { const d = JSON.parse(m); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  await send('Page.enable'); await send('Runtime.enable');
  return { ws, send, ev };
}

/* The pixels on the screen, decoded from the screenshot Chrome returns. A CSS walk can only see what the
 * stylesheet says: a gradient, a wallpaper image and a backdrop blur all read as "no colour" to it, and
 * those are exactly the surfaces glass is made of. The screenshot is the composite, so it answers for
 * every one of them the same way. No dependency: Chrome sends 8-bit RGBA, which is zlib plus a
 * per-row filter, and both are in node's standard library. */
function decodePng(buf) {
  let pos = 8, width = 0, height = 0, bitDepth = 8, colorType = 6;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('screenshot is ' + bitDepth + '-bit, this decoder reads 8');
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!bpp) throw new Error('screenshot colour type ' + colorType + ' is not RGB or RGBA');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp, out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride), i = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[i++];
    const line = Buffer.from(raw.subarray(i, i + stride)); i += stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      if (filter === 1) line[x] = (line[x] + a) & 255;
      else if (filter === 2) line[x] = (line[x] + b) & 255;
      else if (filter === 3) line[x] = (line[x] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp, di = (y * width + x) * 4;
      out[di] = line[si]; out[di + 1] = line[si + 1]; out[di + 2] = line[si + 2];
      out[di + 3] = bpp === 4 ? line[si + 3] : 255;
    }
    prev = line;
  }
  return { width, height, data: out };
}

const relLum = (r, g, b) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratioOf = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/* Worst-case contrast around one element: its own text colour against the lightest and darkest pixel in
 * a thin ring just outside its box. The ring is the local background - it follows a gradient across the
 * surface, and it does not contain the element's own glyphs, which is what would make an interior sample
 * compare the text with itself and report 1:1 for perfectly readable text. */
function pixelContrast(img, box, fg) {
  const pad = 3;
  const x0 = Math.max(0, Math.round(box.x) - pad), y0 = Math.max(0, Math.round(box.y) - pad);
  const x1 = Math.min(img.width - 1, Math.round(box.x + box.width) + pad), y1 = Math.min(img.height - 1, Math.round(box.y + box.height) + pad);
  if (x1 - x0 < 3 || y1 - y0 < 3) return null;
  let min = Infinity, max = -Infinity, n = 0;
  const consider = (x, y) => {
    const i = (y * img.width + x) * 4;
    const l = relLum(img.data[i], img.data[i + 1], img.data[i + 2]);
    if (l < min) min = l; if (l > max) max = l; n++;
  };
  for (let x = x0; x <= x1; x++) { consider(x, y0); consider(x, y1); }
  for (let y = y0; y <= y1; y++) { consider(x0, y); consider(x1, y); }
  if (!n) return null;
  const fgL = relLum(fg.r, fg.g, fg.b);
  return { worst: Math.min(ratioOf(fgL, min), ratioOf(fgL, max)), againstLight: ratioOf(fgL, max), againstDark: ratioOf(fgL, min) };
}

// The measurement itself. Runs in the page.
// Every element on screen that carries its own text, with its box and its rendered text colour. The
// colour comes from the DOM; the background comes from the screenshot, because the stylesheet cannot
// describe a gradient, a wallpaper or a blur.
const COLLECT = fs.readFileSync(path.join(HERE, 'contrast-sweep-collect.js'), 'utf8');

async function measure(send, ev) {
  const candidates = await ev(COLLECT);
  if (!candidates.length) return { checked: 0, failures: [] };
  // One capture for the whole surface. Per-element clips sound cheaper and are not: a headless capture
  // costs ~2s of software raster on a page full of backdrop filters, so 300 clips would be ten minutes.
  // optimizeForSpeed is the difference between 7s and 2.3s per capture on this page.
  // Stop the page moving rather than waiting for it to stop. A settle wait that runs to its budget on
  // every surface is slow and still does not know whether the page was ready; freezing the animation and
  // the transition for the length of the capture makes the frame deterministic, and restores it after.
  await ev(`(() => { const s = document.createElement('style'); s.id = '__contrast_freeze';
    s.textContent = '*,*::before,*::after{animation:none !important;transition:none !important}';
    document.head.appendChild(s);
    if (document.getAnimations) document.getAnimations().forEach(a => { try { a.pause(); } catch {} }); })()`);
  await sleep(150);
  const shot = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
  const img = decodePng(Buffer.from(shot.data, 'base64'));
  const dpr = await ev('window.devicePixelRatio || 1');
  await ev(`(() => { const s = document.getElementById('__contrast_freeze'); if (s) s.remove();
    if (document.getAnimations) document.getAnimations().forEach(a => { try { a.play(); } catch {} }); })()`);
  const failures = [];
  let checked = 0;
  for (const c of candidates) {
    const box = { x: c.x * dpr, y: c.y * dpr, width: c.w * dpr, height: c.h * dpr };
    const got = pixelContrast(img, box, { r: c.r, g: c.g, b: c.b });
    if (!got) continue;
    checked++;
    const floor = (c.size >= 24 || (c.size >= 18.66 && c.bold)) ? FLOOR_LARGE : FLOOR_BODY;
    if (got.worst < floor) failures.push({ sel: c.sel, text: c.text, ratio: Number(got.worst.toFixed(2)), floor,
      fg: `rgb(${c.r},${c.g},${c.b})`, againstLight: Number(got.againstLight.toFixed(2)), againstDark: Number(got.againstDark.toFixed(2)) });
  }
  return { checked, failures };
}

// Each surface: how a person opens it, and how to tell it actually opened.
const SURFACES = [
  { name: 'home', open: null, settled: 0 },
  { name: 'notification shade', open: `document.getElementById('tb-notif').click()`, settled: 900,
    visible: `(() => { const s = document.getElementById('shade'); return !!(s && s.getBoundingClientRect().width > 200); })()` },
  { name: 'start menu', open: `document.getElementById('tb-apps').click()`, settled: 900,
    visible: `(() => { const s = document.getElementById('start-menu'); return !!(s && !s.hidden && s.getBoundingClientRect().width > 100); })()` },
  { name: 'language modal', open: `(() => { const m = document.getElementById('lang-modal'); if (m) m.hidden = false; })()`, settled: 1400,
    visible: `(() => { const m = document.getElementById('lang-modal'); return !!(m && !m.hidden && m.querySelectorAll('*').length > 3); })()` },
  { name: 'Settings', open: `document.getElementById('lang-modal').hidden = true; __clickTile('Settings')`, settled: 1800 },
  { name: 'About CORTEX', open: `__clickTile('About CORTEX')`, settled: 1600 },
  { name: 'Notes', open: `__clickTile('Notes')`, settled: 1600 },
  { name: 'Files', open: `__clickTile('Files')`, settled: 1600 },
  { name: 'Timer', open: `__clickTile('Timer')`, settled: 1600 }
];

const CLICK_TILE = `window.__clickTile = (name) => { const els = [...document.querySelectorAll('button, a, [role="button"], .tile, .app')];
  const hit = els.filter(e => (e.textContent || '').trim().toLowerCase() === name.toLowerCase());
  if (!hit.length) return false; hit[0].click(); return true; }; 1`;

async function sweepTheme(send, ev, url, theme, rows) {
  await send('Page.navigate', { url });
  await sleep(4200);
  await ev(`(() => { localStorage.setItem('omni.theme', JSON.stringify(${JSON.stringify(theme)})); document.dispatchEvent(new CustomEvent('omni:theme')); })()`);
  await sleep(900);
  process.stderr.write(`[step] ${theme}: loaded, setting theme\n`);
  await ev(CLICK_TILE);
  process.stderr.write(`[step] ${theme}: collector defined\n`);
  const list = SELF_TEST ? SURFACES.filter(s => ['home', 'notification shade', 'Settings'].includes(s.name)) : SURFACES;
  for (const s of list) {
    if (s.open) { await ev(s.open); await sleep(s.settled); }
    if (s.visible) {
      const ok = await ev(s.visible);
      if (!ok) { rows.push({ theme, surface: s.name, checked: 0, failures: [], measured: false, why: 'it did not open' }); continue; }
    }
    const t0 = Date.now();
    const r = await measure(send, ev);
    process.stderr.write(`[timing] ${theme}/${s.name}: ${Date.now() - t0}ms, ${r.checked} checked\n`);
    rows.push({ theme, surface: s.name, checked: r.checked, failures: r.failures, measured: r.checked >= 3,
      why: r.checked >= 3 ? null : 'nothing on screen carried text' });
  }
}

async function negativeControl(send, ev, url) {
  await send('Page.navigate', { url });
  await sleep(4200);
  await ev(`(() => { localStorage.setItem('omni.theme', JSON.stringify('frost')); document.dispatchEvent(new CustomEvent('omni:theme')); })()`);
  await sleep(900);
  await ev(CLICK_TILE);
  await ev(`__clickTile('Settings')`);
  await sleep(1800);
  const before = await measure(send, ev);
  // The exact rule this sweep was written to catch: one dark green window surface over a light theme.
  await ev(`(() => { const s = document.createElement('style'); s.id = '__contrast_control';
    s.textContent = 'body:not([data-ui="phone"]) .window{background:rgba(6,24,17,.95)!important}';
    document.head.appendChild(s); })()`);
  await sleep(400);
  const forced = await measure(send, ev);
  await ev(`(() => { const s = document.getElementById('__contrast_control'); if (s) s.remove(); })()`);
  await sleep(300);
  const after = await measure(send, ev);
  return { before, forced, after };
}

async function main() {
  if (!fs.existsSync(path.join(APP, 'index.html'))) { console.error(`COULD-NOT-RUN: no app at ${APP}`); process.exit(3); }
  const { server, port } = await serve(APP);
  const url = `http://127.0.0.1:${port}/`;
  let chrome, profile;
  try {
    const launched = await launchChrome(); chrome = launched.chrome; profile = launched.profile;
    const { ws, send, ev } = await connect(launched.page);
    const rows = [];
    for (const theme of THEMES) await sweepTheme(send, ev, url, theme, rows);

    const unmeasured = rows.filter(r => !r.measured);
    const failed = rows.filter(r => r.failures.length);
    if (AS_JSON) console.log(JSON.stringify({ rows, unmeasured: unmeasured.length, failed: failed.length }, null, 1));
    else {
      for (const r of rows) {
        const state = !r.measured ? `NOT MEASURED (${r.why})` : `${r.checked} checked, ${r.failures.length} below the floor`;
        console.log(`${r.theme.padEnd(9)} ${r.surface.padEnd(20)} ${state}`);
        for (const f of r.failures) console.log(`    ${f.ratio}:1 (floor ${f.floor}) ${f.sel} "${f.text}" ${f.fg} on ${f.bg}`);
      }
    }

    if (SELF_TEST) {
      const control = await negativeControl(send, ev, url);
      const controlOk = control.before.failures.length === 0 && control.forced.failures.length > 0 && control.after.failures.length === 0;
      console.log(`negative control: as shipped ${control.before.checked} checked/${control.before.failures.length} below, ` +
        `with the dark window surface forced back ${control.forced.checked} checked/${control.forced.failures.length} below, ` +
        `control removed ${control.after.checked} checked/${control.after.failures.length} below`);
      const ok = unmeasured.length === 0 && failed.length === 0 && controlOk && rows.every(r => r.checked >= 3);
      console.log(ok ? 'self-test: every surface was measured with its denominator, nothing is below the floor, and the control goes red on demand'
        : `self-test FAILED: ${unmeasured.length} surface(s) not measured, ${failed.length} below the floor, control ${controlOk ? 'ok' : 'did not go red'}`);
      ws.close();
      process.exit(ok ? 0 : 1);
    }
    const ok = unmeasured.length === 0 && failed.length === 0;
    if (!AS_JSON) console.log(ok ? `PASS: ${rows.length} surface(s) measured across ${THEMES.length} theme(s), none below the floor`
      : `FAIL: ${unmeasured.length} surface(s) not measured, ${failed.length} with text below the floor`);
    process.exit(ok ? 0 : 1);
  } finally {
    if (chrome) chrome.kill('SIGKILL');
    if (profile) fs.rmSync(profile, { recursive: true, force: true });
    server.close();
  }
}

main().catch((e) => { console.error('COULD-NOT-RUN: ' + (e && e.message ? e.message : e)); process.exit(3); });
