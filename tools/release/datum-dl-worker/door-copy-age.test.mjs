#!/usr/bin/env node
// How long may the door answer from a copy of the document, and what does it answer when it cannot re-read?
//
// The rule under test: a copy is replaced when its own `generated` stamp is older than the bound the DOCUMENT
// states (doorMaxAgeSeconds), with the door's old 90-second constant as the floor for a document that states
// nothing - but only once this location has held it for that bound. Between replacements the held copy answers,
// a revalidation is conditional, the origin read has a ceiling, and an origin that cannot be read leaves the
// held copy answering with the reason on it.
//
// Why the second half exists, measured 2026-12-24: the stamp is past the bound for most of every hour, so
// "replace it in the request that noticed" was every request. datum-dl.pages.dev/versions.json took 160,784
// reads in 13.7 hours for a document that changed at most once an hour, 1,613 of them inside one five-minute
// window, and 5,908 client 504s landed on /version/<product>/<os> while the origin was saturated. A 504 carries
// no body, so the update check learned nothing at all.
//
// The case that made the first half worth writing is 2026-12-20, when /version/lucid/android answered 1.10.85
// for over ten minutes after the document carried 1.10.86 - the copy was taken before a generation and nothing
// replaced it, because the bound then in force was a promise about silence rather than about the copy.
//
// The functions are extracted from the worker's own source text and run here, so this cannot pass against a
// copy that has drifted from what deploys. Run it against the file before a change to see a case fail:
//   node tools/release/datum-dl-worker/door-copy-age.test.mjs
//   node tools/release/datum-dl-worker/door-copy-age.test.mjs --worker /tmp/worker-before.js
// A source written before 2026-12-24 does not carry the read and revalidation functions this file measures, so
// running it with --worker against that source exits 3 (could not measure) rather than reporting cases.
//
// Exit 0 all cases landed, 1 a case landed wrong, 3 the source could not be read or a function was missing
// (a case that could not run is not a pass).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// node's AbortSignal.timeout timer is unref'd, so a hanging-origin case needs the loop held open itself
const keepalive = setInterval(() => {}, 500);
const args = process.argv.slice(2);
const workerPath = args.includes('--worker') ? args[args.indexOf('--worker') + 1] : join(here, 'worker.js');

let source;
try { source = readFileSync(workerPath, 'utf8'); } catch (e) {
  console.log(`COULD-NOT-MEASURE the worker source could not be read at ${workerPath}: ${e.message}`);
  process.exit(3);
}

function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  if (start === -1) return null;
  let depth = 0, i = source.indexOf('{', start);
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return source.slice(start, i);
}

const needed = ['documentRows', 'edgeCache', 'readDocMeta', 'writeDocMeta', 'readHeldDocument',
                'countDocumentRead', 'documentDoorBound', 'documentRevalidateBound', 'documentKeepCeiling',
                'fetchDocument', 'fetchDocumentOnce'];
for (const fn of needed) {
  if (!extract(fn)) { console.log(`COULD-NOT-MEASURE the worker source has no ${fn}(), so the copy-age rule was not read`); process.exit(3); }
}
function constant(name) {
  const m = new RegExp(`var\\s+${name}\\s*=\\s*([^;\\n]+);`).exec(source);
  if (!m) { console.log(`COULD-NOT-MEASURE the worker source states no ${name}, so the rule cannot be read`); process.exit(3); }
  return m[1];
}
const DOC_MAX_AGE_MS = eval(constant('DOC_MAX_AGE_MS'));
const DOC_FETCH_TIMEOUT_MS = eval(constant('DOC_FETCH_TIMEOUT_MS'));
const DOC_REVALIDATE_MS = eval(constant('DOC_REVALIDATE_MS'));

const body = `
const DOC_ORIGIN = "https://datum-dl.pages.dev";
const CACHE_VERSION = "v-test";
const DOC_MAX_AGE_MS = ${DOC_MAX_AGE_MS};
const DOC_FETCH_TIMEOUT_MS = ${DOC_FETCH_TIMEOUT_MS};
const DOC_REVALIDATE_MS = ${DOC_REVALIDATE_MS};
const DOC_KEY = "https://dl.edge-cache/" + CACHE_VERSION + "/document/versions.json";
const DOC_META_KEY = "https://dl.edge-cache/" + CACHE_VERSION + "/document/versions.meta.json";
${extract('edgeCache')}
${extract('readDocMeta')}
${extract('writeDocMeta')}
${extract('readHeldDocument')}
${extract('countDocumentRead')}
${extract('documentDoorBound')}
${extract('documentRevalidateBound')}
${extract('documentKeepCeiling')}
var DOC_INFLIGHT = null;
${extract('fetchDocument')}
${extract('fetchDocumentOnce')}
${extract('documentRows')}
return { documentRows, DOC_KEY, DOC_META_KEY };
`;

const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

