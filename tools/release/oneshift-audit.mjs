/* What the welcome screen actually shows in a given language: every visible button's text and box, and whether
 * the status pills are in the layout. Printed, not asserted - the point is to be able to answer "is there an
 * English word in the Arabic header" with the page's own answer instead of a look at a picture. */
const PORT = process.env.CDP_PORT || 9227;
const APP = process.env.APP_URL || 'http://127.0.0.1:8127/index.html';
const LANGS = String(process.env.LANGS || 'en,ar').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => waiting.set(mid, r)); };
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
for (const lang of LANGS) {
  await send('Page.navigate', { url: `${APP}?lang=${lang}` });
  for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('.composer') && !!document.querySelector('.welcome')")) break; await sleep(200); }
  await ev("(() => { const h = document.documentElement; h.dataset.look = 'oneshift'; h.dataset.theme = 'dark'; h.style.setProperty('--os-orb','206px'); return true; })()");
  await sleep(500);
  const out = await ev(`(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const buttons = [...document.querySelectorAll('button')].filter(vis).map(b => ({ t: (b.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40), x: Math.round(b.getBoundingClientRect().left), y: Math.round(b.getBoundingClientRect().top) }));
    const hs = document.getElementById('heroState');
    return { lang: document.documentElement.lang, dir: document.documentElement.dir, buttons,
             heroStateVisible: hs ? vis(hs) : null,
             latinInHeader: buttons.filter(b => /Sign in|Online|Refresh|Update/i.test(b.t)) };
  })()`);
  console.log(JSON.stringify(out, null, 1));
}
ws.close();
