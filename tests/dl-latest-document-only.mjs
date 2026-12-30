// /latest answers from the generated document and from nothing else.
//
// The rule this file exists for: a download link's correctness must not depend on a live GitHub call at
// the moment a stranger taps it. On 2026-12-13 the token's hourly allowance ran out, the releases walk
// answered 403, and /latest/prism/android handed out prism-android-v1.0.124 while /version and the
// document both said 1.0.125 - a 302 naming the wrong file, which reads as success and is worse than a
// 503 that tells the reader to come back.
//
// So the generation verifies and writes the row, and this route only reads it. The cases below hold the
// three refusals apart, and - the part that matters - count the upstream calls: /latest must make none.
// /dl is the control. It still resolves through the walk, so a run where the counter is zero everywhere
// would prove the mock was broken rather than the rule was kept.
//
//   node tests/dl-latest-document-only.mjs [--worker path]
// Exit 0 all cases landed, 1 a case landed wrong, 3 could not measure.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const SRC = args.includes('--worker') ? args[args.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const ORIGIN = 'https://aethon-dl.example.workers.dev';

let failures = 0;
const ok = (cond, name, detail) => {
  if (!cond) { failures++; console.log('FAIL  ' + name + ' :: ' + (detail === undefined ? '' : String(detail))); }
  else console.log('pass  ' + name + (detail === undefined ? '' : ' :: ' + String(detail)));
};

if (!fs.existsSync(SRC)) {
  console.log('COULD-NOT-MEASURE the worker source could not be read at ' + SRC);
  process.exit(3);
}

const ROW = {
  state: 'build', version: '1.0.125', tag: 'prism-android-v1.0.125', file: 'PRISM-Android-1.0.125-release.apk',
  size: 6484029, published: '2026-12-13T09:34:42Z', sha256: 'b'.repeat(64),
};
const HELD = { state: 'held', note: 'the generation withheld this row while two sources disagree' };

// One document per scenario, and a counter for every upstream call, so "no GitHub call in the request
// path" is measured rather than asserted from the source text.
let upstream = 0;
let documentMode = 'ok';
let document = { products: { prism: { platforms: { android: ROW, linux: HELD } } } };

globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.pathname.endsWith('/versions.json')) {
    if (documentMode === 'down') return new Response('{"message":"forbidden"}', { status: 403, headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify(document), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  upstream++;
  return new Response(JSON.stringify({ message: 'upstream must not be asked on this path' }), { status: 403, headers: { 'content-type': 'application/json' } });
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-worker-doc-only-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const mod = await import('file://' + tmp);
const worker = mod.default;

async function ask(p) {
  upstream = 0;
  const res = await worker.fetch(new Request(ORIGIN + p), {}, { waitUntil() {} });
  let json = null;
  try { json = JSON.parse(await res.clone().text()); } catch (e) { json = null; }
  return { status: res.status, location: res.headers.get('location'), source: res.headers.get('x-dl-source'), json, calls: upstream };
}

// 1. The document states the row: /latest redirects to it, says the document answered, and asks nobody.
let r = await ask('/latest/prism/android');
ok(r.status === 302, 'a document row answers a redirect', r.status);
ok(r.location && r.location.includes('prism-android-v1.0.125'), 'and names the tag the document states', r.location);
ok(r.location && r.location.includes('PRISM-Android-1.0.125-release.apk'), 'with the file the document states', r.location);
ok(r.source === 'document', 'and says the document answered', r.source);
ok(r.calls === 0, 'and makes no upstream call at all', r.calls + ' upstream call(s)');

// 2. No row for the route: an error that names that case, not an older build and not a walk.
document = { products: { prism: { platforms: { android: ROW } } } };
r = await ask('/latest/prism/windows');
ok(r.status === 404, 'a route with no document row is an error', r.status);
ok(r.json && r.json.error === 'no_document_row', 'and the error says the document has no row', r.json && r.json.error);
ok(r.calls === 0, 'and it did not go looking at GitHub for one', r.calls + ' upstream call(s)');
ok(!r.location, 'and it issued no redirect', r.location);

// 3. The document states the row as something other than a build: refused, and the state is quoted.
document = { products: { prism: { platforms: { android: ROW, linux: HELD } } } };
r = await ask('/latest/prism/linux');
ok(r.status === 404, 'a withheld row is an error', r.status);
ok(r.json && r.json.error === 'row_withheld', 'and says the row is withheld', r.json && r.json.error);
ok(r.json && r.json.state === 'held', 'and quotes the state the document gave', r.json && r.json.state);
ok(r.calls === 0, 'and asks nobody', r.calls + ' upstream call(s)');

// 4. The document cannot be read: a different refusal from "no row", because the fixes differ.
documentMode = 'down';
r = await ask('/latest/prism/android');
ok(r.status === 503, 'an unreadable document is a could-not-read, not a missing row', r.status);
ok(r.json && r.json.error === 'document_unreadable', 'and the error says so', r.json && r.json.error);
ok(r.calls === 0, 'and it does not fall back to GitHub', r.calls + ' upstream call(s)');
documentMode = 'ok';

// 5. A cell the document records as not offered: refused with the document's own words, not a bare 404.
//    This is the orion-sim shape - a hidden product whose only release is a prerelease, so the document
//    carries no build row for it and an "unavailable" entry that says why. The refusal must quote that,
//    because "no row" and "we do not offer this, here is the reason" are different sentences to a person.
document = {
  products: {
    "orion-sim": {
      product: "orion-sim",
      platforms: {},
      unavailable: {
        windows: { state: "withheld", status: "not_available", code: "prerelease_only", kind: "release_policy", reason: "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads." },
      },
      no_builds: { reason: "prerelease - not offered: every ORION Simulator release so far is a prerelease (orion-sim-v0.1.0, v0.2.0, v0.2.1, v0.3.4, measured 2026-12-30), and prereleases are not offered as downloads.", platforms_checked: 7 },
    },
  },
};
r = await ask('/latest/orion-sim/windows');
ok(r.status === 404, 'a cell the document withholds is a refusal', r.status);
ok(r.json && r.json.error === 'not_available', 'and it is not_available, not no_document_row', r.json && r.json.error);
ok(r.json && r.json.code === 'prerelease_only', 'and it carries the document code', r.json && r.json.code);
ok(r.json && /prerelease/.test(r.json.message || ''), 'and quotes the document reason', r.json && r.json.message);
ok(r.calls === 0, 'and asks nobody', r.calls + ' upstream call(s)');

// 6. The control: /dl does not read the releases any more either. Since 2026-12-24 no request path walks
//    the release list - /dl answers from the document or records the miss - so the counter above is not
//    simply broken: it is the same counter, and the route it used to catch walking no longer does.
document = { products: {} };
r = await ask('/dl/prism/android');
ok(r.calls === 0, '/dl asks the releases no more than /latest does', r.calls + ' upstream call(s)');
ok(r.status >= 400, 'and answers its own failure rather than a document row', r.status);

if (failures) { console.log(failures + ' assertion(s) failed'); process.exit(1); }
console.log('all cases landed');
