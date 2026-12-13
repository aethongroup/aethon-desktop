#!/usr/bin/env node
/* Drive PRISM's own export, and hand the file to export-clean-check.mjs.
 *
 * Why a driver and not a fixture: export-clean-check answers "is the editor inside the exported file", and
 * a fixture answers that about the fixture. The file has to come out of the product. So this opens the
 * site, adds the sample clip the app ships for exactly this purpose, opens Export, chooses WebM, presses
 * the app's own Export button, and waits for the download.
 *
 *   node tools/release/prism-export-drive.mjs --out /tmp/prism-export.webm [--url ...] [--wait 6000]
 *
 * Endings: 0 a file was written, 1 the app never produced one (and the log says which step), 3 chrome or
 * the page could not be reached - a run that measured nothing, never a pass.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, statSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const URL_ = arg('url', 'https://prism-axd.pages.dev');
const OUT = arg('out', '/tmp/prism-export.webm');
const WAIT = parseInt(arg('wait', '6000'), 10);
const FORMAT = arg('format', 'webm');
const DEADLINE = parseInt(arg('deadline', '180000'), 10);   /* how long the app is given to produce the file */
const SCALE = arg('scale', '50');      /* the dialog's own resolution chip: 100, 75 or 50 */
const QUALITY = arg('quality', 'small');   /* the dialog's own quality chip: small, balanced or best */
const CHROME = arg('chrome', process.env.CHROME_BIN || '/usr/bin/google-chrome');
const PORT = parseInt(arg('port', String(9500 + Math.floor(Math.random() * 300))), 10);

if (!existsSync(CHROME)) { console.error('COULD-NOT-RUN: no chrome at ' + CHROME + ' (set --chrome or CHROME_BIN)'); process.exit(3); }

const profile = mkdtempSync(join(tmpdir(), 'prism-export-'));
const downloads = join(profile, 'downloads');
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--hide-scrollbars',
  '--disable-features=Translate,TranslateUI', 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (b) => { chromeErr += b.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* chrome is still starting */ }
    await sleep(100);
  }
  return null;
}

function cdp(ws) {
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  });
  return (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
}

const finish = (code, msg) => {
  try { chrome.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  if (msg) (code === 0 ? console.log(msg) : console.error(msg));
  process.exit(code);
};

const url = await wsUrl();
if (!url) finish(3, 'COULD-NOT-RUN: chrome never opened a debug port. ' + chromeErr.split('\n').slice(-2).join(' '));
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
const send = cdp(ws);
await send('Page.enable');
await send('Runtime.enable');
try { await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads }); }
catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads }); } catch {} }

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r && r.result ? r.result.value : undefined;
};

/* The file is taken from the page, not from the browser's download shelf. Measured 2026-12-13 on a runner:
   the dialog reached "Export ready 100% DOWNLOAD WEBM", the DOWNLOAD was clicked, and no file ever landed in
   the CDP download directory - a headless download that does not arrive looks exactly like a render that
   never finished, and the run said the wrong one. So createObjectURL is wrapped before anything is exported
   and the Blob the app hands to its own save path is read straight out of the page. The download path stays
   as a fallback, because a build that stops using createObjectURL would otherwise read as "no file". */
/* The hook goes in BEFORE the app's own scripts run, with Page.addScriptToEvaluateOnNewDocument. Measured
   2026-12-13: installing it after the page had loaded caught nothing, because the app's bundle is inline in
   index.html and runs at parse time - anything it captured a reference to at load was already past a late
   hook. This runs first, in every document, and keeps the largest Blob the page builds: that is the exported
   file rather than a thumbnail or a caption file. */
const HOOK = `(() => {
  if (window.__prismBlobHook) return;
  window.__prismBlobHook = true;
  const OB = window.Blob;
  window.Blob = function (parts, opts) {
    const b = new OB(parts, opts);
    try { if (!window.__prismBlob || b.size > window.__prismBlob.size) window.__prismBlob = b; } catch (e) {}
    return b;
  };
  window.Blob.prototype = OB.prototype;
  const o = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { try { if (!window.__prismBlob || (b && b.size > window.__prismBlob.size)) window.__prismBlob = b; } catch (e) {} return o(b); };
})();`;
try { await send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK }); } catch { /* older chrome */ }
/* The seam: the app assigns the file it produced to window.__prismExport when the page is loaded with
   ?prism-export-test=1 (prism/desk-src/app/index.html, in saveBlobToDevice). A normal load never sets it. */
