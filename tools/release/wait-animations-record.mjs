/* Record the eight waiting animations as short looping clips.
 *
 * The provider is planted to never answer, so the waiting state is what runs for the whole clip - and the app's
 * own code draws it, not a mock. Each clip is 3 s at 390 wide with the number drawn on the frame, because eight
 * clips in one message with no number on them is eight clips nobody can name back.
 *
 * usage: node wait-animations-record.mjs <outDir> <n> [theme]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/waits';
const N = String(process.argv[3] || '1');
const THEME = process.argv[4] || 'dark';
const PORT = process.env.CDP_PORT || 9230;
const APP = process.env.APP_URL || 'http://127.0.0.1:8130/index.html';
const STEP = Number(process.env.STEP_MS || 50);
const TOTAL = Number(process.env.TOTAL_MS || 3000);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(x => x.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
let id = 0; const w = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise(r => w.set(i, r)); };
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: APP + '?lang=en' });
for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
/* A clean thread: the previous clip's chat is in storage and would appear above this one. */
await ev("(() => { try { localStorage.clear(); } catch (e) {} return true; })()");
await send('Page.reload', { ignoreCache: false });
for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
await ev(`(() => {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/api/chat')) return new Promise(() => {});   /* never answers: the wait is the whole clip */
    return realFetch(url, opts);
  };
  const h = document.documentElement;
  h.dataset.look = 'oneshift'; h.dataset.theme = '${THEME}'; h.style.setProperty('--os-orb', '150px');
  h.dataset.waitanim = '${N}';
  [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } });
  /* The number, drawn on the frame. */
  const badge = document.createElement('div');
  badge.textContent = '${N}';
  badge.style.cssText = 'position:fixed;top:10px;left:10px;z-index:999999;width:26px;height:26px;border-radius:9px;display:grid;place-items:center;font:700 14px/1 system-ui;color:#0B0A12;background:#EDEFF5';
  document.body.appendChild(badge);
  return true;
})()`);
/* Send the way a person does: type into the field, let the input event run, then press the send control. */
await ev("(() => { const i = document.getElementById('input'); i.value = 'Summarise this in one line'; i.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('sendBtn'); if (b) b.click(); else document.getElementById('composer').requestSubmit(); return true; })()");
for (let i = 0; i < 40; i++) { if (await ev("!!document.querySelector('#messages .waitword, #messages .md')")) break; await sleep(100); }
/* The update prompt appears asynchronously; it must not be in a clip. */
await ev("(() => { [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } }); return true; })()");
await sleep(200);
const dir = `${OUT}/${N}`;
mkdirSync(dir, { recursive: true });
let n = 0;
for (let ms = 0; ms < TOTAL; ms += STEP) {
  const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 390, height: 844, scale: 1 } });
  writeFileSync(`${dir}/f${String(n++).padStart(3, '0')}.png`, Buffer.from(s.result.data, 'base64'));
  await sleep(STEP);
}
const state = await ev("(() => { const w2 = document.querySelector('.waitword'); return JSON.stringify({ text: w2 ? w2.textContent : null, kind: w2 ? w2.dataset.wait : null }); })()");
console.log(JSON.stringify({ n: N, theme: THEME, frames: n, dir, state: JSON.parse(state || 'null') }));
ws.close(); process.exit(0);
