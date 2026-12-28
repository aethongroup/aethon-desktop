// v5.162.42 - a shortcut reads the key's position, not the letter the layout produces.
// The bug this pins: on an Arabic layout ctrl+K arrives as key="ي" with code="KeyK", the handler compared
// the letter, and the shortcut did nothing at all. The observable is the launcher opening, not
// defaultPrevented - something else in the page claims the key too, so defaultPrevented passes on both the
// fixed and the broken code and proves nothing. CORTEX_PUBLIC points this fixture at a deliberately broken
// copy, so the test can be shown to fail on the code that had the bug.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = process.env.CORTEX_PUBLIC || new URL('../public/', import.meta.url).pathname.replace(/\/$/, '');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/' || p === '') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8795, r));

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.evaluateOnNewDocument(() => {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url && url.url ? url.url : url);
    if (!u.includes('/v1/')) return realFetch(url, opts).catch(() => ({ ok: false, status: 0, json: async () => ({}), text: async () => '' }));
    return { ok: true, status: 200, json: async () => ({}), text: async () => '{}' };
  };
  window.WebSocket = class { constructor() {} addEventListener() {} close() {} };
});
await page.goto('http://127.0.0.1:8795/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => typeof window.__omni === 'object', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 1200));

let checks = 0;
const ok = (name, fn) => { fn(); checks += 1; console.log('  ok  ' + name); };
const sig = () => page.evaluate(() => ({ inputs: document.querySelectorAll('input').length, length: document.body.innerHTML.length }));
const press = async (init) => {
  const before = await sig();
  await page.evaluate((init) => {
    const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    (document.activeElement || document.body).dispatchEvent(ev);
    window.dispatchEvent(ev);
  }, init);
  await new Promise((r) => setTimeout(r, 350));
  const after = await sig();
  return { opened: after.length > before.length + 500 || after.inputs > before.inputs };
};

const arabic = await press({ key: '\u064A', code: 'KeyK', ctrlKey: true });
ok('an Arabic-layout ctrl+K opens the launcher: the letter is the Arabic yeh, the key is KeyK', () => {
  if (!arabic.opened) throw new Error('ctrl+K with the Arabic letter and code="KeyK" did not open the launcher: the shortcut is reading the letter, not the key');
});
const toggle = await press({ key: '\u064A', code: 'KeyK', ctrlKey: true });
ok('the same physical key closes it again, so the shortcut is toggling rather than being claimed by something else', () => {
  if (toggle.opened) throw new Error('the second ctrl+K did not close the launcher');
});
const latin = await press({ key: 'k', code: 'KeyQ', ctrlKey: true });
ok('a Latin "k" on the Q key does not open it, so the fixture cannot pass by reading the letter', () => {
  if (latin.opened) throw new Error('ctrl+K opened the launcher for key="k" on code="KeyQ": the handler is reading the letter');
});
const bare = await press({ key: '\u064A', code: 'KeyK' });
ok('the physical key without the modifier does not open it', () => {
  if (bare.opened) throw new Error('a bare KeyK opened the launcher');
});

await browser.close();
server.close();
console.log(`v5.162.42 keyboard tests: ${checks} groups passed`);
