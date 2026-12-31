// Proof for the CORTEX-side client. A fake endpoint implements the real /api/state
// contract (version check, 409 with the current document, ok/error) and a fake store
// stands in for localStorage. Every case is about what a person sees.
import { createStateClient, threeWayMerge } from '../src/datum-state-client.mjs';

let pass = 0, fail = 0;
const check = (n, c, d) => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (d ? ' :: ' + d : '')); } };

function fakeStore() {
  const m = new Map();
  return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v), _m: m };
}

// A server holding one document, with the endpoint's real version semantics.
function fakeServer(initial = { v: 0, doc: {} }) {
  const s = { v: initial.v, doc: initial.doc, calls: [], failWith: null, conflictOnce: false };
  s.fetch = async (url, init) => {
    const method = (init && init.method) || 'GET';
    s.calls.push(method);
    if (s.failWith) return new Response(JSON.stringify({ ok: false, error: s.failWith }), { status: 200 });
    if (method === 'GET') return new Response(JSON.stringify({ ok: true, v: s.v, doc: s.doc }), { status: 200 });
    const body = JSON.parse(init.body);
    if (s.conflictOnce) {
      s.conflictOnce = false;
      s.v += 1; s.doc = { ...s.doc, fromOtherDevice: true };
      return new Response(JSON.stringify({ ok: false, error: 'conflict', v: s.v, doc: s.doc }), { status: 409 });
    }
    if (body.v !== s.v) return new Response(JSON.stringify({ ok: false, error: 'conflict', v: s.v, doc: s.doc }), { status: 409 });
    s.v += 1; s.doc = body.doc;
    return new Response(JSON.stringify({ ok: true, v: s.v, updatedAt: 'x' }), { status: 200 });
  };
  return s;
}

function client(server, { token = 'good', store = fakeStore() } = {}) {
  return createStateClient({
    fetch: server.fetch, endpoint: 'https://datumhq.pages.dev/api/state', product: 'cortex',
    token: () => token, store,
  });
}

async function main() {
  console.log('a device that has never signed in: settings work and nothing is called');
  {
    const server = fakeServer();
    const c = client(server, { token: '' });
    const r = await c.sync({ theme: 'dark', density: 'compact' });
    check('signed out is named, not guessed', r.state === 'signed_out', JSON.stringify(r));
    check('not one network call is made', server.calls.length === 0, server.calls.join(','));
    check('no "synced" claim is made for local settings', r.state !== 'pushed' && r.state !== 'adopted' && r.state !== 'merged');
  }

  console.log('signed in on a first device: the local settings become the account\'s first version');
  {
    const server = fakeServer();
    const c = client(server);
    const r = await c.sync({ theme: 'dark' });
    check('the push is named pushed', r.state === 'pushed', JSON.stringify(r));
    check('the account now holds the local settings', server.doc.theme === 'dark' && server.v === 1, JSON.stringify(server.doc));
  }

  console.log('a second device adopts what the account already holds');
  {
    const server = fakeServer({ v: 3, doc: { theme: 'dark', lang: 'ar' } });
    const c = client(server);
    const r = await c.sync({});
    check('an untouched device adopts the account document', r.state === 'adopted' && r.doc.lang === 'ar', JSON.stringify(r));
    check('nothing was written over it', server.v === 3, String(server.v));
  }

  console.log('both devices changed different things: the merge keeps both');
  {
    const server = fakeServer({ v: 2, doc: { theme: 'light', lang: 'ar' } });
    const store = fakeStore();
    const c = client(server, { store });
    // Base was {theme:'dark', lang:'ar'}: the other device changed theme, this one changed lang.
    store.set('datum.state.cortex.meta', JSON.stringify({ v: 2, base: { theme: 'dark', lang: 'ar' } }));
    const r = await c.sync({ theme: 'dark', lang: 'en' });
    check('the merge is named merged', r.state === 'merged', JSON.stringify(r));
    check('the other device\'s theme survives', server.doc.theme === 'light', JSON.stringify(server.doc));
    check('this device\'s language survives', server.doc.lang === 'en', JSON.stringify(server.doc));
  }

  console.log('both devices changed the SAME thing: nothing is overwritten, the person is asked');
  {
    const server = fakeServer({ v: 2, doc: { theme: 'light' } });
    const store = fakeStore();
    const c = client(server, { store });
    store.set('datum.state.cortex.meta', JSON.stringify({ v: 2, base: { theme: 'blue' } }));
    const r = await c.sync({ theme: 'dark' });
    check('the outcome is conflict, not a silent write', r.state === 'conflict', JSON.stringify(r));
    check('both sides are handed back so the product can ask', r.theirs.theme === 'light' && r.mine.theme === 'dark', JSON.stringify(r));
    check('the account document was not touched', server.doc.theme === 'light' && server.v === 2, JSON.stringify(server));
  }

  console.log('somebody wrote between our read and our write: one merge, then it lands');
  {
    const server = fakeServer({ v: 1, doc: { a: 1 } });
    const store = fakeStore();
    const c = client(server, { store });
    store.set('datum.state.cortex.meta', JSON.stringify({ v: 1, base: { a: 1 } }));
    server.conflictOnce = true;
    const r = await c.sync({ a: 1, b: 2 });
    check('the retry after a 409 is a merge', r.state === 'merged', JSON.stringify(r));
    check('the other device\'s key survived the retry', server.doc.fromOtherDevice === true, JSON.stringify(server.doc));
    check('our key landed too', server.doc.b === 2, JSON.stringify(server.doc));
  }

  console.log('every failure leaves the device exactly as it was');
  {
    for (const err of ['no_session', 'corrupt', 'unreadable']) {
      const server = fakeServer();
      server.failWith = err;
      const c = client(server);
      const r = await c.sync({ theme: 'dark' });
      check(`a ${err} answer is named unavailable and nothing is written`, r.state === 'unavailable' && server.v === 0, JSON.stringify(r));
    }
    const server = fakeServer();
    const boom = createStateClient({ fetch: async () => { throw new Error('offline'); }, endpoint: 'https://x/api/state', product: 'cortex', token: () => 'good', store: fakeStore() });
    const r = await boom.sync({ theme: 'dark' });
    check('offline is named unavailable, never thrown', r.state === 'unavailable' && r.error === 'network', JSON.stringify(r));
  }

  console.log('the merge function itself, on the cases that decide whether data survives');
  {
    const m1 = threeWayMerge({ a: 1 }, { a: 1 }, { a: 2 });
    check('an untouched local key takes the other device\'s value', m1.doc.a === 2 && !m1.conflicts.length, JSON.stringify(m1));
    const m2 = threeWayMerge({ a: 1 }, { a: 3 }, { a: 1 });
    check('a local change with no remote change is kept', m2.doc.a === 3 && !m2.conflicts.length, JSON.stringify(m2));
    const m3 = threeWayMerge({ a: 1 }, { a: 3 }, { a: 2 });
    check('two different edits of one key is a conflict', m3.conflicts.length === 1 && m3.conflicts[0].key === 'a', JSON.stringify(m3));
    const m4 = threeWayMerge({}, {}, { x: 1 });
    check('a key only the account has arrives', m4.doc.x === 1, JSON.stringify(m4));
    const m5 = threeWayMerge({ a: 1 }, { a: 1 }, {});
    check('a key the account deleted and we did not touch is gone', !('a' in m5.doc), JSON.stringify(m5));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