// One location: a Cache keyed by URL, so the document and the record of when it was confirmed are separate
// entries exactly as they are in a real edge cache.
function makeLocation({ doc = null, confirmedSecondsAgo = null, etag = '"etag-1"', origin = 'ok', freshDoc = null } = {}) {
  const store = new Map();
  if (doc) store.set('DOC', { text: JSON.stringify(doc), headers: { 'content-type': 'application/json' } });
  if (doc && confirmedSecondsAgo !== null) {
    store.set('META', { text: JSON.stringify({ fetched_at: Date.now() - confirmedSecondsAgo * 1000, etag, door_bound_ms: 300000 }), headers: { 'content-type': 'application/json' } });
  }
  const caches = {
    default: {
      async match(k) {
        const key = typeof k === 'string' ? k : k.url;
        const slot = key === caches.default.docKey ? 'DOC' : key === caches.default.metaKey ? 'META' : null;
        const v = slot && store.get(slot);
        return v ? new Response(v.text, { headers: v.headers }) : undefined;
      },
      async put(k, res) {
        const key = typeof k === 'string' ? k : k.url;
        const slot = key === caches.default.docKey ? 'DOC' : key === caches.default.metaKey ? 'META' : null;
        if (slot) store.set(slot, { text: await res.clone().text(), headers: Object.fromEntries(res.headers) });
      }
    }
  };
  const state = { fetches: 0, conditional: 0, docKey: null, metaKey: null };
  const fetchImpl = async (url, opts) => {
    state.fetches += 1;
    const headers = (opts && opts.headers) || {};
    if (headers['if-none-match']) state.conditional += 1;
    if (origin === 'fail') throw new Error('origin stalled');
    if (origin === 'hang') {
      return new Promise((resolve, reject) => {
        const sig = opts && opts.signal;
        if (!sig) return;
        if (sig.aborted) return reject(new Error('aborted'));
        sig.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
    }
    if (origin === 'not-modified' && headers['if-none-match'] === etag) return new Response(null, { status: 304 });
    const next = freshDoc || doc || { generated: new Date().toISOString(), products: [] };
    return new Response(JSON.stringify(next), { status: 200, headers: { etag, 'content-type': 'application/json' } });
  };
  const env = { DL_ANALYTICS: { points: [], writeDataPoint(p) { this.points.push(p); } } };
  const factory = new Function('caches', 'fetch', body);
  const mod = factory(caches, fetchImpl);
  caches.default.docKey = mod.DOC_KEY;
  caches.default.metaKey = mod.DOC_META_KEY;
  return { read: (refresh) => mod.documentRows(env, refresh), state, env, store };
}

const cases = [];
function check(name, fn) { cases.push({ name, fn }); }

/* THREE MINUTES, NOT ONE. A copy a minute old is inside both the old 90-second bound and the stated one, so a
   case built on it passes against the code before the change and proves nothing. Three minutes is where the two
   rules disagree, and it is not exactly on a boundary: five minutes is exactly 300 seconds and flaked on the few
   milliseconds between building the timestamp and reading it. */
// THE STRICTER BOUND WINS, AND THIS IS THE CASE THAT MEASURES IT. Until 2026-12-25 a document declaring a
// 300-second silence licensed this worker to serve a copy for 300 seconds; the door's own 90-second floor was
// taken as a maximum instead of a minimum, so the looser promise won. A copy confirmed 3 minutes ago is now
// re-read even under a 300-second stated bound, and one confirmed a minute ago is still held.
check('a copy confirmed three minutes ago is re-read even under a 300-second stated bound, because the door bound is the stricter one', async () => {
  const stored = { generated: minutesAgo(3), staleAfter: minutesAgo(-87), doorMaxAgeSeconds: 300, products: [{ product: 'x', platforms: {} }] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 3 * 60 });
  const read = await loc.read(false);
  if (loc.state.fetches === 0) return 'answered from a copy confirmed 3 minutes ago under a 300-second bound: the stricter bound was not applied';
  if (!read.ok) return 'the re-read did not answer';
  return null;
});

check('a copy confirmed a minute ago is held and the origin is not asked', async () => {
  const stored = { generated: minutesAgo(1), staleAfter: minutesAgo(-89), doorMaxAgeSeconds: 300, products: [{ product: 'x', platforms: {} }] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 60 });
  const read = await loc.read(false);
  if (loc.state.fetches !== 0) return `asked the origin ${loc.state.fetches} time(s) for a copy confirmed a minute ago, inside the 90-second floor`;
  if (!read.ok || read.doc.generated !== stored.generated) return 'returned a document that is not the stored copy';
  return null;
});

check('a burst of fifty after a confirmation costs nothing', async () => {
  const stored = { generated: minutesAgo(3), doorMaxAgeSeconds: 300, products: [] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 60 });
  const reads = await Promise.all(Array.from({ length: 50 }, () => loc.read(false)));
  if (loc.state.fetches !== 0) return `fifty reads in one location asked the origin ${loc.state.fetches} time(s)`;
  if (!reads.every((r) => r.ok)) return 'a read in the burst did not answer';
  return null;
});

