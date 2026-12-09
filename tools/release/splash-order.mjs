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

/* Local by default. This gate asks about paint order inside a page, not about the edge: it used to load the
 * deployed site, and each of those loads runs the Pages Function once per asset against a shared free
 * allowance. Serving prism/desk-src/app from disk answers the same question; the CDP throttle applies to
 * the local connection too, so the cold load is still a cold load. Pass a URL to measure a deployed page on
 * purpose. */
const URL_ARG = process.argv[2] || 'http://127.0.0.1:8788/';
const W = Number(process.argv[3] || 390);
const H = Number(process.argv[4] || 844);
const OUT = process.argv[5] || 'frames';
fs.mkdirSync(OUT, { recursive: true });

// One counter, used by the real capture and by the planted control, so the control cannot drift from
// the thing it validates. A node counts as promoted when it is animating a filter, a 3D matrix, an
// opacity, or carries will-change / perspective / transform-style - not when one CSS property is set.
const installPromotionCounter = () => {
  window.__promotionCount = (el) => {
    if (!el) return 0;
    let promoted = 0;
    for (const node of el.querySelectorAll('*')) {
      const cs = getComputedStyle(node);
      const tr = cs.transform || 'none';
      const mid = cs.opacity !== '' && Number(cs.opacity) > 0.001 && Number(cs.opacity) < 0.999;
      if ((cs.willChange && cs.willChange !== 'auto') || (cs.perspective && cs.perspective !== 'none') ||
          (cs.transformStyle && cs.transformStyle !== 'flat') || (cs.filter && cs.filter !== 'none') ||
          /matrix3d/.test(tr) || mid) promoted++;
    }
    return promoted;
  };
};

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', `--window-size=${W},${H}`],
});
const page = await browser.newPage();
await page.evaluateOnNewDocument(installPromotionCounter);
// The packaged app has no network, so the shared host script never arrives. Block it here and require
// the page to fill its own legal footer from the bundle: that is the state a user with no connection sees.
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  if (u.includes('datumhq.pages.dev')) { req.abort().catch(() => {}); } else { req.continue().catch(() => {}); }
});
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
  window.__order = { changes: [], samples: [], stage: [], start: Math.round(performance.now()), lastSample: 0, lastStage: 0 };
  // A layer sitting at full opacity over a painted app is a handover that never happened, and a box
  // size check cannot see it. Record what the layer actually is: full-viewport, opaque, on top, and
  // how many children the app root already has underneath it.
  const layerState = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      full: r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9,
      opaque: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05,
      opacity: Number(cs.opacity),
      z: cs.zIndex,
    };
  };
  const tick = () => {
    // Every layer that is actually covering the viewport, not one guessed id: the static boot layer
    // (#prismBoot, the mark of record) and the animated stage (#prismOpen) can both be up, and a probe
    // that looks at only one of them reports "no mark" while the other is carrying it.
    // Find covering layers by what they are, not by a guessed id: the overlay's id is 'prismopen'
    // (lowercase) and looking for 'prismOpen' silently found nothing for several runs.
    // A cover is full-viewport, opaque AND stacked above the app - the overlay sits at z-index
    // 2147483000. Without the z-index test the app's own full-viewport container reads as a cover and
    // the run fails with "the layer was still covering the app" while the app is simply on screen.
    const known = ['prismboot', 'prismopenboot', 'prismopen']
      .map((id) => document.getElementById(id)).filter(Boolean);
    const candidates = [...document.body.children].concat(known);
    const layers = candidates.filter((el) => {
      const st = layerState(el);
      const z = parseInt(getComputedStyle(el).zIndex, 10);
      return st && st.full && st.opaque && (known.includes(el) || (z >= 1000000));
    });
    const coverEl = layers[0] || null;
    const covering = layerState(coverEl);
    // Promoted descendants inside the cover are the SENTRIX failure: the compositor can paint the fill
    // without the mark while the main thread is busy. Count them, and count the mark separately so
    // "nothing is promoted" cannot be confused with "the mark is gone".
    let promoted = 0, marks = 0, staticMarks = 0;
    if (layers.length) {
      promoted = window.__promotionCount ? window.__promotionCount(layers[0]) : 0;
      // The question is not "is anything promoted" but "is there a mark that is NOT promoted". A mark
      // that is animated is a decoration; a cover whose only mark is animated can go blank under load.
      const stack = layers.flatMap((l) => [l, ...l.querySelectorAll('*')]);
      for (const el of stack) {
        const cs = getComputedStyle(el);
        const bi = cs.backgroundImage || '';
        if (!bi || bi === 'none') continue;
        marks++;
        const tr = cs.transform || 'none';
        const animating = (cs.willChange && cs.willChange !== 'auto') || (cs.filter && cs.filter !== 'none') ||
          /matrix3d/.test(tr) || (cs.opacity !== '' && Number(cs.opacity) > 0.001 && Number(cs.opacity) < 0.999);
        if (!animating) staticMarks++;
      }
    }
    const cover = !!covering;
    const top = document.getElementById('topbar');
    const app = !!(top && top.getBoundingClientRect().height > 0);
    const kids = (document.getElementById('app') || document.body).children.length;
    const rec = window.__order.changes;
    const key = (cover ? '1' : '0') + (app ? '1' : '0');
    const now = Math.round(performance.now());
    if (now - window.__order.lastSample >= 250) {
      window.__order.lastSample = now;
      window.__order.samples.push({ t: now, cover, app, promoted, marks, staticMarks, kids });
    }
    // The animated stage is built late and lives briefly, so a 250 ms cadence misses it. While it is in
    // the document, sample every 100 ms: that window is when its tiles are at their peak.
    const stageUp = [...document.body.children].some((el) => {
      const st = layerState(el);
      return st && st.full && st.opaque && parseInt(getComputedStyle(el).zIndex, 10) >= 1000000 && el.id !== 'prismboot';
    });
    if (stageUp && now - window.__order.lastStage >= 100) {
      window.__order.lastStage = now;
      window.__order.stage.push({ t: now, cover, app, promoted, marks, staticMarks, kids });
    }
    if (!rec.length || rec[rec.length - 1].key !== key) {
      rec.push({ t: Math.round(performance.now()), key, cover, app, opacity: covering ? covering.opacity : null, z: covering ? covering.z : null, kids, promoted, marks, staticMarks });
    } else {
      rec[rec.length - 1].kids = kids;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

/* The browser paints its own canvas before it has any of the document, and that frame is not ours to control.
   Record when the main frame committed, so the frame check starts there rather than at the browser's canvas. */
let navCommittedEpoch = 0;
cdp.on('Page.frameNavigated', (e) => { if (!e.frame.parentId) navCommittedEpoch = Date.now() / 1000; });

// The planted control: an animated filter on a child must read at least 1. A probe that cannot see
// this cannot certify a zero on the product either.
const ctl = await browser.newPage();
await ctl.setContent('<style>@keyframes pl{from{filter:brightness(1)}to{filter:brightness(2)}}</style><div id="c" style="position:fixed;inset:0;background:#000"><div style="width:20px;height:20px;background:#f00;animation:pl 1s linear infinite"></div></div>');
// install in the page that is already there: setContent does not create a fresh document the way a
// navigation does, so evaluateOnNewDocument never fired and the control read "not a function"
await ctl.evaluate(installPromotionCounter);
await new Promise((r) => setTimeout(r, 400));
const ctlCount = await ctl.evaluate(() => window.__promotionCount(document.getElementById('c')));
await ctl.close();
console.log('planted control (animated filter on a child): promotedInside=' + ctlCount);
if (!(ctlCount >= 1)) {
  console.error('FAIL: the promotion counter cannot see an animated filter, so a zero on the product means nothing');
  process.exit(1);
}

const t0 = Date.now();
await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 120000 });
// The overlay is created around 11 s on a throttled cold load, so a 9 s window ended before it existed
// and every "stage" sample was empty. Capture past its creation so the animated layers are measured.
await new Promise((r) => setTimeout(r, 15000));
// The subject check: the capture is only evidence if the page in front is the product. Assert the
// title, the host and a known element, and fail rather than write frames of something else.
const subject = await page.evaluate(() => ({
  title: document.title, href: location.href, host: location.host,
  topbar: !!document.getElementById('topbar'), app: !!document.getElementById('app'),
  legal: ((document.querySelector('[data-datum-legal]') || {}).textContent || '').trim(),
}));
console.log('subject ' + JSON.stringify(subject));
const wantHost = new URL(URL_ARG).host;
if (!subject.legal) {
  console.error('VERDICT FAIL [footer-empty]: with the host script blocked the legal footer is empty, so the packaged app shows no footer at all');
  process.exit(1);
}
/* Non-empty is not the whole claim. The footer must show the app's own string for the current language,
 * not the raw identifier and not some other sentence that happens to be there, so compare it against the
 * page's own resolver. A page where T() is gone reads as a FAIL here rather than as an empty-but-quiet pass. */
