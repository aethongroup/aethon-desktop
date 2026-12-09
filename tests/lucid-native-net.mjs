/* Proves how the native shell decides it is online.

   The rule it must hold to: nothing polls a synthetic endpoint. Reachability comes from the real API
   call - a response means online, a failed fetch means offline. This test runs lucid-web/native.js in
   a fake WebView, so it exercises the shipped file, not a copy of its logic.

   Run:  node tests/lucid-native-net.mjs
         node tests/lucid-native-net.mjs --fault     (re-plant the old /api/ping probe; must fail) */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const FAULT = process.argv.includes('--fault');
let src = readFileSync(join(here, '..', 'lucid-web', 'native.js'), 'utf8');

if (FAULT) {
  const marker = '  /* ---------------- API calls ---------------- */';
  if (!src.includes(marker)) { console.error('FAIL: fault could not be planted - marker missing'); process.exit(1); }
  src = src.replace(marker, `  setInterval(function () { fetch('/api/ping', { cache: 'no-store' }).catch(function () {}); }, 6000);
${marker}`);
}

function el() {
  const node = { style: {}, dataset: {}, hidden: false, textContent: '', innerHTML: '', className: '' };
  node.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  node.addEventListener = () => {};
  node.removeEventListener = () => {};
  node.setAttribute = () => {};
  node.getAttribute = () => null;
  node.appendChild = () => node;
  node.focus = () => {};
  node.click = () => {};
  return node;
}

const events = [];
const calls = [];
const timers = { intervals: [], timeouts: [] };

let fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' });

const sandbox = {
  console,
  Promise,
  Math,
  Date,
  JSON,
  setTimeout: (fn) => { timers.timeouts.push(fn); return timers.timeouts.length; },
  clearTimeout: () => {},
  setInterval: (fn) => { timers.intervals.push(fn); return timers.intervals.length; },
  clearInterval: () => {},
  fetch: (url, init) => { calls.push(String(url)); return fetchImpl(String(url), init); },
  Event: class Ev { constructor(type, init) { this.type = type; Object.assign(this, init || {}); } },
  CustomEvent: class CEv { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
  navigator: { onLine: false, userAgent: 'lucid-native-net-test' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  document: {
    documentElement: el(),
    body: el(),
    activeElement: null,
    getElementById: () => el(),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => el(),
    addEventListener: () => {},
    removeEventListener: () => {},
  },
};
sandbox.window = sandbox;
sandbox.window.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    Network: { getStatus: async () => ({ connected: false }), addListener: () => ({ remove() {} }) },
    Preferences: { get: async () => ({ value: null }), set: async () => {}, remove: async () => {} },
    Browser: { open: async () => ({}), close: async () => {}, addListener: () => ({ remove() {} }) },
    App: { addListener: () => ({ remove() {} }), getInfo: async () => ({}) },
    StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
    SplashScreen: { hide: async () => {} },
  },
  registerPlugin: () => null,
};
sandbox.window.dispatchEvent = (e) => { events.push(e && e.type); return true; };
sandbox.window.addEventListener = () => {};

const flush = () => new Promise((r) => setImmediate(r));
const tick = async (rounds = 12) => {
  for (let i = 0; i < rounds; i++) {
    for (const fn of timers.intervals) { try { fn(); } catch (e) {} }
    for (const fn of timers.timeouts.splice(0)) { try { fn(); } catch (e) {} }
    await flush();
  }
};

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`);
  if (!ok) failures++;
};

vm.createContext(sandbox);
try { vm.runInContext(src, sandbox, { filename: 'native.js' }); }
catch (e) { console.log('FAIL  native.js threw on load - ' + e.message); process.exit(1); }

await flush();
await tick(20);

check('no request is made while the shell thinks it is offline',
  calls.length === 0, `fetch calls after 20 timer rounds: ${calls.length}${calls.length ? ' -> ' + calls.slice(0, 3).join(', ') : ''}`);
check('nothing asks for a synthetic probe path',
  !calls.some((u) => /\/api\/ping/.test(u)), calls.filter((u) => /ping/.test(u)).join(', ') || 'no ping calls');

/* A real call that answers is what turns the flag on. */
let answered = false;
fetchImpl = async () => { answered = true; return { ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '' }; };
const r1 = await sandbox.window.fetch('/api/chat', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
await flush();
check('a real API call still goes out and is answered', answered && r1.status === 200);
check('an answered call reports the shell online', events.includes('lucid-online'), `events: ${events.join(',') || 'none'}`);

/* A real call that fails is what turns it off again. */
const boom = new TypeError('Failed to fetch');
fetchImpl = async () => { throw boom; };
let threw = null;
try { await sandbox.window.fetch('/api/chat', { method: 'POST', body: '{}' }); } catch (e) { threw = e; }
await flush();
check('a failed call is still a failure for the caller', threw === boom);
check('a failed call reports the shell offline', events.includes('lucid-offline'), `events: ${events.join(',') || 'none'}`);

/* The wrapper must not swallow the offline state back to online on the same rejection. */
const lastTwo = events.slice(-2).join(',');
check('the offline signal comes after the online one', lastTwo === 'lucid-online,lucid-offline' || events.lastIndexOf('lucid-offline') > events.lastIndexOf('lucid-online'), `tail: ${lastTwo}`);

if (FAULT) {
  if (failures > 0) { console.log('\nPASS (fault): the planted probe was caught'); process.exit(0); }
  console.log('\nFAIL (fault): the planted probe went undetected - this test proves nothing');
  process.exit(1);
}
console.log(failures ? `\n${failures} check(s) failed` : '\nall native network checks passed');
process.exit(failures ? 1 : 0);
