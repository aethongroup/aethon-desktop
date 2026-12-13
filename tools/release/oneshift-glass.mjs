/* Look 10's glass, measured at two widths: a still at each, and the computed values that decide whether the glass
 * reads as glass or as a flat translucent panel - backdrop blur, the panel's own background, the lit edge, and the
 * shadow that lifts it. Printed because "it looks like glass" is not a measurement.
 *
 * usage: node oneshift-glass.mjs <outDir> <width> [theme] [lang]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/glass';
const W = Number(process.argv[3] || 390);
const THEME = process.argv[4] || 'dark';
const LANG = process.argv[5] || 'en';
const LOOK = process.env.LOOK || 'oneshift';
const H = W >= 900 ? 900 : 844;
const PORT = process.env.CDP_PORT || 9228;
const APP = process.env.APP_URL || 'http://127.0.0.1:8128/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const list = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => waiting.set(mid, r)); };
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: W < 900 });
/* The theme is set before the shot as well as after, so a light frame is light from its first paint. */
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: THEME === 'light' ? 'light' : 'dark' }] });
await send('Page.navigate', { url: `${APP}?lang=${LANG}` });
for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('.composer') && !!document.querySelector('.welcome')")) break; await sleep(200); }
await ev(`(() => { const h = document.documentElement; h.dataset.look = '${LOOK}'; h.dataset.theme = '${THEME}'; h.style.setProperty('--os-orb','206px'); return true; })()`);
/* The saved theme wins over the attribute on the next render, so the stored choice is cleared first: without this
   a light frame came out dark at 1280 and only the computed fill said so. */
await ev("(() => { try { localStorage.removeItem('lucid.v1'); } catch (e) {} return true; })()");
await ev(`(() => { document.documentElement.dataset.theme = '${THEME}'; return true; })()`);
/* The opening state holds for 380ms after the app is ready and fades over the interface: a still taken before it
   leaves photographs the opening screen, not the look. */
for (let i = 0; i < 40; i++) { if (!(await ev("!!document.getElementById('lucidBoot')"))) break; await sleep(100); }
await sleep(400);
/* The update prompt is not part of the look. */
await ev("(() => { let n=0; for (const s of ['#otacard','.otacard','#updateBar','#otaCard']) document.querySelectorAll(s).forEach(e=>{e.remove();n++;}); [...document.querySelectorAll('button')].forEach(b=>{ if(/^(Refresh|Update)$/.test((b.textContent||'').trim())){ const h=b.closest('section,aside,div[id]'); if(h&&h.parentNode){h.remove();n++;} } }); return n; })()");
await sleep(300);
const glass = await ev(`(() => {
  const pick = (sel) => {
    const e = document.querySelector(sel); if (!e) return null;
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return { sel, w: Math.round(r.width), h: Math.round(r.height),
      backdrop: s.backdropFilter || s.webkitBackdropFilter || 'none',
      background: s.backgroundColor, border: s.borderTopColor + ' ' + s.borderTopWidth,
      radius: s.borderTopLeftRadius, shadow: s.boxShadow === 'none' ? 'none' : s.boxShadow.slice(0, 90) };
  };
  /* What sits behind each pane decides whether a blur can be seen at all: a pane over flat colour looks flat. */
  const behind = (sel) => {
    const e = document.querySelector(sel); if (!e) return null;
    const r = e.getBoundingClientRect();
    const pts = [[r.left + 8, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2]];
    return pts.map(([x, y]) => {
      const st = document.elementFromPoint(x, y);
      const all = document.elementsFromPoint(x, y).map(n => n.className && String(n.className).split(' ')[0]).filter(Boolean);
      return { at: [Math.round(x), Math.round(y)], top: st ? (st.className || st.tagName) : null, stack: all.slice(0, 4) };
    });
  };
  return { width: innerWidth, panes: [pick('.topbar'), pick('.composer'), pick('.welcome .sug')], behindTopbar: behind('.topbar'), behindComposer: behind('.composer') };
})()`);
const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
const file = `${OUT}/look10-${W}-${THEME}-${LANG}.png`;
writeFileSync(file, Buffer.from(s.result.data, 'base64'));
console.log(JSON.stringify({ file, glass }, null, 1));
ws.close();
