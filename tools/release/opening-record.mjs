/* Record the launch as it actually happens: the cover he chose, then the boot state, then the interface.
 *
 * The order and the durations are measured, not asserted: a script installed before the document is parsed
 * timestamps the cover, the boot layer and the moment each leaves, and the clip is captured at 20 ms a frame so
 * a state that lasts a few hundred milliseconds still has frames in it.
 *
 * usage: node opening-record.mjs <outDir> [lang]
 */
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = process.argv[2] || '/tmp/opening';
const LANG = process.argv[3] || 'en';
const PORT = process.env.CDP_PORT || 9241;
const APP = process.env.APP_URL || 'http://127.0.0.1:8141/index.html';
const STEP = Number(process.env.STEP_MS || 20);
const TOTAL = Number(process.env.TOTAL_MS || 3200);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(x => x.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
let id = 0; const w = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise(r => w.set(i, r)); };
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Page.enable'); await send('Runtime.enable');
/* One device pixel per CSS pixel: a screenshot at 2x costs about a tenth of a second, and a launch state that
   lasts 600 ms needs more frames than that allows. */
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
/* Timestamps for every state of the launch, written before any page script runs. */
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__launch = { at: Date.now(), events: [] };
    (function(){
      var L = window.__launch;
      function mark(k, extra) { L.events.push({ k: k, t: Math.round(performance.now()), extra: extra || null }); }
      function watch() {
        if (!document.documentElement) { return setTimeout(watch, 1); }
        mark('documentElement');
        var obs = new MutationObserver(function () {
          var cover = document.getElementById('lucidopen-pre');
          var boot = document.getElementById('lucidBoot');
          var msgs = document.getElementById('messages');
          var seen = L.events.map(function (e) { return e.k; });
          if (cover && seen.indexOf('cover-painted') < 0) mark('cover-painted');
          if (!cover && seen.indexOf('cover-painted') >= 0 && seen.indexOf('cover-gone') < 0) mark('cover-gone');
          if (boot && seen.indexOf('boot-painted') < 0) mark('boot-painted');
          if (!boot && seen.indexOf('boot-painted') >= 0 && seen.indexOf('boot-gone') < 0) mark('boot-gone');
          if (msgs && seen.indexOf('interface-painted') < 0) mark('interface-painted');
          var ready = document.documentElement.getAttribute('data-lucid-ready');
          if (ready && seen.indexOf('ready-attr') < 0) mark('ready-attr', ready);
        });
        obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
        mark('observer-installed');
      }
      watch();
    })();
  `,
});
/* A screencast, not a screenshot loop: a launch state that lasts 600 ms needs the frames the compositor
   actually produced. Each frame is acknowledged, or the stream stops after one. */
const dir = `${OUT}/${LANG}`;
mkdirSync(dir, { recursive: true });
let n = 0;
const stamps = [];
const frames = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data));
  if (m.method === 'Page.screencastFrame') {
    frames.push({ data: m.params.data, ts: m.params.metadata && m.params.metadata.timestamp });
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
  }
});
/* The boot state exists for the gap between the cover lifting and the app being ready, and on a local server
   that gap is negative - the state never shows at all. A slow CPU is the honest way to see the state a phone
   sees: nothing in the app changes, only the machine it runs on. */
if (process.env.CPURATE && process.env.CPURATE !== '1') {
  await send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPURATE) });
}
await send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
await send('Page.navigate', { url: APP + '?lang=' + LANG });
const t0 = Date.now();
/* The update prompt appears asynchronously and must not be in the clip: hidden repeatedly, because the
   first attempt hid it once and a frame at 1.3s still carried it. */
for (const at of [400, 800, 1200, 1600, 2000, 2400, 2800, 3400, 4000, 4600, 5200, 5800, 6400, 7000]) {
  await sleep(Math.max(0, at - (Date.now() - t0)));
  await ev("(() => { [...document.querySelectorAll('button')].forEach(b => { if (/^(Refresh|Update)$/.test((b.textContent || '').trim())) { const c = b.closest('[id],section,div'); if (c) c.style.display = 'none'; } }); return true; })()").catch(() => {});
}
await sleep(Math.max(0, TOTAL - (Date.now() - t0)));
await send('Page.stopScreencast').catch(() => {});
for (const f of frames) {
  writeFileSync(`${dir}/f${String(n).padStart(3, '0')}.png`, Buffer.from(f.data, 'base64'));
  stamps.push(f.ts ? Math.round((f.ts - frames[0].ts) * 1000) : null);
  n++;
}
console.log('frames=' + stamps.length + ' first=' + JSON.stringify(stamps.slice(0, 6)) + ' last=' + stamps.slice(-3).join(',') + ' span=' + (stamps[stamps.length - 1] - stamps[0]));
const launch = await ev("window.__launch ? { events: window.__launch.events, ready: document.documentElement.getAttribute('data-lucid-ready'), overlay: window.__lucidOverlay || null } : null").catch(() => null);
console.log(JSON.stringify({ lang: LANG, frames: n, dir, launch }, null, 1));
ws.close();