check('a copy older than the stated bound is replaced - the 2026-12-20 shape', async () => {
  const stored = { generated: minutesAgo(20), staleAfter: minutesAgo(-70), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.85' } } }] };
  const fresh = { generated: new Date().toISOString(), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.86' } } }] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 20 * 60, freshDoc: fresh });
  const read = await loc.read(false);
  if (loc.state.fetches !== 1) return `asked the origin ${loc.state.fetches} time(s) instead of once for a copy 20 minutes old under a 300-second bound`;
  if (!read.ok || read.doc.generated === stored.generated) return 'kept the superseded copy';
  const tag = read.doc.products[0].platforms.android.tag;
  if (tag !== 'lucid-android-v1.10.86') return `answered ${tag} after the document had moved to 1.10.86`;
  return null;
});

check('a document stating no bound keeps the 90-second floor', async () => {
  const stored = { generated: minutesAgo(5), staleAfter: minutesAgo(-85), products: [] };
  const fresh = { generated: new Date().toISOString(), products: [] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 5 * 60, freshDoc: fresh });
  const read = await loc.read(false);
  if (loc.state.fetches !== 1) return `asked the origin ${loc.state.fetches} time(s) for a copy 5 minutes old with no stated bound and a 90-second floor`;
  if (!read.ok || read.doc.generated === stored.generated) return 'kept a copy older than the floor';
  return null;
});

check('a bound longer than the ceiling is clamped rather than pinning a stale copy for a day', async () => {
  const stored = { generated: minutesAgo(400), staleAfter: minutesAgo(-500), doorMaxAgeSeconds: 86400, products: [] };
  const fresh = { generated: new Date().toISOString(), products: [] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 400 * 60, freshDoc: fresh });
  const read = await loc.read(false);
  if (loc.state.fetches !== 1) return `a stated 86400-second bound pinned a 400-minute-old copy: origin asked ${loc.state.fetches} time(s)`;
  return null;
});

check('a location that has never confirmed the copy reads the origin once', async () => {
  const stored = { generated: new Date().toISOString(), doorMaxAgeSeconds: 300, products: [] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: null });
  await loc.read(false);
  if (loc.state.fetches !== 1) return `a copy with no confirmation record was trusted without one: ${loc.state.fetches} origin read(s)`;
  return null;
});

check('a revalidation is conditional and a 304 keeps the held copy', async () => {
  const stored = { generated: minutesAgo(20), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.85' } } }] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 20 * 60, origin: 'not-modified' });
  const read = await loc.read(false);
  if (loc.state.fetches !== 1) return `expected one revalidation, got ${loc.state.fetches}`;
  if (loc.state.conditional !== 1) return 'the revalidation carried no If-None-Match';
  if (!read.ok || read.doc.generated !== stored.generated) return 'a 304 did not keep the held copy';
  if (!read.revalidated) return 'a 304 was not reported as a revalidation';
  return null;
});

check('an origin that cannot be read leaves the held copy answering, with the reason on it', async () => {
  const stored = { generated: minutesAgo(20), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.85' } } }] };
  const loc = makeLocation({ doc: stored, confirmedSecondsAgo: 20 * 60, origin: 'fail' });
  const read = await loc.read(false);
  if (!read.ok) return 'a held copy did not answer when the origin failed';
  if (!read.stale) return 'the answer did not say it was stale';
  if (!/origin stalled|did not answer/.test(read.refresh_error || '')) return 'the answer did not say why';
  return null;
});

check('an origin that hangs is cut off at the ceiling instead of holding the request open', async () => {
  const loc = makeLocation({ doc: null, origin: 'hang' });
  const started = Date.now();
  const read = await loc.read(false);
  const took = Date.now() - started;
  if (read.ok) return 'a hanging origin produced an answer';
  if (took > DOC_FETCH_TIMEOUT_MS + 1500) return `the read took ${took}ms against a ${DOC_FETCH_TIMEOUT_MS}ms ceiling`;
  if (!/did not answer within/.test(read.error || '')) return `the failure did not name the ceiling: ${read.error}`;
  return null;
});

check('a burst of cold reads in one location makes one origin read, not one each', async () => {
  const loc = makeLocation({ doc: null });
  const reads = await Promise.all(Array.from({ length: 12 }, () => loc.read(false)));
  if (loc.state.fetches !== 1) return `twelve concurrent cold reads asked the origin ${loc.state.fetches} time(s)`;
  if (!reads.every((r) => r.ok)) return 'a read in the cold burst did not answer';
  if (!reads.every((r) => r.doc && r.doc.generated)) return 'a read in the cold burst answered without the document';
  return null;
});

let failed = 0;
for (const c of cases) {
  const why = await c.fn();
  if (why) { console.log(`FAIL  ${c.name} -> ${why}`); failed += 1; } else console.log(`ok    ${c.name}`);
}
clearInterval(keepalive);
console.log(`door-copy-age: ${failed ? `FAIL (${failed} of ${cases.length})` : `PASS (${cases.length} cases against ${workerPath})`}`);
process.exit(failed ? 1 : 0);
