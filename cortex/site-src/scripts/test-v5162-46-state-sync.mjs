// v5.162.46 - the settings document is preferences only, and no panel may say "synced".
//
// The client that talks to /api/state is proved on its own (test-v5162-46-state-client.mjs,
// 25 cases). This fixture holds the decision this product makes about WHAT travels: the
// allowlist, the shape check, the size budget, and the sentence a panel is allowed to show.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const data = new Map();
globalThis.localStorage = {
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem: (k, v) => data.set(k, String(v)),
  removeItem: (k) => data.delete(k),
};
globalThis.document = { dispatchEvent() {}, documentElement: {} };
globalThis.CustomEvent = class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } };

const {
  SETTINGS_KEYS, HELD_KEYS, ALL_KEYS, MAX_DOC_BYTES, DOC_HEADROOM_BYTES,
  collectSettings, applySettings, documentBytes, fits, panelState, STATE_SENTENCE,
  STATE_SENTENCE_PENDING, ROUND_TRIP_OBSERVED, createSettingsSync, CONFLICT_SENTENCE,
  ANSWER_TAKE_ACCOUNT, ANSWER_KEEP_DEVICE,
} = await import('../src/state-sync.js');

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };
/* The async groups are awaited. Without this the assertions of one group ran after the next
   group had already reset the store, which is a fixture that can pass for the wrong reason. */
const okAsync = async (label, fn) => { await fn(); checks++; console.log('  ok  ' + label); };

// The 52 keys, read from the tree rather than copied from a list, so a key added tomorrow
// fails here instead of quietly never syncing.
function storeKeysFromTree() {
  const root = new URL('../src/', import.meta.url).pathname;
  const found = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const src = fs.readFileSync(p, 'utf8');
      for (const m of src.matchAll(/store\.(?:get|set|remove)\(\s*'([a-zA-Z0-9._-]+)'/g)) found.add(m[1]);
    }
  };
  walk(root);
  return [...found].sort();
}

ok('every key the store uses is classified, in one list or the other', () => {
  const tree = storeKeysFromTree();
  assert.equal(tree.length, 52, `the tree uses ${tree.length} keys, not the 52 this was reviewed against`);
  const classified = new Set(ALL_KEYS);
  const missing = tree.filter((k) => !classified.has(k));
  const extra = ALL_KEYS.filter((k) => !tree.includes(k));
  assert.deepEqual(missing, [], 'unclassified keys: ' + missing.join(', '));
  assert.deepEqual(extra, [], 'classified but not in the tree: ' + extra.join(', '));
});

ok('no key is on both sides, and every held key says why', () => {
  const inSet = new Set(SETTINGS_KEYS);
  const both = HELD_KEYS.filter((h) => inSet.has(h.key));
  assert.deepEqual(both, [], 'in both lists: ' + both.map((h) => h.key).join(', '));
  for (const h of HELD_KEYS) assert.ok(h.why && h.why.length > 20, `${h.key} has no reason worth reading`);
  assert.equal(new Set(SETTINGS_KEYS).size, SETTINGS_KEYS.length, 'a key is listed twice');
});

ok('the document is preferences only: no content, no image, no credential crosses', () => {
  for (const forbidden of ['notes', 'todos', 'files', 'worlds', 'myWalls', 'wallpaper', 'wpcss', 'netkey', 'identity', 'cloudSync.config', 'pageWallMap']) {
    assert.equal(SETTINGS_KEYS.includes(forbidden), false, `${forbidden} must not be in the synced document`);
  }
});

ok('collect sends only allowlisted keys that are set, and never a default over someone else', () => {
  const values = { theme: 'dark', accent: '', notes: 'private', netkey: { handle: 'x', key: 'y' } };
  const doc = collectSettings((k) => values[k]);
  assert.deepEqual(Object.keys(doc).sort(), ['accent', 'theme']);
  assert.equal('notes' in doc, false);
  assert.equal('netkey' in doc, false);
  // A key that was never chosen is absent, not defaulted.
  assert.equal('uiMode' in collectSettings(() => undefined), false);
});

