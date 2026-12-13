/* The opening, back to back: the cover he chose, then the breathing orb state, then the interface.
 * Recorded from page load so the whole sequence is in one clip - stills cannot show a hand-off. */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/open';
const PORT = process.env.CDP_PORT || 9231;
const APP = process.env.APP_URL || 'http://127.0.0.1:8131/index.html';
const STEP = Number(process.env.STEP_MS || 60);
const TOTAL = Number(process.env.TOTAL_MS || 5200);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(x => x.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
let id = 0; const w = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise(r => w.set(i, r)); };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: APP + '?lang=en' });
/* A capture that races the navigation comes back with an error and no data; the first frames of an opening
   clip are the ones that matter, so wait for the commit rather than skipping them. */
await sleep(120);
let n = 0;
const marks = [];
for (let ms = 0; ms < TOTAL; ms += STEP) {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (!s || !s.result || !s.result.data) { await sleep(STEP); continue; }
  writeFileSync(`${OUT}/f${String(n).padStart(3, '0')}.png`, Buffer.from(s.result.data, 'base64'));
  n++;
  await sleep(STEP);
}
console.log(JSON.stringify({ frames: n, out: OUT }));
ws.close(); process.exit(0);
