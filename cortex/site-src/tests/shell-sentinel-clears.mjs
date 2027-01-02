// THE FALLBACK MARKER COMES OFF WHEN THE SHELL'S SHEET IS ON, AND ONLY THEN.
//
// <html class="shell-pending"> carries the no-stylesheet identity, and src/main.js clears it when
// getComputedStyle(documentElement).getPropertyValue('--shell-css') is non-empty. Until 2027-01-02 nothing
// in the tree defined that property, so the marker never came off: structure.css scopes two theme colour
// blocks away under html:not(.shell-pending), and the shell sat on the fallback identity permanently.
//
// Two cases, and the second is the control that stops the first from passing on its own:
//   sentinel     the sheet that carries the shell identity defines --shell-css. The class must clear.
//   no-sentinel  the same tree with that one declaration removed. The class must STAY - which is the
//                marker doing its job for a sheet that has not applied, and the proof that this fixture
//                can tell a cleared marker from a marker nobody cleared.
//
// SELF-CONTAINED: both trees are served over http on an ephemeral port, so it runs from any directory
// with no server to start.
// Usage: node tests/shell-sentinel-clears.mjs
// Exit: 0 both hold; 1 one does not; 3 could not run.
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

function serve(dir) {
  const srv = createServer((req, res) => {
    let f = join(dir, normalize(decodeURIComponent(req.url.split('?')[0]) || '/'));
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch {}
    try {
      const body = readFileSync(f);
      res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port, close: () => new Promise((c) => srv.close(c)) })));
}

const root = mkdtempSync(join(tmpdir(), 'shellsent-'));
const stripped = join(root, 'no-sentinel');
cpSync(join(SITE, 'public'), stripped, { recursive: true });
const css = join(stripped, 'app.css');
const cssText = readFileSync(css, 'utf8');
/* A tree whose sheet carries no sentinel has no control case to build. That is the fault this fixture
   exists to name, so it is reported as a failure below rather than as a refusal to run. */
const hasSentinel = /--shell-css/.test(cssText);
if (hasSentinel) {
  rmSync(css);
  writeFileSync(css, cssText.split('\n').filter((l) => !/--shell-css/.test(l)).join('\n').replace(/\/\* THE SHELL'S OWN SENTINEL\.?[\s\S]*?\*\/\n/, ''));
}

async function look(origin) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: join(root, 'u-' + Math.random().toString(36).slice(2)), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument(() => { localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); });
  await page.goto(origin + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await wait(4000);
  const state = await page.evaluate(() => ({
    pending: document.documentElement.classList.contains('shell-pending'),
    sentinel: getComputedStyle(document.documentElement).getPropertyValue('--shell-css').trim()
  }));
  await browser.close();
  return state;
}

const fails = [];
let withSentinel, withoutSentinel, a, b;
try {
  a = await serve(join(SITE, 'public'));
  b = hasSentinel ? await serve(stripped) : null;
  withSentinel = await look(a.url);
  withoutSentinel = b ? await look(b.url) : null;
} catch (e) {
  if (a) await a.close();
  if (b) await b.close();
  console.error('COULD NOT RUN: ' + e.message);
  process.exit(3);
}
if (a) await a.close();
if (b) await b.close();

if (withSentinel.sentinel === '') fails.push('sentinel: the served sheet does not define --shell-css, so nothing can clear the marker');
if (withSentinel.pending) fails.push('sentinel: <html> still carries shell-pending after the sheet applied - the marker waits for a property no sheet sets');
if (!hasSentinel) fails.push('no-sentinel: the tree carries no sentinel, so the control case could not be built at all');
else if (!withoutSentinel.pending) fails.push('no-sentinel: the marker cleared without the sentinel, so the sentinel is not what clears it (the control cannot tell the two apart)');

console.log('sentinel case:    --shell-css="' + withSentinel.sentinel + '" shell-pending=' + withSentinel.pending);
console.log('no-sentinel case: --shell-css="' + (withoutSentinel ? withoutSentinel.sentinel : '(not built)') + '" shell-pending=' + (withoutSentinel ? withoutSentinel.pending : '(not built)'));
if (fails.length) { console.error('shell-sentinel gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('shell-sentinel gate: passed (the marker clears when the sheet is on, and stays when it is not)');
