// A 200 is not an answer until the body is the data we asked for.
// Two guards, tested against the production client byte for byte:
//   1. a body that is not JSON takes the same path as a dead network
//   2. nothing that is not the expected shape is written into the store
// Run: node tests/json-guards.mjs
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const noop = () => {};
globalThis.document = globalThis.document || { dispatchEvent: noop, addEventListener: noop, removeEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop, classList: { add: noop, remove: noop } }), body: { appendChild: noop, classList: { add: noop, remove: noop } }, documentElement: { lang: 'en', dir: 'ltr' } };
globalThis.window = globalThis.window || { addEventListener: noop, removeEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }), navigator: { userAgent: 'test', platform: 'test' }, location: { origin: 'https://example.test' } };

const HTML_SHELL = '<!DOCTYPE html><html><head><title>CORTEX</title></head><body><div id="root"></div></body></html>';
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const html = (status = 200) => new Response(HTML_SHELL, { status, headers: { 'content-type': 'text/html' } });

let mode = 'html';
const calls = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  if (mode === 'html') return html();
  if (mode === 'dead') throw new TypeError('Failed to fetch');
  if (mode === 'json-identity') return json({ ok: true, key: 'k_live', identity: { handle: 'abdo' } });
  if (mode === 'json-bad-identity') return json({ ok: true, page: '<!DOCTYPE html>' });
  return json({ ok: true });
};

let failures = 0;
const check = (name, cond, detail) => {
  if (cond) { console.log('ok   ' + name); return; }
  failures++;
  console.log('FAIL ' + name + (detail ? ' :: ' + detail : ''));
};

const net = await import('../src/net.js');
const cs = await import('../src/cloud-sync.js');

// 1. Non-JSON body from the directory: no identity, nothing written.
mode = 'html';
const r1 = await net.registerIdentity('Abdelrhman', 'abdo');
check('non-JSON body is not success', r1.ok === false && r1.error === 'not-json', JSON.stringify(r1));
check('non-JSON body writes no identity', !mem.has('omni.netkey'), [...mem.keys()].join(','));
check('non-JSON body is told apart from a dead network', r1.error !== 'offline');

// 2. A dead network still says offline.
mode = 'dead';
const r2 = await net.registerIdentity('Abdelrhman', 'abdo');
check('dead network says offline', r2.ok === false && r2.error === 'offline', JSON.stringify(r2));

// 3. A 200 whose JSON has no identity is still not an identity.
mode = 'json-bad-identity';
const r3 = await net.registerIdentity('Abdelrhman', 'abdo');
check('shapeless JSON writes no identity', !mem.has('omni.netkey'), JSON.stringify(r3));

// 4. The real answer is stored.
mode = 'json-identity';
const r4 = await net.registerIdentity('Abdelrhman', 'abdo');
check('a real identity is stored', r4.ok === true && mem.has('omni.netkey'), JSON.stringify(r4));

// 5. Cloud sync: an HTML body keeps the outbox and says not-json, so the change is never lost.
cs.configureCloudSync('https://cloud.example.test');
cs.setCloudAccessToken('a'.repeat(32));
const enq = cs.enqueueCloudChange({ type: 'note', entityId: 'n1', operation: 'upsert', payload: { body: 'first entry' } });
check('change queued', enq.ok === true, JSON.stringify(enq));
mode = 'html';
const s1 = await cs.syncCloudChanges();
const queuedAfter = JSON.parse(mem.get('omni.cloudSync.outbox') || '[]');
check('sync on an HTML body fails honestly', s1.ok === false && s1.reason === 'not-json', JSON.stringify(s1));
check('sync on an HTML body keeps the queued change', queuedAfter.length === 1, JSON.stringify(queuedAfter));

console.log(failures === 0 ? '\nPASS' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
