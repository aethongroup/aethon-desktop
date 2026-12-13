/* The composer's one plus: empty, and opened, in dark and light. Real app, served from disk, 390x844. */
import { writeFileSync } from 'node:fs';
const PORT = process.env.CDP_PORT || 9228;
const APP = process.env.APP_URL || 'http://127.0.0.1:8128/index.html';
const OUT = process.env.OUT_DIR || '/tmp/plus';
const ORB = process.env.ORB || '150px';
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
/* The update prompt is the app's own card and must never be in a still: it tells a person the app they are
   looking at is out of date. It is re-checked before every capture because it appears asynchronously, and the
   service worker is unregistered so it cannot come back mid-capture. */
const clean = async () => {
  await ev("(() => { try { navigator.serviceWorker && navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); } catch (e) {} return true; })()");
  await ev("(() => { let n = 0; [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const card = b.closest('[id],section,div'); if (card) { card.style.display = 'none'; n++; } } }); return n; })()");
  await sleep(250);
};
const shoot = async (n) => { await clean(); const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${n}.png`, Buffer.from(s.result.data, 'base64')); console.log('wrote', `${OUT}/${n}.png`); };
for (const theme of ['dark', 'light']) {
  await send('Page.navigate', { url: APP + '?lang=en' });
  for (let i = 0; i < 60; i++) { if (await ev("!!document.getElementById('plusBtn')")) break; await sleep(200); }
  await ev(`(() => { const h = document.documentElement; h.dataset.look = 'oneshift'; h.dataset.theme = '${theme}'; h.style.setProperty('--os-orb', '${ORB}'); /* The update prompt is the app's own card, not part of this design, and in a still it reads as a bug.
       It is removed by matching the card that carries the Refresh button. */
      [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const card = b.closest('[id],section,div'); if (card) card.style.display = 'none'; } }); const w2 = document.querySelector('.welcome'); if (w2) w2.scrollTop = 0; return true; })()`);
  await sleep(600);
  await shoot(`${theme}-empty`);
  await ev("document.getElementById('plusBtn').click(); true");
  await sleep(350);
  await shoot(`${theme}-open`);
  const info = await ev("JSON.stringify({ open: !document.getElementById('plusMenu').hidden, items: [...document.querySelectorAll('.plus-item span')].map(n=>n.textContent), hiddenLeft: ['#webChip','#attachBtn','.nb-open'].map(s=>{const e=document.querySelector(s);return e?getComputedStyle(e).opacity:'absent';}) })");
  console.log(theme, info);
}
ws.close(); process.exit(0);
