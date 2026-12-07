#!/usr/bin/env node
/* The language system, proved by loading the app in a language - not by the file existing.
 *
 * Three passes, each one a real page load with the language saved the way the app saves it:
 *   1. a language with an empty pack: the interface is English, html lang/dir name the language, and
 *      the stored language is still that language after the load (LUCID used to rewrite it to 'en').
 *   2. a language with one key filled in: that one string changes, every other string stays English.
 *      That is per-key fallback, which is what lets a language be filled in a few keys at a time.
 *   3. Arabic: dir is rtl and the interface is Arabic, not English.
 *
 * Usage: node tests/lucid-language-boot.mjs      (prints "not run" and exits 0 with no browser)
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = 'lucid-web';
const PORT = 8897;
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
if (!chromeBin) { console.log('not run: no chrome/chromium here, so the language boot test did not execute'); process.exit(0); }

await new Promise(r => server.listen(PORT, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-lang-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--disable-gpu',
  '--remote-debugging-port=9293', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9293/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9293/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  async function boot(lang, pack) {
    const injected = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try{
        localStorage.setItem('lucid.v1', JSON.stringify({ lang: ${JSON.stringify(lang)}, design2: 1, ballAnim: 1 }));
        ${pack ? `window.LUCIDTR = { ${JSON.stringify(lang)}: ${JSON.stringify(pack)} };` : ''}
      }catch(e){}`
    });
    await send('Page.navigate', { url: 'about:blank' });
    await new Promise(r => setTimeout(r, 100));
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await new Promise(r => setTimeout(r, 2200));
    const r = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `JSON.stringify({
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        stored: (JSON.parse(localStorage.getItem('lucid.v1')||'{}').lang) || null,
        h1: (document.getElementById('welcomeH1')||{}).textContent || '',
        placeholder: (document.getElementById('input')||{}).placeholder || '',
        sendLabel: (document.getElementById('send')||{}).getAttribute ? (document.getElementById('send').getAttribute('aria-label') || document.getElementById('send').title || '') : ''
      })`
    });
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injected.result.identifier });
    return JSON.parse(r.result.result.value);
  }

  const EN_H1 = "Hi, I'm Lucid";
  const EN_PH = 'Message Lucid…';

  const de = await boot('de', null);
  ok('a language with an empty pack renders English, key by key',
    de.lang === 'de' && de.dir === 'ltr' && de.h1 === EN_H1 && de.placeholder === EN_PH,
    `lang=${de.lang} dir=${de.dir} h1="${de.h1}" placeholder="${de.placeholder}"`);
  ok('the stored language survives the load', de.stored === 'de', `stored=${de.stored}`);

  const de2 = await boot('de', { [EN_H1]: 'Hallo, ich bin Lucid' });
  ok('one filled key changes one string and nothing else',
    de2.h1 === 'Hallo, ich bin Lucid' && de2.placeholder === EN_PH,
    `h1="${de2.h1}" placeholder="${de2.placeholder}"`);

  const ar = await boot('ar', null);
  ok('Arabic is right-to-left and not English',
    ar.lang === 'ar' && ar.dir === 'rtl' && ar.h1 !== EN_H1,
    `lang=${ar.lang} dir=${ar.dir} h1="${ar.h1}"`);

  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  try { rmSync(join(profile, '..'), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
}
if (failed) { console.log(`${failed} language boot check(s) failed`); process.exit(1); }
