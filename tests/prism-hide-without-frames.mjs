// The opening screen must hide with no frames at all.
//
// LUCID's device gate found the fault on 1.9.29: the app's ready event fired on time at 1760 ms, into
// a frame loop that had already stopped - three callbacks, the last at 1171 ms, and then nothing for
// the rest of the 8 seconds, while setInterval ran 71 ticks over the same span. rAF is starved while
// the Android activity hands over to the WebView, so any hide path that goes through a frame count, a
// double-rAF or "wait two presented frames" can stall to the backstop on a real device and still pass
// every local test, because a local browser always runs rAF.
//
// This test reproduces the device condition by killing rAF outright - every requestAnimationFrame
// returns 0 and no callback is ever delivered - and reporting the app's readiness from a timer. A
// build whose hide depends on a frame never hides here. The second check is the control: with frames
// flowing, the same page still hides, and earlier, so the fix did not simply make the timer the only
// owner of pacing.
//
// Run: node tests/prism-hide-without-frames.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const OPEN_PATH = process.env.PRISM_OPEN || 'prism/desk-src/app/prism-open.js';
const OPEN = readFileSync(OPEN_PATH, 'utf8');
const INDEX_PATH = process.env.PRISM_INDEX || 'prism/desk-src/app/index.html';
const INDEX = readFileSync(INDEX_PATH, 'utf8');

// The page's own reporting script, lifted out of index.html exactly as the browser would run it: the
// block that calls PRISMOpen.ready() (not the one that starts the overlay).
function bootScript(html) {
  const blocks = html.split('<script>').map((b) => b.split('</script>')[0]).filter((b) => b.includes('PRISMOpen.ready'));
  if (!blocks.length) throw new Error('index.html has no block that reports readiness');
  return blocks[blocks.length - 1];
}

// the interface the app paints: the gate reads this element, so the stub has to have it
const topbar = makeEl('div');
topbar.id = 'topbar';

