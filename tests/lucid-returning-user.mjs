// Returning-user check: one persistent Chrome profile, two loads separated by a deploy.
// Answers what a user with the old build already cached gets on their next visit:
//   - which build the page says it is,
//   - which cache names exist (the old one should be gone, not merely bypassed),
//   - which build id is inside the CACHED index.html bytes, which is the part a label cannot fake.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
const get = u => new Promise((res, rej) => { http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL_ = process.argv[2];
const PROFILE = process.argv[3] || '/tmp/lucid-returning-profile';
fs.mkdirSync(PROFILE, { recursive: true });
const port = 9700 + Math.floor(Math.random() * 80);
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=390,844',
  '--remote-debugging-port=' + port, '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { await get('http://127.0.0.1:' + port + '/json/version'); break; } catch (e) { await sleep(150); } }
const page = JSON.parse(await get('http://127.0.0.1:' + port + '/json/list')).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const r = JSON.parse(e.data); if (r.id && pending.has(r.id)) { pending.get(r.id)(r); pending.delete(r.id); } });
await new Promise(r => ws.addEventListener('open', r));
const send = (m, p = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setLocaleOverride', { locale: 'en-US' });
await send('Page.navigate', { url: URL_ });
await sleep(2500);
// second navigation, the returning user's own visit: nothing cleared, service worker allowed to serve
await send('Page.navigate', { url: URL_ });
await sleep(3500);
const r = await ev(`(async () => {
  const m = document.querySelector('meta[name=lucid-build]');
  const names = await caches.keys();
  const out = { domBuild: m ? m.content : null, cacheNames: names, cachedBuilds: {}, swController: !!(navigator.serviceWorker && navigator.serviceWorker.controller) };
  for (const n of names) {
    const c = await caches.open(n);
    for (const req of await c.keys()) {
      if (/index\\.html$|\\/$/.test(req.url)) {
        try { const t = await (await c.match(req)).text(); const b = t.match(/name="lucid-build" content="([^"]+)"/); out.cachedBuilds[n] = b ? b[1] : 'no build meta'; }
        catch (e) { out.cachedBuilds[n] = 'unreadable'; }
        break;
      }
    }
  }
  const body = document.body ? document.body.innerText : '';
  out.visibleHasBuild = body.includes(out.domBuild || '###');
  out.arChars = (body.match(/[\\u0600-\\u06FF]/g) || []).length;
  return JSON.stringify(out);
})()`);
console.log(r);
chrome.kill();