const TEST_URL = (() => { const u = new URL(URL_); u.searchParams.set('prism-export-test', '1'); return u.href; })();
await send('Page.navigate', { url: TEST_URL });
await sleep(WAIT);
const title = await evaluate('document.title');
if (!title) finish(3, 'COULD-NOT-RUN: ' + URL_ + ' did not render a page, so nothing was exported');

/* The sample clip the app ships for a first run: a real clip through the real import path, without a file
   picker that a headless browser cannot answer. */
const added = await evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find((x) => (x.textContent || '').trim().toLowerCase() === 'add sample clip');
  if (!b) return 'no sample button';
  b.click();
  return 'clicked';
})()`);
if (added !== 'clicked') finish(1, 'FAIL: the app offered no "Add sample clip" button (' + added + '), so no clip could be added and nothing was exported');
await sleep(4000);

const opened = await evaluate(`(() => { const b = document.getElementById('btnExport'); if (!b) return 'no export button'; b.click(); return 'clicked'; })()`);
if (opened !== 'clicked') finish(1, 'FAIL: ' + opened);
await sleep(1500);

/* The format is a <select> in some builds and a row of chips in others (measured 2026-12-13: 1.0.124
   renders FORMAT / MP4 / WEBM / GIF / WAV as text, with no select in the document at all). Both are
   handled, because a driver that only knows one of them reports "no format selector" about a dialog that
   is right there. */
const chose = await evaluate(`(() => {
  const want = ${JSON.stringify(FORMAT)}.toLowerCase();
  const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === want));
  if (sel) { sel.value = want; sel.dispatchEvent(new Event('change', { bubbles: true })); return 'select'; }
  const scope = document.getElementById('xmodal') || document;
  const chip = [...scope.querySelectorAll('button,[role=button],.chip,.seg,label')]
    .find((b) => (b.textContent || '').trim().toLowerCase() === want);
  if (!chip) return 'no format control';
  chip.click();
  return 'chip';
})()`);
if (chose !== 'select' && chose !== 'chip') finish(1, 'FAIL: the export dialog offered no ' + FORMAT + ' format (' + chose + ')');
await sleep(500);

const pressed = await evaluate(`(() => {
  const dlg = document.getElementById('xmodal');
  const scope = dlg && dlg.classList.contains('open') ? dlg : document;
  const b = [...scope.querySelectorAll('button')].find((x) => (x.textContent || '').trim().toLowerCase() === 'export');
  if (!b) return 'no export button in the dialog';
  b.click();
  return 'clicked';
})()`);
if (pressed !== 'clicked') finish(1, 'FAIL: ' + pressed);

/* The finished file is read from the anchor the dialog builds for it, not by clicking DOWNLOAD: in the
   browser path the dialog wraps a <button> inside <a href="blob:..." download>, and a click on the inner
   button does not activate the anchor - which is why every earlier version of this driver drove the export
   to "Export ready 100%" and then found no file. The anchor is in the DOM as soon as the render finishes, so
   the bytes are fetched straight from it. */
const t0 = Date.now();
let got = null;
/* Four reads over four minutes, not one a second. A failing page does not get better because it was asked two
   hundred times, and this loop only runs when something is already wrong - so the old shape spent the most
   requests exactly when the account could least afford them (measured 2026-12-13, during the Cloudflare
   request-quota emergency: the poll was the single worst spender in this file). Three gaps of 80 s, then the
   diagnostic below says what the page looked like. */
const READ_AT = [0, 80000, 160000, 240000];
for (const at of READ_AT) {
  if (at > 0) await sleep(at - (Date.now() - t0));
  const b64 = await evaluate(`(async () => {
    const toB64 = async (blob) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
      return btoa(s);
    };
    const seam = window.__prismExport && window.__prismExport.blob;
    if (seam && typeof seam.arrayBuffer === 'function') { try { return await toB64(seam); } catch (e) {} }
    const a = [...document.querySelectorAll('a[href^="blob:"]')].pop();
    if (a) { try { return await toB64(await (await fetch(a.href)).blob()); } catch (e) {} }
    return '';
  })()`);
  if (b64 && b64.length > 0) { got = b64; break; }
}
if (got) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(OUT, Buffer.from(got, 'base64'));
  const size = statSync(OUT).size;
  if (size > 0) finish(0, 'EXPORTED: ' + OUT + ' (' + size + ' bytes) from ' + URL_ + ', read from the file the app produced');
}
/* What the page looked like when four minutes produced no file: the dialog's own text, whether the seam is
   there at all, and how many blob: anchors the document carries. A failure that names none of these leaves
   the next reader to guess which of three different problems it was. The expression is built by joining
   strings rather than nesting template literals: the first version of this returned undefined, which is the
   same "measured nothing, said nothing" the rest of this file exists to avoid. */
const diagExpr = [
  "(function(){",
  "  var d = document.getElementById('xmodal');",
  "  var e = window.__prismExport;",
  "  return JSON.stringify({",
  "    dialog: d ? (d.innerText || '').split('\\n').join(' | ').slice(0, 240) : '(no dialog element)',",
  "    seam: !!(e && e.blob),",
  "    seamSize: (e && e.blob && e.blob.size) || 0,",
  "    blobAnchors: document.querySelectorAll('a[href^=\"blob:\"]').length,",
  "    hook: !!window.__prismBlobHook,",
  "    biggest: (window.__prismBlob && window.__prismBlob.size) || 0,",
  "    url: location.href",
  "  });",
  "})()",
].join('\n');
const diag = await evaluate(diagExpr);


/* Fallback: the browser's own download. The render is real work in the page, so the file is waited for rather
   than assumed: a fixed sleep would pass on a slow runner by reading a file that does not exist yet, and fail
   on a fast one by reading it half written. */
const deadline = Date.now() + DEADLINE;
let found = null;
while (Date.now() < deadline) {
  if (existsSync(downloads)) {
    const files = readdirSync(downloads).filter((f) => !f.endsWith('.crdownload'));
    const hit = files.find((f) => /\.(webm|mp4|gif)$/i.test(f));
    if (hit) {
      const p = join(downloads, hit);
      const a = statSync(p).size;
      await sleep(1500);
      if (statSync(p).size === a && a > 0) { found = p; break; }
    }
  }
  await sleep(1000);
}
if (!found) {
  const state = String(await evaluate(`(document.getElementById('xmodal')||{}).innerText || '(no dialog)'`)).replace(/\n/g, ' | ');
  /* Two different things wear the same face here, and they must not be reported as one. If the dialog says
     the file is ready, the product rendered it and this driver could not take it out of the page - that is
     nothing measured, exit 3, and it names what was tried. If the dialog never got there, the export itself
     did not happen, which is exit 1. Measured 2026-12-13: the dialog read "Export ready | 100% | DOWNLOAD
     WEBM (1 KB)" while no file could be captured by three routes - the Blob constructor hook installed
     before any page script, the blob:/data: anchor in the document, and the browser's own download
     directory - so the capture is the open problem, not the export. */
  if (/export ready|\b100%/.test(state)) {
    finish(3, 'CANNOT MEASURE: PRISM rendered the file (the dialog says: ' + state.slice(0, 200) + ') and this driver could not take it out of the page. Tried: the seam, a Blob-constructor hook installed before the page scripts, an anchor with a blob: href, and the browser download directory. What the page looked like: ' + diag);
  }
  finish(1, 'FAIL: the app was driven through add-sample-clip, Export, ' + FORMAT + ' and Export again, and the export never finished in ' + Math.round(DEADLINE / 1000) + 's. The dialog says: ' + state.slice(0, 400));
}
copyFileSync(found, OUT);
finish(0, 'EXPORTED: ' + OUT + ' (' + statSync(OUT).size + ' bytes) from ' + URL_);
