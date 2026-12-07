#!/usr/bin/env node
/* A stream that goes quiet mid-answer must end, visibly, and give the composer back.
 *
 * The failure this pins: POST /api/chat stops sending, the UI keeps a stop button and no text, and
 * the preview pane sits white. Nothing times out, so it reads as a hang. Here the answer really does
 * stall - a stub response sends one sentence and then never closes - and the test records what a
 * person would see and how long it took to appear.
 *
 * Two passes:
 *   1. a stall after some text: the partial answer stays, a line says it stopped arriving, the
 *      composer comes back, and a preview pane that opened empty is closed;
 *   2. a stall with nothing at all: the bubble is an error with a sentence in it, not an empty one.
 * A control pass with a stream that ends normally proves the watchdog does not fire on a good stream.
 *
 * Usage: node tests/lucid-stall.mjs     (prints "not run" and exits 0 with no browser)
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = 'lucid-web';
const PORT = 8905;
/* LUCID_BASE runs the same stall against a deployed site instead of the working copy: the bytes a
   person's browser actually downloads are the ones under test. */
const BASE = process.env.LUCID_BASE || 'http://127.0.0.1:' + PORT;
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
if (!chromeBin) { console.log('not run: no chrome/chromium here, so the stall test did not execute'); process.exit(0); }

