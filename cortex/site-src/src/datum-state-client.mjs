// datum-state-client - the product half of the shared state endpoint.
//
// WHAT A PERSON GETS: their settings are already there on a device that has never
// signed in, and signing in adds the account on top instead of gating anything.
//
// Three rules this file exists to keep, in the order they matter:
//
// 1. LOCAL IS THE TRUTH ON THE DEVICE. Nothing here runs before a token exists, and a
//    failure of any kind leaves the local settings exactly as they were. A product that
//    shows an empty screen until somebody signs in is the wrong product.
//
// 2. MERGE, NEVER OVERWRITE. The endpoint refuses a stale version, and this client's
//    answer to that refusal is a three-way merge against the last document it synced
//    (the base): a key the other device changed and this one did not takes the other
//    device's value; a key this one changed and the other did not keeps the local
//    value; a key both changed differently is NOT resolved here. It comes back as a
//    conflict with both sides, so the product can say "the settings on this device are
//    older than the account's - take the account's?" - a sentence a person can act on.
//
// 3. SAY WHICH IT IS. sync() answers with a state name, never a bare boolean:
//    signed_out, unchanged, pushed, adopted, merged, conflict, unavailable.
//
// No dependencies. The caller supplies fetch, the token, and a store with get/set.

export function threeWayMerge(base, mine, theirs) {
  const b = base || {}, m = mine || {}, t = theirs || {};
  const out = {};
  const conflicts = [];
  const keys = new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(t)]);
  for (const k of keys) {
    const inB = Object.prototype.hasOwnProperty.call(b, k);
    const inM = Object.prototype.hasOwnProperty.call(m, k);
    const inT = Object.prototype.hasOwnProperty.call(t, k);
    const vb = inB ? b[k] : undefined;
    const vm = inM ? m[k] : undefined;
    const vt = inT ? t[k] : undefined;
    const sameMV = JSON.stringify(vm) === JSON.stringify(vt);
    const mChanged = JSON.stringify(vm) !== JSON.stringify(vb);
    const tChanged = JSON.stringify(vt) !== JSON.stringify(vb);
    if (sameMV) { if (inM) out[k] = vm; continue; }
    if (!mChanged && tChanged) { if (inT) out[k] = vt; continue; }
    if (mChanged && !tChanged) { if (inM) out[k] = vm; continue; }
    // Both moved, and to different values. Not ours to decide.
    conflicts.push({ key: k, base: vb, mine: vm, theirs: vt });
    if (inM) out[k] = vm; // keep what the person is looking at right now
  }
  return { doc: out, conflicts };
}

export function createStateClient({ fetch, endpoint, product, token, store, key = 'datum.state' }) {
  if (typeof fetch !== 'function') throw new Error('fetch is required');
  if (!endpoint) throw new Error('endpoint is required');
  if (!product) throw new Error('product is required');

  const metaKey = `${key}.${product}.meta`;

  function readMeta() {
    try {
      const raw = store.get(metaKey);
      if (!raw) return { v: 0, base: {} };
      const p = JSON.parse(raw);
      return { v: Number.isInteger(p.v) ? p.v : 0, base: p.base && typeof p.base === 'object' ? p.base : {} };
    } catch (e) {
      return { v: 0, base: {} };
    }
  }
  function writeMeta(v, base) {
    try { store.set(metaKey, JSON.stringify({ v, base })); } catch (e) {}
  }

  async function call(method, body) {
    const headers = { accept: 'application/json', authorization: `Bearer ${token()}` };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${endpoint}?product=${encodeURIComponent(product)}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json;
    try { json = await res.json(); } catch (e) { return { status: res.status, body: { ok: false, error: 'unreadable' } }; }
    return { status: res.status, body: json };
  }

  // local: the product's settings as they are on this device right now.
  // returns { state, doc?, conflicts?, theirs?, mine? } and never throws for a network
  // or auth failure - the caller's local settings must survive every one of them.
  async function sync(local) {
    if (!token()) return { state: 'signed_out' };

    const meta = readMeta();
    const mine = local && typeof local === 'object' ? local : {};

    let got;
    try { got = await call('GET'); } catch (e) { return { state: 'unavailable', error: 'network' }; }
    if (!got.body || got.body.ok !== true) {
      return { state: 'unavailable', error: (got.body && got.body.error) || 'unreadable' };
    }

    const theirs = got.body.doc && typeof got.body.doc === 'object' ? got.body.doc : {};
    const remoteV = Number.isInteger(got.body.v) ? got.body.v : 0;

    const { doc, conflicts } = threeWayMerge(meta.base, mine, theirs);
    if (conflicts.length) {
      return { state: 'conflict', conflicts, theirs, mine, v: remoteV };
    }

    // The account already holds exactly what this device would write. Record the
    // version and write nothing: an adopting device must not bump the version, or
    // every other device is told there is news when there is none.
    if (JSON.stringify(doc) === JSON.stringify(theirs)) {
      writeMeta(remoteV, theirs);
      return { state: remoteV === meta.v ? 'unchanged' : 'adopted', doc, v: remoteV };
    }

    // A push, and one retry if somebody wrote between our read and our write.
    for (let attempt = 0; attempt < 2; attempt++) {
      let put;
      try { put = await call('PUT', { v: remoteV, doc }); } catch (e) { return { state: 'unavailable', error: 'network' }; }
      if (put.body && put.body.ok === true) {
        writeMeta(put.body.v, doc);
        const adopted = JSON.stringify(doc) === JSON.stringify(theirs);
        return { state: adopted ? 'adopted' : (remoteV === 0 ? 'pushed' : 'merged'), doc, v: put.body.v };
      }
      if (put.status === 409 && put.body && put.body.doc) {
        const retry = threeWayMerge(meta.base, doc, put.body.doc);
        if (retry.conflicts.length) {
          return { state: 'conflict', conflicts: retry.conflicts, theirs: put.body.doc, mine: doc, v: put.body.v };
        }
        const again = await call('PUT', { v: put.body.v, doc: retry.doc });
        if (again.body && again.body.ok === true) {
          writeMeta(again.body.v, retry.doc);
          return { state: 'merged', doc: retry.doc, v: again.body.v };
        }
        return { state: 'unavailable', error: (again.body && again.body.error) || 'push_failed' };
      }
      return { state: 'unavailable', error: (put.body && put.body.error) || 'push_failed' };
    }
    return { state: 'unavailable', error: 'push_failed' };
  }

  return { sync, readMeta };
}
