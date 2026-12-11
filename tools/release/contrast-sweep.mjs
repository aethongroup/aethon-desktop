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
// A fixed port is how a killed run poisons the next one: the tool attaches to the dead run's Chrome, whose
// page is about:blank from a profile that no longer exists, and hangs before it measures anything. Measured
// on 2026-12-11: 280 headless Chromes had accumulated in the box this way.
const DEBUG_PORT = Number(arg('port', String(9500 + Math.floor(Math.random() * 400))));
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
  // A run killed by a timeout never reaches the finally block, so the browser it started keeps the debug
  // port and its profile. Reap on the signals that actually end a timed-out run.
  const reap = () => { try { chrome.kill('SIGKILL'); } catch {} try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} };
  process.on('SIGTERM', () => { reap(); process.exit(3); });
  process.on('SIGINT', () => { reap(); process.exit(3); });
  process.on('exit', reap);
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

// The measurement itself. Runs in the page.
const SWEEP = `(() => {
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (t, b) => ({ r: t.r*t.a + b.r*(1-t.a), g: t.g*t.a + b.g*(1-t.a), b: t.b*t.a + b.b*(1-t.a), a: 1 });
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
  const L = (c) => 0.2126*lin(c.r) + 0.7152*lin(c.g) + 0.0722*lin(c.b);
  const ratio = (a, b) => { const la = L(a), lb = L(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const rgb = (c) => 'rgb(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ')';
  function surface(el) {
    let e = el, stack = [];
    while (e) { const cs = getComputedStyle(e);
      // A gradient cannot be read as one colour here, so the element is left out rather than guessed at.
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor); if (c && c.a > 0) stack.push(c);
      e = e.parentElement; }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return base;
  }
  let checked = 0; const failures = []; const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
    if (el.closest('[hidden]')) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const bg = surface(el); if (!bg) continue;
    const fg = parse(cs.color); if (!fg) continue;
    checked++;
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 600;
    const floor = (size >= 24 || (size >= 18.66 && bold)) ? ${FLOOR_LARGE} : ${FLOOR_BODY};
    const r = ratio(fg, bg);
    if (r < floor) {
      const sel = el.tagName.toLowerCase() + '.' + (el.className && typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
      const sig = sel + rgb(fg) + rgb(bg);
      if (!seen.has(sig)) { seen.add(sig); failures.push({ sel, ratio: Number(r.toFixed(2)), floor, fg: rgb(fg), bg: rgb(bg), text: (el.textContent || '').trim().slice(0, 40) }); }
    }
  }
  return { checked, failures };
})()`;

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

async function sweepTheme(ev, url, theme, rows) {
  await ev(`location.href = ${JSON.stringify(url)}`);
  await sleep(4200);
  await ev(`(() => { localStorage.setItem('omni.theme', JSON.stringify(${JSON.stringify(theme)})); document.dispatchEvent(new CustomEvent('omni:theme')); })()`);
  await sleep(900);
  await ev(CLICK_TILE);
  for (const s of SURFACES) {
    if (s.open) { await ev(s.open); await sleep(s.settled); }
    if (s.visible) {
      const ok = await ev(s.visible);
      if (!ok) { rows.push({ theme, surface: s.name, checked: 0, failures: [], measured: false, why: 'it did not open' }); continue; }
    }
    const r = await ev(SWEEP);
    rows.push({ theme, surface: s.name, checked: r.checked, failures: r.failures, measured: r.checked >= 3,
      why: r.checked >= 3 ? null : 'nothing on screen carried text' });
  }
}

async function negativeControl(ev, url) {
  await ev(`location.href = ${JSON.stringify(url)}`);
  await sleep(4200);
  await ev(`(() => { localStorage.setItem('omni.theme', JSON.stringify('frost')); document.dispatchEvent(new CustomEvent('omni:theme')); })()`);
  await sleep(900);
  await ev(CLICK_TILE);
  await ev(`__clickTile('Settings')`);
  await sleep(1800);
  const before = await ev(SWEEP);
  // The exact rule this sweep was written to catch: one dark green window surface over a light theme.
  await ev(`(() => { const s = document.createElement('style'); s.id = '__contrast_control';
    s.textContent = 'body:not([data-ui="phone"]) .window{background:rgba(6,24,17,.95)!important}';
    document.head.appendChild(s); })()`);
  await sleep(400);
  const forced = await ev(SWEEP);
  await ev(`(() => { const s = document.getElementById('__contrast_control'); if (s) s.remove(); })()`);
  await sleep(300);
  const after = await ev(SWEEP);
  return { before, forced, after };
}

async function main() {
  if (!fs.existsSync(path.join(APP, 'index.html'))) { console.error(`COULD-NOT-RUN: no app at ${APP}`); process.exit(3); }
  const { server, port } = await serve(APP);
  const url = `http://127.0.0.1:${port}/`;
  let chrome, profile;
  try {
    const launched = await launchChrome(); chrome = launched.chrome; profile = launched.profile;
    const { ws, ev } = await connect(launched.page);
    const rows = [];
    for (const theme of THEMES) await sweepTheme(ev, url, theme, rows);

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
      const control = await negativeControl(ev, url);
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
