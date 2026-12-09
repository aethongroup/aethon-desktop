// A 200 is not an answer - the same nine checks, run against the OMNIVERSE directory client (src/net.js),
// which is the client that talks to omniverse-api and writes the identity the next cold start reads.
//   1. a body that is not JSON is not success
//   2. and it is told apart from a dead network
//   3. and it writes no identity into the store
//   4. a dead network still says offline
//   5. a 200 whose JSON has no identity is still not an identity
//   6. the real answer is stored
//   7. a directory read on an HTML body returns no worlds
//   8. the same read on JSON returns the worlds
//   9. a publish on an HTML body reports not-json instead of success
// Run: node tests/json-guards-omniverse.mjs
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const noop = () => {};
globalThis.document = globalThis.document || {
  dispatchEvent: noop, addEventListener: noop, removeEventListener: noop,
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
  createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop, classList: { add: noop, remove: noop } }),
  body: { appendChild: noop, classList: { add: noop, remove: noop } },
  documentElement: { lang: 'en', dir: 'ltr' },
};
globalThis.window = globalThis.window || {
  addEventListener: noop, removeEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
  location: { origin: 'https://example.test' },
  navigator: { userAgent: 'test', platform: 'test' },
};

const HTML_SHELL = '<!DOCTYPE html><html><head><title>CORTEX</title></head><body><div id="root"></div></body></html>';
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const html = (status = 200) => new Response(HTML_SHELL, { status, headers: { 'content-type': 'text/html' } });

let mode = 'html';
globalThis.fetch = async () => {
  switch (mode) {
    case 'html': return html();
    case 'dead': throw new TypeError('Failed to fetch');
    case 'identity': return json({ ok: true, key: 'k_live', identity: { handle: 'abdo' } });
    case 'shapeless': return json({ ok: true, page: '<!DOCTYPE html>' });
    case 'worlds': return json({ ok: true, worlds: [{ address: 'cortex://world/a', name: 'A' }] });
    default: return json({ ok: true });
  }
};

let failures = 0;
const check = (name, cond, detail) => {
  if (cond) { console.log('ok   ' + name); return; }
  failures++;
  console.log('FAIL ' + name + (detail ? ' :: ' + detail : ''));
};

const net = await import('../src/net.js');

mode = 'html';
const r1 = await net.registerIdentity('Abdelrhman', 'abdo');
check('non-JSON body is not success', r1.ok === false && r1.error === 'not-json', JSON.stringify(r1));
check('non-JSON body is told apart from a dead network', r1.error !== 'offline', JSON.stringify(r1));
check('non-JSON body writes no identity', !mem.has('omni.netkey'), [...mem.keys()].join(','));

mode = 'dead';
const r2 = await net.registerIdentity('Abdelrhman', 'abdo');
check('dead network says offline', r2.ok === false && r2.error === 'offline', JSON.stringify(r2));

mode = 'shapeless';
const r3 = await net.registerIdentity('Abdelrhman', 'abdo');
check('shapeless JSON writes no identity', !mem.has('omni.netkey'), JSON.stringify(r3));

mode = 'identity';
const r4 = await net.registerIdentity('Abdelrhman', 'abdo');
check('a real identity is stored', r4.ok === true && mem.has('omni.netkey'), JSON.stringify(r4));

mode = 'html';
const d1 = await net.directory();
check('directory on an HTML body returns no worlds', d1 === null, JSON.stringify(d1));

mode = 'worlds';
const d2 = await net.directory();
check('directory on JSON returns the worlds', Array.isArray(d2) && d2.length === 1, JSON.stringify(d2));

mode = 'html';
const p1 = await net.publishWorld({ name: 'A', address: 'cortex://world/a', kind: 'community' });
check('publish on an HTML body reports not-json', p1.ok === false && p1.error === 'not-json', JSON.stringify(p1));

console.log(failures === 0 ? '\nPASS' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