ok('a document big enough to matter is refused here, with a name, before the endpoint sees it', () => {
  const full = {};
  for (const k of SETTINGS_KEYS) full[k] = 'x'.repeat(1700); // 21 keys at this size is over the cap
  assert.ok(documentBytes(full) > MAX_DOC_BYTES - DOC_HEADROOM_BYTES, 'the oversized fixture is not oversized');
  assert.equal(fits(full), false);
  assert.equal(fits({ theme: 'dark', accent: '' }), true);
  assert.ok(MAX_DOC_BYTES === 32768 && DOC_HEADROOM_BYTES === 1024);
});

ok('apply takes the allowlisted shapes and refuses everything else', () => {
  const written = {};
  const write = (k, v) => { written[k] = v; };
  const { applied, refused } = applySettings({
    theme: 'dark',
    uiMode: 'desk',
    clock24: true,
    pgCols: 4,
    notes: 'do not write this',
    theme2: 'x',
    pgSize: 'enormous',
    clock24x: 1,
    lockScreen: 'yes',
  }, write);
  assert.deepEqual(applied.sort(), ['clock24', 'pgCols', 'theme', 'uiMode']);
  assert.deepEqual(refused.sort(), ['clock24x', 'lockScreen', 'notes', 'pgSize', 'theme2']);
  assert.equal('notes' in written, false);
  assert.equal('lockScreen' in written, false, 'a wrong shape must not be written');
});

ok('a document that is not an object applies nothing', () => {
  const written = {};
  const write = (k, v) => { written[k] = v; };
  for (const bad of [null, undefined, [], 'theme', 7]) {
    assert.deepEqual(applySettings(bad, write).applied, []);
  }
  assert.deepEqual(Object.keys(written), []);
});

ok('no panel says "synced" before the round trip is observed', () => {
  assert.equal(ROUND_TRIP_OBSERVED, false, 'the round trip has not been observed on the live endpoint');
  const states = ['signed_out', 'unchanged', 'pushed', 'adopted', 'merged', 'conflict', 'unavailable'];
  for (const state of states) {
    const p = panelState({ state });
    assert.equal(/synced/i.test(p.key), false, `${state} may not use the word "synced"`);
  }
  // The settled sentence is the feature's description, and it is what a signed-out device
  // shows. What is not allowed yet is the claim that a round trip happened.
  assert.equal(panelState({ state: 'signed_out' }).key, STATE_SENTENCE);
  for (const state of ['unchanged', 'pushed', 'adopted', 'merged']) {
    assert.equal(panelState({ state }).key, STATE_SENTENCE_PENDING, `${state} must not claim the settings are synced yet`);
  }
  assert.equal(panelState({ state: 'signed_out' }).tone, 'off');
  assert.equal(panelState({ state: 'conflict' }).tone, 'ask');
  // The question comes with its two answers, or it is a question nobody can answer.
  const ask = panelState({ state: 'conflict' });
  assert.equal(ask.key, CONFLICT_SENTENCE);
  assert.deepEqual(ask.answers, [ANSWER_TAKE_ACCOUNT, ANSWER_KEEP_DEVICE]);
});

await okAsync('the sync refuses a local document that is too large before it calls the endpoint', async () => {
  let called = 0;
  const sync = createSettingsSync({ endpoint: 'https://datumhq.pages.dev/api/state', token: () => 'tok', fetchFn: async () => { called++; return new Response('{}'); } });
  for (const k of SETTINGS_KEYS) localStorage.setItem('omni.' + k, JSON.stringify('y'.repeat(1700)));
  const result = await sync.sync();
  assert.equal(result.state, 'unavailable');
  assert.equal(result.error, 'document-too-large');
  assert.equal(called, 0, 'the endpoint was called with a document we already knew was too large');
});

await okAsync('signed out is answered before anything is read or written', async () => {
  for (const k of SETTINGS_KEYS) localStorage.removeItem('omni.' + k);
  let called = 0;
  const sync = createSettingsSync({ endpoint: 'https://datumhq.pages.dev/api/state', token: () => '', fetchFn: async () => { called++; return new Response('{}'); } });
  const result = await sync.sync();
  assert.equal(result.state, 'signed_out');
  assert.equal(called, 0);
});

