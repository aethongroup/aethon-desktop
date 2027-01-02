// THE COVER MUST NOT CALL A WORKING DESK A DEAD PAGE.
//
// Measured 2027-01-02 on cortex-datum: in desk mode the shell rendered into #deskroot and painted, and
// the cover's eight-second backstop still printed "CORTEX could not start: a file it needs did not load"
// over it, because chromeUp() only ever looked at #screen - whose one child the stylesheet hides under
// body[data-desk]. A person was told their app was broken while it was running.
//
// Two cases, and the second is the control that stops the first from passing for the wrong reason:
//   desk     #root holds an empty #screen and a visible #deskroot. The app must report itself up, the
//            backstop must not fire, and the sentence must not appear.
//   nothing  #root holds an empty #screen and no desk. The backstop must fire, the sentence must appear,
//            and the sentence must not name a cause this code never measured (a file that failed to load).
//
// SELF-CONTAINED: it serves its own fixture pages over http on an ephemeral port and copies the cover
// from the tree beside it, so it runs from any directory with no server to start.
// Usage: node tests/desk-up-not-failed.mjs
// Exit: 0 both cases hold; 1 one does not; 3 could not run.
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, copyFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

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

const dir = mkdtempSync(join(tmpdir(), 'deskup-'));
copyFileSync(join(SITE, 'public', 'cortex-open.js'), join(dir, 'cortex-open.js'));
const pageFor = (desk) => `<!doctype html><html><head><meta charset="utf-8"><title>case</title>
<style>#root{position:relative}#screen{width:800px;height:400px}#deskroot{width:800px;height:400px}</style>
</head><body><div id="root"><div id="screen"></div>${desk ? '<div id="deskroot"><div class="ob-shell">desk</div></div>' : ''}</div>
<script src="cortex-open.js" data-open="1" data-bg="#04100b" data-accent="#10b981"></script></body></html>`;
writeFileSync(join(dir, 'desk.html'), pageFor(true));
writeFileSync(join(dir, 'nothing.html'), pageFor(false));

async function run(origin, name) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/deskup-' + name + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setCacheEnabled(false);
  const msgs = [];
  page.on('console', (m) => msgs.push(m.text()));
  await page.goto(origin + '/' + name + '.html?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await wait(9500);
  const state = await page.evaluate(() => {
    const el = document.getElementById('cortexopen-failed');
    return { said: !!el, text: el ? el.textContent : '' };
  });
  await browser.close();
  return { ...state, up: msgs.some((t) => /\[cortex\] open up now=/.test(t)), backstop: msgs.some((t) => /\[cortex\] open backstop fired/.test(t)) };
}

const fails = [];
let desk, nothing, server;
try {
  server = await serve(dir);
  desk = await run(server.url, 'desk');
  nothing = await run(server.url, 'nothing');
} catch (e) {
  if (server) await server.close();
  console.error('COULD NOT RUN: ' + e.message);
  process.exit(3);
}
await server.close();

if (!desk.up) fails.push('desk: the cover never reported the app up, so a painted desk was not counted as up');
if (desk.backstop) fails.push('desk: the backstop fired over a desk that had painted - a working app declared dead');
if (desk.said) fails.push('desk: the sentence "' + desk.text.slice(0, 60) + '..." was on screen over a working desk');

if (!nothing.backstop) fails.push('nothing: no backstop fired, so the sentence was never given a chance (the control is broken)');
if (!nothing.said) fails.push('nothing: an empty page produced no sentence, so the desk case proves nothing');
if (nothing.said && /file/i.test(nothing.text)) fails.push('nothing: the sentence still names a file, a cause this code never measured: "' + nothing.text.slice(0, 70) + '"');

console.log('desk case:    up=' + desk.up + ' backstop=' + desk.backstop + ' sentence=' + desk.said);
console.log('nothing case: backstop=' + nothing.backstop + ' sentence=' + nothing.said + ' text="' + nothing.text.slice(0, 60) + '"');
if (fails.length) { console.error('desk-up gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('desk-up gate: passed (a painted desk is up, and an empty page still says so without naming a cause)');
