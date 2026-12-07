#!/usr/bin/env node
/* An export inside the app must write a file, not call a browser download a WebView ignores.
 *
 * The app bundles the same page as the web, so the page is loaded here exactly as the APK carries
 * it, with the native bridge stubbed the way MainActivity registers it. The Data tab's export is
 * clicked for real. What is asserted is where the bytes went: through LucidNative.saveFile when the
 * bridge exists, and through the browser path when it does not. Nothing here proves the file landed
 * in Downloads on a phone - that is the emulator's job - only that the page asks the bridge at all.
 *
 * Usage: node tests/lucid-native-save.mjs     (prints "not run" and exits 0 with no browser)
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = 'lucid-web';
const PORT = 8901;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = p === '/' ? join(ROOT, 'index.html') : join(ROOT, p.replace(/^\/+/, ''));
  if (!existsSync(file)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});

const chromeBin = ['google-chrome', 'chromium', 'chromium-browser'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch (e) { return false; }
});
if (!chromeBin) { console.log('not run: no chrome/chromium here, so the native save test did not execute'); process.exit(0); }

await new Promise(r => server.listen(PORT, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-save-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9298', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

/* Installed before the page's own scripts: a bridge that records instead of writing. */
const STUB = (withBridge) => `
(() => {
  window.__saved = []; window.__anchors = 0;
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) window.__anchors++; else click.call(this); };
  // The Java side, as MainActivity registers it. native.js builds LucidNative on top of this.
  if (${withBridge}) {
    window.LucidAndroid = {
      saveToDownloads: (name, mime, b64) => { window.__saved.push({ name, mime, len: String(b64).length, head: String(b64).slice(0, 12) }); },
      shareFile: (name, mime, b64) => { window.__saved.push({ name, mime, len: String(b64).length, shared: true }); }
    };
  }
})();
`;

try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9298/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9298/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  const boot = async (withBridge) => {
    const inj = await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB(withBridge) });
    await send('Page.navigate', { url: 'about:blank' });
    await new Promise(r => setTimeout(r, 100));
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await new Promise(r => setTimeout(r, 2200));
    return inj.result.identifier;
  };
  const ev = async (expr) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expr })).result.result.value;

  console.log('with the bridge');
  let inj = await boot(true);
  ok('the page loaded the bridge script', await ev('typeof window.LucidNative') === 'object' && await ev('window.LucidNative.canSave()') === true,
    `LucidNative is ${await ev('typeof window.LucidNative')}, canSave ${await ev('window.LucidNative.canSave()')}`);
  await ev(`(document.getElementById('settingsBtn')||{click(){}}).click()`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`(document.querySelector('[data-tab="data"]')||{click(){}}).click()`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`(document.getElementById('exportAll')||{click(){}}).click()`);
  await new Promise(r => setTimeout(r, 1200));
  const saved = JSON.parse(await ev('JSON.stringify(window.__saved)'));
  const anchors = await ev('window.__anchors');
  ok('the export went to the native bridge', saved.length === 1, `calls: ${JSON.stringify(saved.map(s => s.name))}`);
  ok('it carried the file name and the bytes, not an empty string',
    saved.length === 1 && /\.json$/.test(saved[0].name) && saved[0].len > 100,
    saved.length ? `${saved[0].name} ${saved[0].mime} len=${saved[0].len} head=${saved[0].head}` : 'nothing saved');
  ok('and it did not fall through to a browser download', anchors === 0, `anchor clicks with download: ${anchors}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('without the bridge (the plain web)');
  inj = await boot(false);
  await ev(`(document.getElementById('settingsBtn')||{click(){}}).click()`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`(document.querySelector('[data-tab="data"]')||{click(){}}').click()`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`(document.getElementById('exportAll')||{click(){}}).click()`);
  await new Promise(r => setTimeout(r, 1200));
  const anchors2 = await ev('window.__anchors');
  ok('the web still uses its own download', anchors2 >= 1, `anchor clicks with download: ${anchors2}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  try { rmSync(join(profile, '..'), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
}
if (failed) { console.log(`${failed} native save check(s) failed`); process.exit(1); }
console.log('all native save checks passed');