await new Promise(r => server.listen(PORT, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-stall-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9302', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

/* mode: 'stall-after-text' | 'stall-silent' | 'finish' */
const STUB = (mode) => `
(() => {
  window.__stallMs = 1200;            // the real silence deadline is 20 s; a test cannot wait that long
  window.__stallMsFirst = 6000;       // the real first-token deadline is 45 s
  const real = window.fetch.bind(window);
  const enc = new TextEncoder();
  window.fetch = (u, o) => {
    const url = String(u && u.url ? u.url : u);
    if (url.indexOf('/api/chat') < 0) return real(u, o);
    const mode = ${JSON.stringify(mode)};
    let i = 0;
    const body = new ReadableStream({
      start(c) {
        const chunk = (txt) => c.enqueue(enc.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: txt } }] }) + '\\n\\n'));
        if (mode === 'slow-start') {
          // a slow network, not a broken one: nothing for 2.5 s (longer than the silence deadline,
          // shorter than the first-token deadline), then a normal complete answer
          setTimeout(() => { chunk('مرحبا'); chunk('، إزيك؟'); c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close(); }, 2500);
          return;
        }
        if (mode !== 'stall-silent') chunk('مرحبا');
        if (mode === 'finish') { chunk('، إزيك؟'); c.enqueue(enc.encode('data: [DONE]\\n\\n')); c.close(); }
        // stall-after-text and stall-silent: nothing else ever arrives, and the stream never closes
      }
    });
    return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
  };
})();
`;

try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9302/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9302/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const exceptions = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; exceptions.push((d.exception && d.exception.description) || d.text || 'exception'); }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  const ev = async (expr) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expr })).result.result.value;

  const boot = async (mode, lang) => {
    const inj = await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB(mode) });
    if (lang) await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('lucid.v1', JSON.stringify({ lang: ${JSON.stringify(lang)} })); } catch (e) {}` });
    await send('Page.navigate', { url: 'about:blank' });
    await new Promise(r => setTimeout(r, 100));
    await send('Page.navigate', { url: BASE + '/index.html' });
    await new Promise(r => setTimeout(r, 2200));
    return inj.result.identifier;
  };
  /* Send through the real send path, and open an empty preview pane first so the close-on-stall
     branch has something to close (otherwise that check would pass on a pane that was never open). */
  const ask = async (text) => {
    await ev(`(() => {
      const pv = document.getElementById('termPrev');
      if (pv) { pv.hidden = false; const f = document.getElementById('termFrame'); if (f) f.srcdoc = ''; }
      const i = document.getElementById('input');
      i.value = ${JSON.stringify(text)};
      i.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('composer').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return true;
    })()`);
  };
  const snap = () => ev(`(() => {
    const bubbles = [...document.querySelectorAll('.msg')];
    const last = bubbles[bubbles.length - 1];
    return JSON.stringify({
      lastText: last ? (last.innerText || '').trim().slice(0, 200) : '',
      bubbles: bubbles.length,
      generating: !!(document.getElementById('composer') || {}).classList && document.getElementById('composer').classList.contains('gen'),
      stopVisible: !!(document.querySelector('.stop, #stopBtn')),
      prevHidden: (document.getElementById('termPrev') || { hidden: true }).hidden
    });
  })()`).then(JSON.parse);

  console.log('a stream that stalls after one sentence');
  let inj = await boot('stall-after-text');
  const t0 = Date.now();
  await ask('ازيك');
  let s = null, recoveredMs = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    s = await snap();
    if (s.lastText && /stopped arriving|وق\s*ف/.test(s.lastText) && !s.generating) { recoveredMs = Date.now() - t0; break; }
  }
  ok('the partial answer is kept on screen', !!s && s.lastText.includes('مرحبا'), `bubble: ${JSON.stringify(s && s.lastText.slice(0, 60))}`);
  ok('a line says the answer stopped arriving', !!s && /stopped arriving|وقف/.test(s.lastText), `bubble: ${JSON.stringify(s && s.lastText.slice(-90))}`);
  ok('the composer comes back', !!s && s.generating === false, `generating=${s && s.generating}`);
  ok('it recovered in seconds, not never', recoveredMs !== null && recoveredMs < 8000, `recovered after ${recoveredMs} ms`);
  ok('the empty preview pane is closed', !!s && s.prevHidden === true, `prevHidden=${s && s.prevHidden}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('a stream that stalls with nothing at all');
  inj = await boot('stall-silent');
  await ask('ازيك');
  let s2 = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    s2 = await snap();
    if (s2.lastText && !s2.generating && /stopped arriving|وقف/.test(s2.lastText)) break;
  }
  ok('the bubble carries an error sentence, not an empty bubble',
    !!s2 && s2.lastText.length > 20 && /stopped arriving|وقف/.test(s2.lastText), `bubble: ${JSON.stringify(s2 && s2.lastText.slice(0, 90))}`);
  ok('the composer comes back here too', !!s2 && s2.generating === false, `generating=${s2 && s2.generating}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('a stream that ends normally (the control)');
  inj = await boot('finish');
  await ask('ازيك');
  let s3 = null;
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 250));
    s3 = await snap();
    if (s3.lastText.includes('إزيك') && !s3.generating) break;
  }
  ok('a good answer is untouched and the watchdog does not fire',
    !!s3 && s3.lastText.includes('إزيك') && !/stopped arriving|وقف/.test(s3.lastText),
    `bubble: ${JSON.stringify(s3 && s3.lastText.slice(0, 70))}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('a slow start (2.5 s to the first token) must not be killed');
  inj = await boot('slow-start');
  const tSlow = Date.now();
  await ask('ازيك');
  let s5 = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    s5 = await snap();
    if (s5.lastText.includes('إزيك') && !s5.generating) break;
  }
  ok('a slow first token is waited out and the answer completes',
    !!s5 && s5.lastText.includes('إزيك') && !/stopped arriving|وقف/.test(s5.lastText),
    `bubble after ${Date.now() - tSlow} ms: ${JSON.stringify(s5 && s5.lastText.slice(0, 70))}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('a failed precache shows its warning instead of throwing');
  const before = exceptions.length;
  const warn = await ev(`(() => {
    try {
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'precache-failed', files: ['a.js'] } }));
    } catch (e) { return 'threw ' + e.message; }
    const el = document.getElementById('aboutCacheWarn');
    return el ? el.textContent : 'no warning element';
  })()`);
  ok('the warning text is written, with the count in it',
    typeof warn === 'string' && /1/.test(warn) && !/^threw/.test(warn) && warn !== 'no warning element',
    `about panel says: ${JSON.stringify(warn)}`);
  ok('no exception was thrown by the handler', exceptions.length === before,
    exceptions.length === before ? 'clean' : exceptions.slice(before).join(' | ').slice(0, 160));

  console.log('the same stall with the interface in Arabic');
  await ev(`(() => { try { localStorage.setItem('lucid.v1', JSON.stringify({ lang: 'ar-EG' })); } catch (e) {} return 1; })()`);
  inj = await boot('stall-after-text', 'ar-EG');
  await ask('ازيك');
  let s4 = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    s4 = await snap();
    if (s4.lastText && !s4.generating && /وقف/.test(s4.lastText)) break;
  }
  ok('an Arabic interface gets the Arabic sentence, not the English one',
    !!s4 && /وقف/.test(s4.lastText) && !/stopped arriving/.test(s4.lastText),
    `bubble: ${JSON.stringify(s4 && s4.lastText.slice(-90))}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  try { rmSync(join(profile, '..'), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
}
if (failed) { console.log(`${failed} stall check(s) failed`); process.exit(1); }
console.log('all stall checks passed');
