// A STORED DESK MODE THAT NOBODY RENDERS MUST NOT BLANK THE PRODUCT.
//
// Measured 2027-01-02 on cortex-datum: an omni.deskMode of "true" - a boolean an older build kept for
// "the desk is on" - reached body[data-desk], app.css hid the only home view under
// body[data-desk] .home.os { display:none !important }, no desk renderer existed for the name, and the
// screen was empty. The opening screen then told the person a file had failed to load.
//
// Three browsers, one stored value each, and the third is the control that stops a page that never boots
// from passing for a fix:
//   "true"   the legacy boolean. The home view must be visible and the cover must not have spoken.
//   "orbit"  a real desk layout. The desk must render, so the fallback above is not a fallback that
//            swallows the real thing.
//   absent   the default. The home view must be visible, so the two cases above are compared with a page
//            known to work here.
//
// SELF-CONTAINED: it serves the tree it lives in over http on an ephemeral port, so it runs from any
// directory, on any machine, with no server to start and no origin to supply.
// Usage: node tests/desk-mode-legacy.mjs
// Exit: 0 all three hold; 1 one does not; 3 could not run.
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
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

async function look(origin, stored) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/deskmode-' + Math.random().toString(36).slice(2), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument((v) => {
    localStorage.setItem('omni.lang', 'en');
    localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1');
    if (v !== null) localStorage.setItem('omni.deskMode', v);
  }, stored);
  await page.goto(origin + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await wait(9500);
  const state = await page.evaluate(() => {
    const home = document.querySelector('.home.os');
    const desk = document.getElementById('deskroot');
    const vis = (el) => { if (!el) return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    const said = document.getElementById('cortexopen-failed');
    return {
      homeVisible: vis(home),
      homeDisplay: home ? getComputedStyle(home).display : '(no home)',
      deskVisible: vis(desk),
      deskAttr: document.body.dataset.desk || '(none)',
      said: !!said,
      text: said ? said.textContent.slice(0, 70) : ''
    };
  });
  await browser.close();
  return state;
}

const fails = [];
let legacy, orbit, fresh, server;
try {
  server = await serve(join(SITE, 'public'));
  legacy = await look(server.url, 'true');
  orbit = await look(server.url, JSON.stringify('orbit'));
  fresh = await look(server.url, null);
} catch (e) {
  if (server) await server.close();
  console.error('COULD NOT RUN: ' + e.message);
  process.exit(3);
}
await server.close();

if (!fresh.homeVisible) fails.push('default: the home view is not visible in this harness at all, so nothing below can be measured');
if (fresh.said) fails.push('default: the cover spoke over a page with no stored desk mode, so this harness cannot tell a fault from a working page');

if (!legacy.homeVisible) fails.push('legacy "true": the home view is not visible (data-desk=' + legacy.deskAttr + ', display=' + legacy.homeDisplay + ') - the stored boolean still blanks the app');
if (legacy.said) fails.push('legacy "true": the cover said "' + legacy.text + '..." over a page it blanked');

if (!orbit.deskVisible) fails.push('"orbit": the desk did not render, so the desk case proves nothing');

console.log('default:  home visible=' + fresh.homeVisible + ' cover spoke=' + fresh.said);
console.log('legacy:   home visible=' + legacy.homeVisible + ' data-desk=' + legacy.deskAttr + ' cover spoke=' + legacy.said);
console.log('orbit:    desk visible=' + orbit.deskVisible + ' data-desk=' + orbit.deskAttr + ' cover spoke=' + orbit.said);
if (fails.length) { console.error('desk-mode gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('desk-mode gate: passed (a stored value nobody renders falls back to classic; real layouts still render)');
