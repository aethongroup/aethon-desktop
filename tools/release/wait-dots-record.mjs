/* Record the waiting line he specified: three moving dots, then the honest step name beside them.
 *
 * The provider is planted to never answer, so what the clip shows is the app's own waiting state for as long as
 * it runs. The last second plants the first token in the answer's own element, and the harness prints the line's
 * top before and after - the number that says whether the line shifted when the token landed.
 *
 * usage: node wait-dots-record.mjs <outDir> <lang:en|ar> [theme] [badge]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/waitdots';
const LANG = process.argv[3] || 'en';
const THEME = process.argv[4] || 'dark';
const BADGE = process.argv[5] || '9';
const PORT = process.env.CDP_PORT || 9232;
const APP = process.env.APP_URL || 'http://127.0.0.1:8132/index.html';
const STEP = Number(process.env.STEP_MS || 50);
const LOOP_MS = Number(process.env.LOOP_MS || 2600);
const TOKEN_MS = Number(process.env.TOKEN_MS || 1000);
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
await send('Page.navigate', { url: APP + '?lang=' + LANG });
for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
await ev("(() => { try { localStorage.clear(); } catch (e) {} return true; })()");
await send('Page.reload', { ignoreCache: false });
for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
const SENT = LANG === 'ar' ? 'لخص لي الفكرة في سطر' : 'Summarise this in one line';
await ev(`(() => {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/api/chat')) return new Promise(() => {});   /* never answers: the wait is the whole clip */
    return realFetch(url, opts);
  };
  const h = document.documentElement;
  h.dataset.look = 'oneshift'; h.dataset.theme = '${THEME}'; h.style.setProperty('--os-orb', '150px');
  delete h.dataset.waitanim;   /* the default line, not one of the eight directions */
  const hide = () => [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } });
  hide(); setTimeout(hide, 600);
  const badge = document.createElement('div');
  badge.textContent = '${BADGE} ${LANG.toUpperCase()}';
  badge.style.cssText = 'position:fixed;top:10px;left:10px;z-index:999999;height:24px;padding:0 8px;border-radius:8px;display:grid;place-items:center;font:700 12px/1 system-ui;color:#0B0A12;background:#EDEFF5';
  document.body.appendChild(badge);
  return true;
})()`);
await ev(`(() => { const i = document.getElementById('input'); i.value = ${JSON.stringify(SENT)}; i.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('sendBtn'); if (b) b.click(); else document.getElementById('composer').requestSubmit(); return true; })()`);
for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('#messages .waitword .wlabel')")) break; await sleep(100); }
await sleep(150);
const dir = `${OUT}/${LANG}`;
mkdirSync(dir, { recursive: true });
let n = 0;
const shot = async () => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (!s || !s.result || !s.result.data) return false;
  writeFileSync(`${dir}/f${String(n).padStart(3, '0')}.png`, Buffer.from(s.result.data, 'base64'));
  n++; return true;
};
const before = await ev(`(() => { const w = document.querySelector('#messages .waitword'); if (!w) return null; const r = w.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), label: w.querySelector('.wlabel') ? w.querySelector('.wlabel').textContent : '', dir: document.documentElement.dir }; })()`);
for (let ms = 0; ms < LOOP_MS; ms += STEP) { await shot(); await sleep(STEP); }
/* The first token, planted where the answer will be: the dots and the label are replaced by the words. */
const after = await ev(`(() => {
  const w = document.querySelector('#messages .waitword');
  if (!w) return null;
  const md = w.parentElement;
  const tok = document.createElement('span');
  tok.textContent = ${LANG === 'ar' ? JSON.stringify('الفكرة في سطر: ') : JSON.stringify('In one line: ')};
  md.replaceChild(tok, w);
  const r = md.getBoundingClientRect();
  return { top: Math.round(r.top), left: Math.round(r.left), dir: document.documentElement.dir };
})()`);
for (let ms = 0; ms < TOKEN_MS; ms += STEP) { await shot(); await sleep(STEP); }
console.log(JSON.stringify({ lang: LANG, frames: n, dir, waitLineBefore: before, answerLineAfter: after, shiftTop: (before && after) ? after.top - before.top : null }));
ws.close();
