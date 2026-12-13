/* Record the eight dot motions as 3-second seamless loops, each with the honest step name beside it.
 *
 * The provider is planted to never answer, so the whole clip is the app's own waiting state. The dots and the
 * label are drawn by the app's CSS/JS, not by this harness; the harness only picks the variant and shoots.
 * After the eight, one Arabic clip shows the same line mirrored, because the label's side changes with direction.
 *
 * usage: node dots-record.mjs <outDir> [theme]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/dots';
const THEME = process.argv[3] || 'dark';
const PORT = process.env.CDP_PORT || 9233;
const APP = process.env.APP_URL || 'http://127.0.0.1:8133/index.html';
const STEP = Number(process.env.STEP_MS || 50);
const TOTAL = Number(process.env.TOTAL_MS || 3000);
const VARIANTS = String(process.env.VARIANTS || '1,2,3,4,5,6,7,8').split(',').map(Number);
const DO_AR = process.env.DO_AR !== '0';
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

let n = 0;
const shot = async (dir) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (!s || !s.result || !s.result.data) return;
  writeFileSync(`${dir}/f${String(n).padStart(3, '0')}.png`, Buffer.from(s.result.data, 'base64'));
  n++;
};

async function open(lang, badge) {
  await send('Page.navigate', { url: APP + '?lang=' + lang });
  for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
  await ev("(() => { try { localStorage.clear(); } catch (e) {} return true; })()");
  await send('Page.reload', { ignoreCache: false });
  for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('composer')")) break; await sleep(200); }
  const sent = lang === 'ar' ? 'لخص لي الفكرة في سطر' : 'Summarise this in one line';
  await ev(`(() => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (url, opts) => {
      const u = String(url);
      if (u.includes('/api/chat')) return new Promise(() => {});   /* never answers: the wait is the whole clip */
      return realFetch(url, opts);
    };
    const h = document.documentElement;
    h.dataset.look = 'oneshift'; h.dataset.theme = '${THEME}'; h.style.setProperty('--os-orb', '150px');
    delete h.dataset.waitanim;
    const hide = () => [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } });
    hide(); setTimeout(hide, 700);
    const bd = document.createElement('div');
    bd.id = '__badge';
    bd.textContent = ${JSON.stringify(badge)};
    bd.style.cssText = 'position:fixed;top:10px;left:10px;z-index:999999;height:24px;min-width:24px;padding:0 8px;border-radius:8px;display:grid;place-items:center;font:700 12px/1 system-ui;color:#0B0A12;background:#EDEFF5';
    document.body.appendChild(bd);
    return true;
  })()`);
  await ev(`(() => { const i = document.getElementById('input'); i.value = ${JSON.stringify(sent)}; i.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('sendBtn'); if (b) b.click(); else document.getElementById('composer').requestSubmit(); return true; })()`);
  for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('#messages .waitword .wlabel')")) break; await sleep(100); }
  await sleep(200);
}

const report = [];
/* the eight motions, English label */
for (const v of VARIANTS) {
  /* A fresh page per variant: the app clears the wait on its own after a while, and a clip of a cleared bubble
     is a clip of nothing. Reloading also keeps each clip's thread empty, so the frame shows only this line. */
  await open('en', String(v));
  await ev(`(() => { document.documentElement.dataset.dots = '${v}'; const b = document.getElementById('__badge'); if (b) b.textContent = '${v}'; return true; })()`);
  await sleep(300);
  const dir = `${OUT}/${v}`;
  mkdirSync(dir, { recursive: true });
  n = 0;
  const line = await ev(`(() => { const w = document.querySelector('#messages .waitword'); if (!w) return null; const r = w.getBoundingClientRect(); return { top: Math.round(r.top), label: w.querySelector('.wlabel').textContent, dots: getComputedStyle(w.querySelector('.wdots i')).animationName, dir: document.documentElement.dir }; })()`);
  for (let ms = 0; ms < TOTAL; ms += STEP) { await shot(dir); await sleep(STEP); }
  report.push({ variant: v, dir, frames: n, line });
}
/* the token hand-off: does the line move when the first token lands in the same element? */
/* Measured on the answer's own element both times: comparing the waitword's rect with the container's would be
   two different boxes, and would report a shift that is only the waitword's inset. */
const before = await ev(`(() => { const md = document.querySelector('#messages .waitword').parentElement; const r = md.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height) }; })()`);
const after = await ev(`(() => {
  const w = document.querySelector('#messages .waitword');
  const md = w.parentElement;
  const tok = document.createElement('span');
  tok.textContent = 'In one line: ';
  md.replaceChild(tok, w);
  const r = md.getBoundingClientRect();
  return { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height) };
})()`);
report.push({ handoff: true, before, after, shiftTop: after.top - before.top, shiftLeft: after.left - before.left });

/* one Arabic clip: the same line mirrored */
if (DO_AR) {
await open('ar', 'AR');
await ev("(() => { document.documentElement.dataset.dots = '1'; return true; })()");
await sleep(300);
const dirAr = `${OUT}/ar`;
mkdirSync(dirAr, { recursive: true });
n = 0;
const lineAr = await ev(`(() => { const w = document.querySelector('#messages .waitword'); const d = w.querySelector('.wdots').getBoundingClientRect(); const l = w.querySelector('.wlabel').getBoundingClientRect(); return { dir: document.documentElement.dir, dotsLeft: Math.round(d.left), labelLeft: Math.round(l.left), label: w.querySelector('.wlabel').textContent }; })()`);
for (let ms = 0; ms < TOTAL; ms += STEP) { await shot(dirAr); await sleep(STEP); }
report.push({ variant: 'ar', dir: dirAr, frames: n, line: lineAr });
}
console.log(JSON.stringify(report, null, 1));
ws.close();