const legalWant = await page.evaluate(() => {
  if (typeof T !== 'function') return { err: 'T() is not on the page' };
  if (typeof Tcmp !== 'function') return { err: 'Tcmp() is not on the page' };
  return { want: Tcmp(T('productOf')).trim(), lang: (typeof LANG === 'string' ? LANG : '?') };
});
if (legalWant.err) {
  console.error('VERDICT FAIL [footer-unmeasurable]: ' + legalWant.err + ', so the footer text cannot be checked against the app bundle');
  process.exit(1);
}
const legalGot = subject.legal.replace(/[\u2066-\u2069]/g, '').trim();
if (legalGot !== legalWant.want) {
  console.error('VERDICT FAIL [footer-wrong-text]: the footer reads ' + JSON.stringify(legalGot) + ' but the app resolves productOf to ' + JSON.stringify(legalWant.want) + ' in language ' + legalWant.lang);
  process.exit(1);
}
console.log('footer text matches the bundle: ' + JSON.stringify(legalGot) + ' (lang ' + legalWant.lang + ')');
if (subject.host !== wantHost || !/PRISM/i.test(subject.title || '') || !subject.topbar || !subject.app) {
  console.error('VERDICT FAIL [not-the-app]: the page in front is not PRISM (title="' + subject.title + '", host=' + subject.host + ', expected host=' + wantHost + ', topbar=' + subject.topbar + ', app=' + subject.app + ')');
  process.exit(1);
}
const order = await page.evaluate(() => window.__order);
const openState = await page.evaluate(() => window.__prismOpen || null);
try { await cdp.send('Page.stopScreencast'); } catch (e) {}
fs.writeFileSync(`${OUT}/order.json`, JSON.stringify({ frames, order, openState, navCommittedEpoch, elapsed: Date.now() - t0 }, null, 1));
console.log('overlay state: ' + JSON.stringify(openState));
await browser.close();