// A server with the endpoint's real version semantics, for the two answers.
function fakeServer(initial) {
  const s = { v: initial.v, doc: { ...initial.doc }, calls: [] };
  s.fetch = async (url, init) => {
    const method = (init && init.method) || 'GET';
    s.calls.push(method);
    if (method === 'GET') return new Response(JSON.stringify({ ok: true, v: s.v, doc: s.doc }), { status: 200 });
    const body = JSON.parse(init.body);
    if (body.v !== s.v) return new Response(JSON.stringify({ ok: false, error: 'conflict', v: s.v, doc: s.doc }), { status: 409 });
    s.v += 1; s.doc = body.doc;
    return new Response(JSON.stringify({ ok: true, v: s.v }), { status: 200 });
  };
  return s;
}

function reset() {
  for (const k of [...data.keys()]) if (k.startsWith('omni.')) data.delete(k);
}

await okAsync('taking the account applies its settings and the question does not come back', async () => {
  reset();
  const server = fakeServer({ v: 3, doc: { theme: 'light', accent: '#ffffff' } });
  localStorage.setItem('omni.theme', JSON.stringify('dark'));
  const sync = createSettingsSync({ endpoint: 'https://datumhq.pages.dev/api/state', token: () => 'tok', fetchFn: server.fetch });
  const first = await sync.sync();
  assert.equal(first.state, 'conflict', 'a device value and an account value that differ from the base is a conflict');
  const done = await sync.resolve(first, 'account');
  assert.equal(done.state, 'resolved');
  assert.equal(done.choice, 'account');
  assert.equal(JSON.parse(localStorage.getItem('omni.theme')), 'light', 'the account value is on the device');
  const metaA = JSON.parse(localStorage.getItem('omni.datum.state.cortex.meta'));
  assert.equal(metaA.v, 3, 'the account answer records the version the account holds');
  assert.equal(metaA.base.theme, 'light', 'the account answer records the account document as the base');
  const again = await sync.sync();
  assert.notEqual(again.state, 'conflict', 'the same question came back after it was answered');
  assert.equal(server.v, 3, 'taking the account must not write to the server');
});

await okAsync("keeping this device writes its settings at the account's version and the question does not come back", async () => {
  reset();
  const server = fakeServer({ v: 3, doc: { theme: 'light' } });
  localStorage.setItem('omni.theme', JSON.stringify('dark'));
  const sync = createSettingsSync({ endpoint: 'https://datumhq.pages.dev/api/state', token: () => 'tok', fetchFn: server.fetch });
  const first = await sync.sync();
  assert.equal(first.state, 'conflict');
  const done = await sync.resolve(first, 'device');
  assert.equal(done.state, 'resolved');
  assert.equal(done.choice, 'device');
  assert.equal(server.doc.theme, 'dark', 'the device value is the account value now');
  assert.equal(server.v, 4, 'the device write bumped the version');
  const metaD = JSON.parse(localStorage.getItem('omni.datum.state.cortex.meta'));
  assert.equal(metaD.v, 4, 'the device answer records the version its write produced');
  assert.equal(metaD.base.theme, 'dark', "the device answer records this device's document as the base");
  const again = await sync.sync();
  assert.notEqual(again.state, 'conflict', 'the same question came back after it was answered');
  assert.equal(JSON.parse(localStorage.getItem('omni.theme')), 'dark');
});

await okAsync('an answer that is not one of the two is not an answer', async () => {
  reset();
  const server = fakeServer({ v: 1, doc: { theme: 'light' } });
  localStorage.setItem('omni.theme', JSON.stringify('dark'));
  const sync = createSettingsSync({ endpoint: 'https://datumhq.pages.dev/api/state', token: () => 'tok', fetchFn: server.fetch });
  const first = await sync.sync();
  assert.equal((await sync.resolve(first, 'whatever')).state, 'nothing-to-resolve');
  assert.equal((await sync.resolve({ state: 'merged' }, 'account')).state, 'nothing-to-resolve');
  assert.equal(server.v, 1, 'nothing was written');
});

console.log(`v5.162.46 state sync tests: ${checks} groups passed`);
