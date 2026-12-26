// boxes.mjs <url> <cssW> <cssH> <route> [--pre expr] [--only a|b] [--shot path] [--dpr 2] [--noseed] [--clear]
//
// Dumps every visible interactive control on one route of the Al-Hayat room with its CSS box and its centre,
// so a harness that has no accessibility tree can still tap by measurement instead of by guess.
//
// The numbers are CSS pixels in the emulated viewport. `dx`/`dy` are the same centre in device pixels
// (CSS x dpr), which is what `adb shell input tap` takes. Run it at the frame's own size: a box measured at
// 360x800 is not the box at 393x851, and the two must not be mixed.
//
// It needs a browser listening on CDP_PORT (default 9222) and the app served over http; tools/android/boxes.sh
// starts both. The account is seeded unless --noseed, so the room opens without the entry form.
import http from 'node:http';
import fs from 'node:fs';

const PORT = process.env.CDP_PORT || 9222;
const [url, W, H, route, ...rest] = process.argv.slice(2);
const arg = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : null);
const SHOT = arg('--shot');
const ONLY = arg('--only') ? arg('--only').split('|') : null;
const PRE = arg('--pre');
const DPR = Number(arg('--dpr') || 2);
const NOSEED = rest.includes('--noseed');

if (!url || !W || !H || !route) {
  console.error('usage: boxes.mjs <url> <cssW> <cssH> <route> [--pre expr] [--only a|b] [--shot path] [--dpr 2]');
  process.exit(2);
}

const get = (p) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});
const v = await get('/json/version');
const ws = new WebSocket(v.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
await new Promise((r) => (ws.onopen = r));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: DPR, mobile: true, screenWidth: +W, screenHeight: +H });
await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const load = async (u) => {
  const done = new Promise((r) => { const on = (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Page.loadEventFired') { ws.removeEventListener('message', on); r(); } }; ws.addEventListener('message', on); });
  await S('Page.navigate', { url: u }); await done; await new Promise((r) => setTimeout(r, 600));
};
await load(url);
if (rest.includes('--clear')) {
  await S('Runtime.evaluate', { expression: `(async function(){localStorage.clear();if(window.caches){for(const k of await caches.keys())await caches.delete(k);}if(navigator.serviceWorker){for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();}return 1})()`, returnByValue: true, awaitPromise: true });
  await load(url);
}
if (!NOSEED) {
  await S('Runtime.evaluate', { expression: `(function(){localStorage.setItem('ah.name','قياس');localStorage.setItem('ah.pending',JSON.stringify({name:'قياس',pin:'1234'}));localStorage.setItem('ah.permsAsked','true');return 1})()`, returnByValue: true });
  await load(url);
}

// SELECTORS: every control the frame lane taps. The three row marks are <b> with a data attribute and no role,
// so a button/a/[role=button] sweep misses two of the three - which is how a harness ends up tapping the row
// instead of the pencil.
const SEL = 'button,a,[role=button],input,textarea,[data-go],[data-lib],[data-wsnew],[data-ws],' +
            '[data-wsshare],[data-wsrename],[data-wsdel],[data-wstab],[data-wsfiles],[data-wskeys],[data-wsopen]';

const out = await S('Runtime.evaluate', { expression: `(async function(){
  const sleep = ms => new Promise(r=>setTimeout(r,ms));
  go(${JSON.stringify(route)}); await sleep(1400);
  ${PRE ? `try { ${PRE} ; await sleep(900); } catch (e) { return {preError: String(e)}; }` : ''}
  const seen = [];
  document.querySelectorAll(${JSON.stringify(SEL)}).forEach(e => {
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 8 || r.height < 8) return;
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
    if (r.bottom < 0 || r.top > innerHeight + 2000) return;
    const t = ((e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('title') || e.placeholder || '') + '').trim().replace(/\\s+/g,' ');
    if (!t) return;
    seen.push({t: t.slice(0,40), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
               cx: Math.round(r.left + r.width/2), cy: Math.round(r.top + r.height/2),
               tag: e.tagName.toLowerCase(), id: e.id || null,
               hook: (e.dataset && Object.keys(e.dataset).length ? 'data-' + Object.keys(e.dataset)[0] : (e.className && e.className.toString ? '.' + e.className.toString().split(' ')[0] : null)),
               off: Math.round(r.top) > innerHeight});
  });
  /* THE CONTAINERS A TAP HAS TO BE AIMED INSIDE. A control's own box says nothing about which panel it belongs
     to, and the files column, the capture card and the camera sheet are the panels the six behaviours live in. */
  const REG = ['#wsTabs', '.ws-tabrow', '.ws-tree', '.ws-list', '.ws-col-f', '.card.share', '.share-row',
               '#picCard', '.picbtns', '.modal', '.modal-in', '.modal-row', '.bottom', '.nav'];
  const regions = [];
  for (const sel of REG) {
    for (const e of document.querySelectorAll(sel)) {
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      if (r.width < 8 || r.height < 8 || cs.display === 'none' || cs.visibility === 'hidden') continue;
      regions.push({sel, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)});
    }
  }
  return {route: ${JSON.stringify(route)}, viewport: [innerWidth, innerHeight], count: seen.length, controls: seen, regions};
})()`, returnByValue: true, awaitPromise: true });

let res = out.result.value;
if (!res) { console.error('the page returned nothing'); process.exit(1); }
if (ONLY && res.controls) res.controls = res.controls.filter((c) => ONLY.some((o) => c.t.includes(o) || (c.id || '').includes(o)));
if (res.controls) for (const c of res.controls) { c.dx = Math.round(c.cx * DPR); c.dy = Math.round(c.cy * DPR); }
if (res.regions) for (const r of res.regions) { r.dx = Math.round((r.x + r.w / 2) * DPR); r.dy = Math.round((r.y + r.h / 2) * DPR); }
res.dpr = DPR;
console.log(JSON.stringify(res, null, 1));
if (SHOT) { const s = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(SHOT, Buffer.from(s.data, 'base64')); console.log('SHOT ' + SHOT); }
await send('Target.closeTarget', { targetId }); ws.close(); process.exit(0);
