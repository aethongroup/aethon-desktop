/* One Shift, four frames: the real app served from disk, at 390x844, dark and light, English and Arabic,
 * with the composer empty and then typed. Local only - no deployed URL is read. */
import { writeFileSync } from 'node:fs';
const PORT = process.env.CDP_PORT || 9226;
const APP = process.env.APP_URL || 'http://127.0.0.1:8126/index.html';
const OUT = process.env.OUT_DIR || '/tmp/oneshift';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0; const waiting = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => waiting.set(mid, r)); };
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result && r.result.result ? r.result.result.value : undefined;
};

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const ready = async () => { for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('.composer') && !!document.querySelector('.welcome')")) return; await sleep(200); } };
const shoot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, 'base64'));
  console.log('wrote', `${OUT}/${name}.png`);
};

for (const theme of ['dark', 'light']) {
  for (const lang of ['en', 'ar']) {
    /* The language comes from the app's own URL parameter (?lang=), which is the route it documents for
       opening LUCID in another language. Writing the stored settings by hand did not take: the frames came
       out RTL with English strings, which is worse than an English frame because it looks finished. */
    await send('Page.navigate', { url: `${APP}?lang=${lang}` });
    await ready();
    await sleep(400);
    const orb = process.env.ORB || '150px';
    await ev(`(() => { const h = document.documentElement; h.dataset.look = 'oneshift'; h.dataset.theme = '${theme}'; h.style.setProperty('--os-orb', '${orb}'); return true; })()`);
    /* The welcome pane scrolls itself; a capture has to start at its top or the sphere is photographed
       half above the fold, which is what the first three attempts did. */
    /* The app's update prompt is not part of the look and reads as a bug in a still: dismiss it. */
    /* The update prompt is not part of the look and reads as a bug in a still. It arrives asynchronously, so the
       sweep runs here and again immediately before each shot: removing it once left a frame with a "Refresh"
       bar across the bottom of the composer. */
    const clearOta = "(() => { let n = 0; const ids = ['#otacard', '.otacard', '#updateBar', '#otaCard']; for (const s of ids) document.querySelectorAll(s).forEach(e => { e.remove(); n++; }); [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const host = b.closest('section,aside,div[id],div[class*=ota],div[class*=update]'); if (host && host.parentNode) { host.remove(); n++; } } }); return n; })()";
    await ev(clearOta);
    await sleep(700);
    await ev("(() => { const w = document.querySelector('.welcome'); if (w) w.scrollTop = 0; return true; })()");
    await sleep(120);
    await ev(clearOta); await sleep(150);
    await shoot(`${theme}-${lang}-${orb.replace('px','')}-empty`);
    await ev(`(() => { const t = document.getElementById('input'); t.value = ${JSON.stringify(lang === 'ar' ? 'اشرح لي الذكاء الاصطناعي ببساطة' : 'Explain how a neural network learns')}; t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(500);
    await ev(clearOta); await sleep(150);
    await shoot(`${theme}-${lang}-${orb.replace('px','')}-typed`);
  }
}
const state = await ev(`(() => { const c = document.querySelector('.composer'); const sg = document.querySelector('.send-group'); const call = document.getElementById('micBtn'); const snd = document.getElementById('sendBtn'); const cs = getComputedStyle(call), ss = getComputedStyle(snd), gs = getComputedStyle(sg); return JSON.stringify({ look: document.documentElement.dataset.look, theme: document.documentElement.dataset.theme, dir: document.documentElement.dir, hasText: c.classList.contains('has-text'), groupW: gs.width, callVis: cs.visibility, sendVis: ss.visibility, callX: call.getBoundingClientRect().x, sendX: snd.getBoundingClientRect().x, orb: (() => { const o = document.querySelector('.orb-hero'); const r = o.getBoundingClientRect(); return { w: r.width, h: r.height }; })() }); })()`);
console.log('measured:', state);
ws.close();
process.exit(0);
