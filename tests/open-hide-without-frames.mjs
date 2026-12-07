// The opening screen must hide with no frames at all - LUCID and EON.
//
// LUCID's device gate found the fault on 1.9.29 and named it on 1.9.32:
//   overlay hidewhy via=backstop;evt=1760;init=null;attr=1;frames=3;first=1171;ticks=71
// The app's ready event fired on time at 1760 ms, into a frame loop that had already stopped - three
// callbacks, the last at 1171 ms, and nothing for the rest of the 8 seconds, while setInterval ran 71
// ticks over the same span. requestAnimationFrame is not serviced while the Android activity hands
// over to the WebView, and a long task starves it on a desktop too (REDLINE measured the same thing
// on Windows in a packaged Electron app). So any hide path that goes through a frame count, a
// double-rAF or "wait two presented frames" can stall to the backstop on a real device and still pass
// every local test, because a local browser always runs rAF.
//
// This reproduces the device condition by killing rAF outright - every requestAnimationFrame returns
// 0 and no callback is ever delivered - and delivering the app's report from a timer at 1500 ms. A
// build whose hide depends on a frame never hides here. The control run repeats it with frames
// flowing and requires the hide to be no later, so a fix cannot pass by making a timer the only owner
// of pacing.
//
// Run: node tests/open-hide-without-frames.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let failed = 0;
const check = async (name, fn) => {
  try { console.log('  ok   ' + name + ' - ' + (await fn())); }
  catch (e) { console.log('  FAIL ' + name + ' - ' + e.message); failed++; }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = Date.now();

// A DOM small enough for an overlay and real enough for its code: elements with a style bag,
// attributes, children and listeners, and one documentElement that carries attributes.
function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    style: new Proxy({}, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } }),
    className: '', textContent: '', id: '',
    children: [], parentNode: null, _attrs: {},
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    hasAttribute(k) { return k in this._attrs; },
    removeAttribute(k) { delete this._attrs[k]; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    querySelectorAll() { return []; }, querySelector() { return null; },
    getBoundingClientRect() { return { x: 0, y: 0, width: 10, height: 10 }; },
    insertBefore(c) { return this.appendChild(c); },
    setProperty() {}, removeProperty() {},
  };
  return el;
}