const bad = [];
const ch = order.changes || [];
console.log(`recorded ${frames.length} screencast frames, ${ch.length} state changes in ${Date.now() - t0}ms`);
for (const c of ch) console.log(`  t=${c.t}ms cover=${c.cover} app=${c.app} opacity=${c.opacity ?? '-'} z=${c.z ?? '-'} appChildren=${c.kids} promotedInside=${c.promoted} marks=${c.marks} staticMarks=${c.staticMarks}`);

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
  // CORTEX's failure, and the one a screenshot cannot distinguish from a slow load: the layer stays in
  // the document at full opacity over a populated app, so nothing ever hands over.
  for (const c of ch) {
    if (c.cover && c.marks === 0) { bad.push(`the cover at t=${c.t}ms carries no image at all - the mark is missing, not merely unpromoted`); break; }
    if (c.cover && c.staticMarks === 0) { bad.push(`the cover at t=${c.t}ms has ${c.marks} mark(s) and none of them is static - every mark is animated, so a busy main thread can leave a blank fill`); break; }
  }
  const samples = (order.samples || []).filter((x) => x.cover);
  const badSample = samples.find((x) => x.staticMarks === 0);
  if (badSample) bad.push(`at t=${badSample.t}ms the cover was up with no static mark (marks=${badSample.marks}, promotedInside=${badSample.promoted}) - every mark on screen was animated, so a busy main thread can leave a blank fill`);
  console.log(`sampled the cover every 250 ms: ${samples.length} samples, ${samples.filter((x) => x.staticMarks > 0).length} with a static mark, max promotedInside=${Math.max(0, ...samples.map((x) => x.promoted))}`);
  const stage = order.stage || [];
  if (stage.length) {
    const badStage = stage.find((x) => x.cover && x.staticMarks === 0);
    console.log(`animated stage window: ${stage.length} samples, max promotedInside=${Math.max(...stage.map((x) => x.promoted))}, ${stage.filter((x) => x.cover && x.staticMarks > 0).length} with a static mark`);
    if (badStage) bad.push(`in the animated stage at t=${badStage.t}ms the cover had no static mark (marks=${badStage.marks}, promotedInside=${badStage.promoted})`);
  } else {
    console.log('animated stage window: no samples - the stage was never in the document during the capture');
  }
  const last = ch[ch.length - 1];
  if (last && last.cover) {
    bad.push(`covered screen, not a slow load: the opening layer was still covering the app at the end of the capture (t=${last.t}ms, opacity=${last.opacity}, z-index=${last.z}, app drawn=${last.app}, ${last.kids} children under it)`);
  }
}
if (frames.length < 5) bad.push(`only ${frames.length} screencast frames, too few to call it`);

if (bad.length) {
  console.log('VERDICT FAIL [opening screen first]');
  for (const b of bad) console.log('  - ' + b);
  process.exit(1);
}
console.log('VERDICT PASS [opening screen first]: the opening screen is in the first painted frame, and it never arrives after the interface was already on screen');