let failed = 0;
const check = async (name, fn) => {
  try { console.log('  ok   ' + name + ' - ' + (await fn())); }
  catch (e) { console.log('  FAIL ' + name + ' - ' + e.message); failed++; }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A DOM small enough for the overlay and real enough for its code: elements with a style bag, a
// class name, attributes, children and listeners; one documentElement that carries attributes.
function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    style: new Proxy({}, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } }),
    className: '', textContent: '', id: '',
    children: [], parentNode: null,
    _attrs: {},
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
    createElement: (t) => makeEl(t),
    createTextNode: (t) => ({ nodeValue: t }),
    // The current design holds the app's report until the top bar is really painted: in the document,
    // with a box, visible, and still there on the next check. A stub whose getElementById returns null
    // can never open that gate, so the overlay stays and every check reads as "the hide is broken" -
    // a harness that predates the gate, not a product fault. Model the top bar the design needs.
    getElementById: (id) => (id === 'topbar' ? topbar : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  };
  const logs = [];
  const world = {
    document, console: { log: (...a) => logs.push(a.join(' ')), warn() {}, error() {} },
    performance: { now: () => Date.now() - start },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(7,4,10)', animationName: 'none', display: 'block', visibility: 'visible', opacity: '1' }),
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON,
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
    navigator: { userAgent: 'prism-test' }, location: { href: 'file:///index.html' },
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

const start = Date.now();

async function run({ frames, reportAt }) {
  const { world, documentElement, body, logs } = makeWorld({ frames });
  vm.createContext(world);
  vm.runInContext(OPEN, world, { filename: 'prism-open.js' });
  const t0 = Date.now() - start;
  vm.runInContext('window.PRISMOpen.play({})', world);
  assert(body.children.length > 0, 'play() left no overlay in the document - the harness, not the app, is what failed');
  // The app's report, exactly as the page sends it: the attribute first, then the call. Here it
  // arrives from a timer, which is what survives a starved frame loop.
  const reportTimer = setTimeout(() => {
    documentElement.setAttribute('data-prism-ready', '1');
    vm.runInContext('window.PRISMOpen.ready()', world);
  }, reportAt);
  // Poll for the overlay's own removal, which is the observable "it hid".
  let hidAt = 0;
  for (let i = 0; i < 200; i++) {
    const gone = vm.runInContext('!document.body.children.some(function(n){return n.id==="prismBoot"}) && document.body.children.length===0', world);
    if (gone) { hidAt = Date.now() - start; break; }
    await sleep(25);
  }
  clearTimeout(reportTimer);
  return { hidAt, t0 };
}

// The device condition, end to end: the page's own reporting script runs with no frames at all, and
// nothing else reports for it. The old page reached readiness only through a double-rAF, so this is
// where it stalls to the 8 s backstop.
async function runPage({ frames }) {
  const { world, documentElement, body } = makeWorld({ frames });
  vm.createContext(world);
  vm.runInContext(OPEN, world, { filename: 'prism-open.js' });
  vm.runInContext('window.PRISMOpen.play({})', world);
  const t0 = Date.now() - start;
  assert(body.children.length > 0, 'play() left no overlay in the document');
  vm.runInContext(bootScript(INDEX), world, { filename: 'index-boot.js' });
  let hidAt = 0;
  for (let i = 0; i < 200; i++) {
    if (vm.runInContext('document.body.children.length===0', world)) { hidAt = Date.now() - start; break; }
    await sleep(25);
  }
  return { hidAt, t0, ready: vm.runInContext('document.documentElement.hasAttribute("data-prism-ready")', world) };
}

await check('with rAF starved, the page still reports and the overlay hides', async () => {
  const r = await runPage({ frames: false });
  assert(r.ready, 'the page never reported readiness with no frames - it is still waiting on requestAnimationFrame');
  assert(r.hidAt > 0, 'the overlay never left the page');
  assert(r.hidAt - r.t0 < 2600, 'hid at ' + (r.hidAt - r.t0) + ' ms - that is the backstop, not the app report');
  return 'reported and hid at ' + (r.hidAt - r.t0) + ' ms with no frame ever delivered';
});

await check('with frames flowing, the page hides too, and no later', async () => {
  const starved = await runPage({ frames: false });
  const flowing = await runPage({ frames: true });
  assert(flowing.hidAt > 0, 'the overlay never left the page with frames flowing');
  assert(flowing.hidAt - flowing.t0 <= starved.hidAt - starved.t0 + 400,
    'frames make it slower, not faster - the timer is not the owner of the hide');
  return 'starved ' + (starved.hidAt - starved.t0) + ' ms, flowing ' + (flowing.hidAt - flowing.t0) + ' ms';
});

await check('with rAF starved and the report on a timer, the overlay still hides', async () => {
  const r = await run({ frames: false, reportAt: 1500 });
  assert(r.hidAt > 0, 'the overlay never left the page - the hide is still waiting on a frame');
  assert(r.hidAt - r.t0 < 2600, 'hid at ' + (r.hidAt - r.t0) + ' ms, which is the ceiling, not the report');
  return 'hid at ' + (r.hidAt - r.t0) + ' ms after the overlay started, with no frame ever delivered';
});

await check('with frames flowing, the same page hides and hides no later', async () => {
  const starved = await run({ frames: false, reportAt: 1500 });
  const flowing = await run({ frames: true, reportAt: 1500 });
  assert(flowing.hidAt > 0, 'the overlay never left the page with frames flowing either');
  assert(flowing.hidAt - flowing.t0 <= starved.hidAt - starved.t0 + 400,
    'frames make it slower, not faster - the timer is not the owner of the hide');
  return 'starved ' + (starved.hidAt - starved.t0) + ' ms, flowing ' + (flowing.hidAt - flowing.t0) + ' ms';
});

await check('the page reports readiness on a timer, not only on a frame', () => {
  const at = INDEX.indexOf('setTimeout(fire, 700)');
  assert(at > -1, 'the page still reports readiness only from a double-rAF - a starved loop never reports');
  const after = INDEX.slice(at, at + 200);
  assert(/setAttribute\('data-prism-ready'/.test(INDEX), 'the page sets no ready attribute for the overlay to poll');
  assert(!/var go=function\(\)\{ requestAnimationFrame\(function\(\)\{ requestAnimationFrame\(fire\); \}\); \};/.test(INDEX),
    'the double-rAF is still the only path to the report');
  return 'timer path present, attribute present, double-rAF kept as the earlier bonus';
});

await check('the overlay polls the attribute as its second path', () => {
  assert(/setInterval\(function \(\) \{[\s\S]{0,400}hasAttribute\('data-prism-ready'\)/.test(OPEN),
    'the overlay has no attribute poll - a report it never hears leaves the mark up to the backstop');
  assert(/clearInterval\(readyPoll\)/.test(OPEN), 'the poll is never cleared, so it outlives the overlay');
  return 'poll every 100 ms, cleared on finish';
});

console.log(failed ? '\nFAILED: ' + failed + ' check(s)' : '\nall checks passed');
process.exit(failed ? 1 : 0);
