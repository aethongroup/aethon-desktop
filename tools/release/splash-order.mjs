/* Cold-load order test: does the opening screen exist in the first painted frame?
 *
 * A screenshot taken after load cannot answer this. This throttles the network, records the page frame by
 * frame from navigation start, and also records, on every animation frame, whether a full-viewport opening
 * screen is in the document and whether the app's own top bar is drawn. The assertion is about order, not
 * speed: the first painted frame must already carry the opening screen, and the screen must never appear
 * after having been absent - which is exactly what "the interface flashes, then the animation covers it"
 * looks like from inside the page.
 */
import puppeteer from 'puppeteer';
import fs from 'node:fs';

const URL_ARG = process.argv[2] || 'https://prism-axd.pages.dev/';
const W = Number(process.argv[3] || 390);
const H = Number(process.argv[4] || 844);
const OUT = process.argv[5] || 'frames';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', `--window-size=${W},${H}`],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
const cdp = await page.createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Network.emulateNetworkConditions', {
  offline: false, latency: 400, downloadThroughput: (250 * 1024) / 8, uploadThroughput: (120 * 1024) / 8,
});
await cdp.send('Page.enable');
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });

const frames = [];
let n = 0;
cdp.on('Page.screencastFrame', async (f) => {
  const file = `${OUT}/frame-${String(n++).padStart(4, '0')}.jpg`;
  fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
  frames.push({ file, t: f.metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {}
});

await page.evaluateOnNewDocument(() => {
  window.__order = { changes: [], start: Math.round(performance.now()) };
  const covers = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9;
  };
  const tick = () => {
    const cover = covers(document.getElementById('prismOpenBoot')) || covers(document.getElementById('prismOpen'));
    const top = document.getElementById('topbar');
    const app = !!(top && top.getBoundingClientRect().height > 0);
    const rec = window.__order.changes;
    const key = (cover ? '1' : '0') + (app ? '1' : '0');
    if (!rec.length || rec[rec.length - 1].key !== key) {
      rec.push({ t: Math.round(performance.now()), key, cover, app });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

/* The browser paints its own canvas before it has any of the document, and that frame is not ours to control.
   Record when the main frame committed, so the frame check starts there rather than at the browser's canvas. */
let navCommittedEpoch = 0;
cdp.on('Page.frameNavigated', (e) => { if (!e.frame.parentId) navCommittedEpoch = Date.now() / 1000; });

const t0 = Date.now();
await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 120000 });
await new Promise((r) => setTimeout(r, 9000));
const order = await page.evaluate(() => window.__order);
const openState = await page.evaluate(() => window.__prismOpen || null);
try { await cdp.send('Page.stopScreencast'); } catch (e) {}
fs.writeFileSync(`${OUT}/order.json`, JSON.stringify({ frames, order, openState, navCommittedEpoch, elapsed: Date.now() - t0 }, null, 1));
console.log('overlay state: ' + JSON.stringify(openState));
await browser.close();

const bad = [];
const ch = order.changes || [];
console.log(`recorded ${frames.length} screencast frames, ${ch.length} state changes in ${Date.now() - t0}ms`);
for (const c of ch) console.log(`  t=${c.t}ms cover=${c.cover} app=${c.app}`);

if (!ch.length) bad.push('the page never painted a frame');
else {
  if (!ch[0].cover) bad.push(`the first painted frame had no opening screen (t=${ch[0].t}ms, app drawn=${ch[0].app})`);
  for (let i = 1; i < ch.length; i++) {
    if (!ch[i - 1].cover && ch[i].cover) {
      bad.push(`the opening screen appeared after the page had already painted without it (t=${ch[i].t}ms)`);
      break;
    }
  }
  if (!ch.some((c) => c.cover)) bad.push('no frame ever carried a full-viewport opening screen');
}
if (frames.length < 5) bad.push(`only ${frames.length} screencast frames, too few to call it`);

if (bad.length) {
  console.log('VERDICT FAIL [opening screen first]');
  for (const b of bad) console.log('  - ' + b);
  process.exit(1);
}
console.log('VERDICT PASS [opening screen first]: the opening screen is in the first painted frame, and it never arrives after the interface was already on screen');
