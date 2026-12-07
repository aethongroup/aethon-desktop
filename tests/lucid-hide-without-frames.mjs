#!/usr/bin/env node
/* The hide must not depend on a frame.
 *
 * 1.9.32 on the gate's Android emulator said it in its own words:
 *   overlay hidewhy via=backstop;evt=1760;init=null;attr=1;frames=3;first=1171;ticks=71
 * lucid:ready fired on time, the frame watch had stopped after three frames, and the hide's only
 * path ran through it. rAF is serviced only while the surface is producing frames - the launch
 * hand-off is exactly where it is not - and a long task does the same thing on a desktop.
 *
 * This is that condition, made local: requestAnimationFrame returns 0 and never calls back, the app's
 * report is delivered from a timer at 1500ms, and the mark has to be gone by 2500ms. Requiring it
 * gone by 2500ms means the 8s dead-page backstop cannot take the credit.
 *
 * Usage
 *   node tests/lucid-hide-without-frames.mjs                 # the overlay in this tree
 *   node tests/lucid-hide-without-frames.mjs --overlay FILE   # some other copy, to watch it fail
 *
 * Exits 0 with "not run" when there is no browser here, and says so - a test that silently passes
 * without checking anything is the fault this file exists to catch.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync, copyFileSync, cpSync } from 'node:fs';
import { join, extname, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const overlayArg = argv.indexOf('--overlay') >= 0 ? argv[argv.indexOf('--overlay') + 1] : null;
let root = 'lucid-web';
let swapRoot = null;
if (overlayArg) {
  /* Serve a copy of the tree with that overlay in it, so the check is about the overlay under test
     and not about whatever happens to be in lucid-web. */
  swapRoot = mkdtempSync(join(tmpdir(), 'lucid-noframes-root-'));
  cpSync(root, swapRoot, { recursive: true });
  copyFileSync(overlayArg, join(swapRoot, 'lucid-open.js'));
  root = swapRoot;
}
const port = 8898;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = p === '/' ? join(root, 'index.html') : join(root, p.replace(/^\/+/, ''));
  if (!existsSync(file)) { res.writeHead(404); res.end('no'); return; }
  const body = p === '/' || p.endsWith('lucid-open.js') ? readFileSync(file) : readFileSync(file);
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(body);
});

const chromeBin = ['google-chrome', 'chromium', 'chromium-browser'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch (e) { return false; }
});
if (!chromeBin) {
  console.log('not run: no chrome/chromium on this machine, so the frame-starvation check did not execute');
  process.exit(0);
}

await new Promise(r => server.listen(port, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-noframes-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--disable-gpu',
  '--remote-debugging-port=9295', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let ok = false, detail = '';
let pagePass = false, pageDetail = '';
try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9295/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9295/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; sdk_gphone64_x86_64; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36' });
  const injected = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(function(){
      /* no frame is ever delivered to this page */
      window.requestAnimationFrame = function(){ return 0; };
      /* the app's own report, from a timer, exactly as app.js does it after its render */
      setTimeout(function(){
        try { document.documentElement.setAttribute('data-lucid-ready','1');
              window.dispatchEvent(new Event('lucid:ready')); } catch (e) {}
      }, 1500);
    })();`
  });
  const t0 = Date.now();
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  await new Promise(r => setTimeout(r, 2600));
  const r = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `JSON.stringify({
      present: !!document.getElementById('lucidopen'),
      why: (window.__lucidOverlay && window.__lucidOverlay.hidewhy) || '-'
    })`
  });
  const out = JSON.parse(r.result.result.value);
  const elapsed = Date.now() - t0;
  ok = out.present === false && /^via=appup/.test(out.why);
  detail = `at ${elapsed}ms: overlay ${out.present ? 'STILL IN THE DOCUMENT' : 'gone'}, hidewhy ${out.why}`;

  /* Second pass: the real page, with nothing injected. The REDLINE fault was a test that handed the
     overlay its own report, so the page's missing dispatch never showed up. Here the page has to
     dispatch lucid:ready itself, and the hide has to follow that - no harness help. */
  if (injected && injected.result && injected.result.identifier) {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injected.result.identifier });
  }
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.navigate', { url: 'about:blank' });
  await new Promise(r => setTimeout(r, 150));
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  await new Promise(r => setTimeout(r, 3000));
  const r2 = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `JSON.stringify({
      present: !!document.getElementById('lucidopen'),
      appup: (typeof window.__lucidAppUp === 'number' ? window.__lucidAppUp : -1),
      why: (window.__lucidOverlay && window.__lucidOverlay.hidewhy) || '-'
    })`
  });
  const out2 = JSON.parse(r2.result.result.value);
  const pageDispatched = out2.appup > 0;
  const pageHid = out2.present === false && /^via=appup/.test(out2.why);
  pagePass = pageDispatched && pageHid;
  pageDetail = `no injection: appup ${out2.appup >= 0 ? out2.appup + 'ms' : 'NEVER REPORTED'} (set by app.js itself), overlay ${out2.present ? 'STILL IN THE DOCUMENT' : 'gone'}, hidewhy ${out2.why}`;
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  /* chrome may still be flushing its profile; a leftover temp directory is not a test failure */
  try { rmSync(dirname(profile), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
  if (swapRoot) { try { rmSync(swapRoot, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} }
}

let failed = 0;
if (!ok) {
  console.log('FAIL the hide needs a frame - ' + detail);
  console.log('       the mark must be gone by 2500ms with no frame ever delivered, and the hide must say via=appup');
  failed++;
} else {
  console.log('  ok   the hide does not need a frame - ' + detail);
}
if (!pagePass) {
  console.log('FAIL the page does not report itself up - ' + pageDetail);
  console.log('       a test that dispatches the report for the page cannot see this: that is how REDLINE shipped a page with no dispatch at all');
  failed++;
} else {
  console.log('  ok   the page dispatches its own up-report and the mark hides on it - ' + pageDetail);
}
if (failed) process.exit(1);