function makeWorld({ frames }) {
  const documentElement = makeEl('html');
  const body = makeEl('body');
  const head = makeEl('head');
  const document = {
    documentElement, body, head,
    readyState: 'complete',
    visibilityState: 'visible',
    currentScript: null,
    createElement: (t) => makeEl(t),
    createElementNS: (ns, t) => makeEl(t),
    createTextNode: (t) => ({ nodeValue: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  };
  const logs = [];
  const listeners = {};
  const world = {
    document,
    console: { log: (...a) => logs.push(a.join(' ')), warn() {}, error() {} },
    performance: { now: () => Date.now() - start },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(6,6,13)', animationName: 'none' }),
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON, Number, String, Array, Object, Error, RegExp, parseInt, parseFloat, isNaN,
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
    navigator: { userAgent: 'overlay-test' }, location: { href: 'file:///index.html' },
    localStorage: { _v: {}, getItem(k) { return k in this._v ? this._v[k] : null; }, setItem(k, v) { this._v[k] = String(v); }, removeItem(k) { delete this._v[k]; } },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) {
      const t = ev && ev.type;
      (listeners[t] || []).forEach((fn) => { try { fn(ev); } catch (e) {} });
      return true;
    },
    requestAnimationFrame(cb) {
      if (!frames) return 0;              // starved: the id is returned, the callback never runs
      return setTimeout(() => cb(world.performance.now()), 16);
    },
    cancelAnimationFrame(id) { clearTimeout(id); },
  };
  world.window = world;
  world.self = world;
  world.globalThis = world;
  return { world, documentElement, body, logs };
}

// Run one overlay with rAF starved (or flowing), deliver the app's report on a timer, and wait for
// the overlay node to leave the document.
async function runOverlay({ file, playExpr, reportExpr, id, frames, reportAt }) {
  const CODE = readFileSync(file, 'utf8');
  const { world, documentElement, body } = makeWorld({ frames });
  vm.createContext(world);
  vm.runInContext(CODE, world, { filename: file.split('/').pop() });
  const t0 = Date.now() - start;
  vm.runInContext(playExpr, world);
  assert(body.children.some((n) => n.id === id) || body.children.length > 0,
    'play() left no overlay in the document - the harness, not the app, is what failed');
  const timer = setTimeout(() => { try { vm.runInContext(reportExpr, world); } catch (e) {} }, reportAt);
  let hidAt = 0;
  for (let i = 0; i < 220; i++) {
    if (vm.runInContext('document.body.children.length===0', world)) { hidAt = Date.now() - start; break; }
    await sleep(25);
  }
  clearTimeout(timer);
  return { hidAt, t0, documentElement };
}

const LUCID = 'lucid-web/lucid-open.js';
const EON = 'eon-android-src/www/eon-open.js';

const products = [
  {
    name: 'LUCID',
    file: LUCID,
    play: 'window.LUCIDOpen.play({})',
    report: "document.documentElement.setAttribute('data-lucid-ready','1');"
      + "window.dispatchEvent({type:'lucid:ready'});",
    id: 'lucidopen',
  },
  {
    name: 'EON',
    file: EON,
    play: 'window.EONOpen.play({})',
    report: 'window.EONOpen.ready()',
    id: 'eonopen',
  },
];

for (const p of products) {
  await check(`${p.name}: with rAF starved and the report on a timer, the mark still leaves`, async () => {
    const r = await runOverlay({ file: p.file, playExpr: p.play, reportExpr: p.report, id: p.id, frames: false, reportAt: 1500 });
    assert(r.hidAt > 0, 'the overlay never left the page - the hide is still waiting on a frame');
    assert(r.hidAt - r.t0 < 2600, 'hid at ' + (r.hidAt - r.t0) + ' ms, which is the backstop, not the report');
    return 'hid at ' + (r.hidAt - r.t0) + ' ms with no frame ever delivered';
  });

  await check(`${p.name}: with frames flowing, it hides and hides no later`, async () => {
    const starved = await runOverlay({ file: p.file, playExpr: p.play, reportExpr: p.report, id: p.id, frames: false, reportAt: 1500 });
    const flowing = await runOverlay({ file: p.file, playExpr: p.play, reportExpr: p.report, id: p.id, frames: true, reportAt: 1500 });
    assert(flowing.hidAt > 0, 'the overlay never left the page with frames flowing either');
    assert(flowing.hidAt - flowing.t0 <= starved.hidAt - starved.t0 + 400,
      'frames make it slower, not faster - a timer is not the owner of the hide');
    return 'starved ' + (starved.hidAt - starved.t0) + ' ms, flowing ' + (flowing.hidAt - flowing.t0) + ' ms';
  });
}

await check('LUCID: no frame count is in the hide path', () => {
  const src = readFileSync(LUCID, 'utf8');
  assert(!/HOLD_FRAMES/.test(src), 'a frame-count gate is back in the hide path');
  assert(/setTimeout\(appPainted, HOLD_MS\)/.test(src), 'the announcement does not schedule the hide on a timer');
  assert(/setInterval\([\s\S]{0,400}getAttribute\('data-lucid-ready'\)/.test(src),
    'the interval does not poll the attribute - a missed event has no second route');
  return 'timer settle off the announcement, attribute polled by the interval';
});

await check('EON: the app-up report is reachable without a frame', () => {
  for (const f of ['eon-android-src/www/eon.js', 'eon-android-src/android/app/src/main/assets/public/eon.js']) {
    const src = readFileSync(f, 'utf8');
    assert(/var sendUp=function\(\)/.test(src), f + ': no guarded sendUp - the report can only come from the double-rAF');
    assert(/setTimeout\(sendUp,\s*\d+\)/.test(src), f + ': the report has no timer path - a starved loop never reports');
    assert(/__eonAppUp=Math\.round\(performance\.now\(\)\)/.test(src), f + ': the app-up stamp is gone');
  }
  return 'double-rAF kept as the fast path, a timer guarantees the report';
});

await check('EON: the overlay hides on the app report, not inside its frame loop', () => {
  const src = readFileSync(EON, 'utf8');
  assert(/EONApi\.finish\s*=\s*finish/.test(src), 'the overlay no longer exposes its hide to the app');
  assert(!/if\s*\(\s*held\s*>=/.test(src), 'a frame-count gate is back in the hide path');
  return 'EONOpen.ready() calls the hide directly';
});

console.log(failed ? '\nFAILED: ' + failed + ' check(s)' : '\nall checks passed');
process.exit(failed ? 1 : 0);
