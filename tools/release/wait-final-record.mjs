/* Record the waiting state he picked (8: one bright dot travelling an arc across three faint ones) as it ships -
 * with no data-dots attribute, because the default must be the chosen motion.
 *
 * The clip is the app's own waiting state: the provider is planted to never answer, so nothing else happens for
 * the whole recording. For each language the harness also measures, not asserts:
 *   - the arc dot's own transform over time, so the mirroring in Arabic is a number and not a claim
 *   - the answer element's rect before and after the first token replaces the line
 *
 * usage: node wait-final-record.mjs <outDir> [theme]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/waitfinal';
const THEME = process.argv[3] || 'dark';
const PORT = process.env.CDP_PORT || 9240;
const APP = process.env.APP_URL || 'http://127.0.0.1:8140/index.html';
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
    delete h.dataset.dots; delete h.dataset.waitanim;   /* the shipped default, with nothing telling it what to draw */
    const hide = () => [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } });
    hide(); setTimeout(hide, 500); setTimeout(hide, 1200);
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
for (const lang of String(process.env.LANGS || 'en,ar').split(',')) {
  await open(lang, lang === 'ar' ? 'AR' : '8');
  const dir = `${OUT}/${lang}`;
  mkdirSync(dir, { recursive: true });
  n = 0;
  const state = await ev(`(() => {
    const w = document.querySelector('#messages .waitword');
    const d = w.querySelector('.wdots');
    const dr = d.getBoundingClientRect(), lr = w.querySelector('.wlabel').getBoundingClientRect();
    const arc = getComputedStyle(d, '::after');
    return { dir: document.documentElement.dir, attr: document.documentElement.dataset.dots || null,
             dotsLeft: Math.round(dr.left), labelLeft: Math.round(lr.left), label: w.querySelector('.wlabel').textContent,
             arcAnimation: arc.animationName, arcInsetStart: arc.insetInlineStart || arc.left, flip: getComputedStyle(w).getPropertyValue('--flip').trim() };
  })()`);
  /* The arc dot's own position over one cycle: a matrix's tx is where the travelling dot is. */
  const arc = [];
  for (let i = 0; i < 10; i++) {
    const tx = await ev(`(() => { const d = document.querySelector('#messages .waitword .wdots'); const m = getComputedStyle(d, '::after').transform; if (!m || m === 'none') return null; const p = m.match(/matrix\\(([^)]+)\\)/); return p ? Math.round(parseFloat(p[1].split(',')[4]) * 10) / 10 : null; })()`);
    arc.push(tx);
    await sleep(150);
  }
  const before = await ev(`(() => { const md = document.querySelector('#messages .waitword').parentElement; const r = md.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height) }; })()`);
  for (let ms = 0; ms < TOTAL; ms += STEP) { await shot(dir); await sleep(STEP); }
  const after = await ev(`(() => {
    const w = document.querySelector('#messages .waitword');
    const md = w.parentElement;
    const tok = document.createElement('span');
    tok.textContent = ${lang === 'ar' ? JSON.stringify('الفكرة في سطر: ') : JSON.stringify('In one line: ')};
    md.replaceChild(tok, w);
    const r = md.getBoundingClientRect();
    return { top: Math.round(r.top), left: Math.round(r.left), h: Math.round(r.height) };
  })()`);
  for (let ms = 0; ms < 600; ms += STEP) { await shot(dir); await sleep(STEP); }
  report.push({ lang, dir, frames: n, state, arcTx: arc, arcTxRange: [Math.min(...arc.filter(x => x !== null)), Math.max(...arc.filter(x => x !== null))], before, after, shiftTop: after.top - before.top, shiftLeft: after.left - before.left });
}
console.log(JSON.stringify(report, null, 1));
ws.close();
