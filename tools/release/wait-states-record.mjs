/* The waiting states, recorded as motion.
 *
 * Stills cannot show a breathing word, so this drives the real app with a stubbed provider - a fetch that
 * answers /api/chat slowly with SSE deltas - and captures frames while the app's own waiting state renders.
 * Nothing about the UI is faked: the same functions that run on a real message run here, and only the network
 * is planted.
 *
 * usage: node wait-states-record.mjs <outDir> [--web]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/wait';
const WEB = process.argv.includes('--web');
const THEME = process.env.THEME || 'dark';
const PORT = process.env.CDP_PORT || 9229;
const APP = process.env.APP_URL || 'http://127.0.0.1:8129/index.html';
const FPS_MS = Number(process.env.STEP_MS || 70);
const TOTAL_MS = Number(process.env.TOTAL_MS || 2600);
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

/* Plant the network, not the interface: a search that takes 1.2 s when --web is used, and a provider whose
   first token lands at 1.6 s. Everything drawn between those moments is the app's own waiting state. */
await ev(`(() => {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/api/chat')) {
      const enc = new TextEncoder();
      let i = 0;
      const body = new ReadableStream({
        async start(c) {
          await new Promise(r => setTimeout(r, 1600));
          c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Here is the answer."}}]}\\n\\n'));
          c.enqueue(enc.encode('data: [DONE]\\n\\n'));
          c.close();
        }
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    if (u.includes('search')) {
      await new Promise(r => setTimeout(r, 1200));
      return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(url, opts);
  };
  const h = document.documentElement; h.dataset.look = 'oneshift'; h.dataset.theme = '${THEME}'; h.style.setProperty('--os-orb', '150px');
  [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } });
  return true;
})()`);
if (WEB) await ev("document.getElementById('webChip').click(); true");

/* Send a message through the real composer. */
await ev("(() => { const i = document.getElementById('input'); i.value = 'What changed in the news today?'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('composer').requestSubmit(); return true; })()");

const frames = [];
for (let ms = 0; ms < TOTAL_MS; ms += FPS_MS) {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  const n = String(frames.length).padStart(3, '0');
  writeFileSync(`${OUT}/f${n}.png`, Buffer.from(s.result.data, 'base64'));
  frames.push(n);
  await sleep(FPS_MS);
}
const state = await ev("(() => { const w2 = document.querySelector('.waitword'); const md = document.querySelector('#messages .md'); return JSON.stringify({ wait: w2 ? w2.textContent : null, kind: w2 ? w2.dataset.wait : null, md: md ? md.textContent.slice(0,60) : null }); })()");
console.log(JSON.stringify({ theme: THEME, web: WEB, frames: frames.length, out: OUT, final: JSON.parse(state || 'null') }));
ws.close(); process.exit(0);
