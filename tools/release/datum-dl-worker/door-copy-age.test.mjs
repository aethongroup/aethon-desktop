#!/usr/bin/env node
// How long may the door answer from a copy of the document?
//
// The rule under test: a copy is replaced when its own `generated` stamp is older than the bound the DOCUMENT
// states (doorMaxAgeSeconds), with the door's old 90-second constant as the floor for a document that states
// nothing. The case that makes this test worth writing is 2026-12-20, when /version/lucid/android answered
// 1.10.85 for over ten minutes after the document carried 1.10.86 - the copy was taken before a generation and
// nothing replaced it, because the bound then in force was a promise about silence rather than about the copy.
//
// The functions are extracted from the worker's own source text and run here, so this cannot pass against a
// copy that has drifted from what deploys. Run it against the file before a change to see a case fail:
//   node tools/release/datum-dl-worker/door-copy-age.test.mjs
//   node tools/release/datum-dl-worker/door-copy-age.test.mjs --worker /tmp/worker-before.js
//
// Exit 0 all cases landed, 1 a case landed wrong, 3 the source could not be read or a function was missing
// (a case that could not run is not a pass).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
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
  const from = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return source.slice(start, i);
}

for (const fn of ['documentRows', 'cachedJson', 'edgeCache']) {
  if (!extract(fn)) { console.log(`COULD-NOT-MEASURE the worker source has no ${fn}(), so the copy-age rule was not read`); process.exit(3); }
}
const maxAgeConst = /var\s+DOC_MAX_AGE_MS\s*=\s*([0-9*\s]+);/.exec(source);
if (!maxAgeConst) { console.log('COULD-NOT-MEASURE the worker source states no DOC_MAX_AGE_MS, so the floor is unknown'); process.exit(3); }
const DOC_MAX_AGE_MS = eval(maxAgeConst[1]);

const body = `
const DOC_ORIGIN = "https://datum-dl.pages.dev";
const CACHE_VERSION = "v-test";
const DOC_MAX_AGE_MS = ${DOC_MAX_AGE_MS};
var CACHE_PUT_FAILURES = 0, CACHE_PUT_LAST = null;
${extract('edgeCache')}
${extract('cachedJson')}
${extract('documentRows')}
return documentRows;
`;

let fetchCalls = 0;
function makeEnv(storedDoc, freshDoc) {
  fetchCalls = 0;
  const caches = {
    default: {
      match: async () => (storedDoc ? new Response(JSON.stringify(storedDoc), { headers: { 'content-type': 'application/json' } }) : undefined),
      put: async () => {},
    },
  };
  const fetch = async () => { fetchCalls += 1; return new Response(JSON.stringify(freshDoc), { headers: { 'content-type': 'application/json' } }); };
  const factory = new Function('caches', 'fetch', body);
  return factory(caches, fetch);
}

const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
const cases = [];
function check(name, fn) { cases.push({ name, fn }); }

/* FIVE MINUTES, NOT ONE. A copy a minute old is inside both the old 90-second bound and the new stated one, so a
   case built on it passes against the code before the change and proves nothing - which is what the first version
   of this file did. Three minutes is the age at which the two rules disagree (90 seconds says replace, 300 says hold), and it is not
   exactly on the boundary - the first attempt used five minutes, which is exactly 300 seconds and flaked on the few
   milliseconds that pass between building the timestamp and reading it. */
check('a copy inside the stated bound is held and the origin is not asked', async () => {
  const stored = { generated: minutesAgo(3), staleAfter: minutesAgo(-87), doorMaxAgeSeconds: 300, products: [{ product: 'x', platforms: {} }] };
  const fresh = { generated: new Date().toISOString(), products: [] };
  const read = await makeEnv(stored, fresh)(null, false);
  if (fetchCalls !== 0) return `asked the origin ${fetchCalls} time(s) for a copy that is 3 minutes old under a 300-second bound`;
  if (!read.ok || read.doc.generated !== stored.generated) return 'returned a document that is not the stored copy';
  return null;
});

check('a copy older than the stated bound is replaced - the 2026-12-20 shape', async () => {
  const stored = { generated: minutesAgo(20), staleAfter: minutesAgo(-70), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.85' } } }] };
  const fresh = { generated: new Date().toISOString(), doorMaxAgeSeconds: 300, products: [{ product: 'lucid', platforms: { android: { tag: 'lucid-android-v1.10.86' } } }] };
  const read = await makeEnv(stored, fresh)(null, false);
  if (fetchCalls !== 1) return `asked the origin ${fetchCalls} time(s) instead of once for a copy 20 minutes old under a 300-second bound`;
  if (!read.ok || read.doc.generated === stored.generated) return 'kept the superseded copy';
  const tag = read.doc.products[0].platforms.android.tag;
  if (tag !== 'lucid-android-v1.10.86') return `answered ${tag} after the document had moved to 1.10.86`;
  return null;
});

check('a document stating no bound keeps the 90-second floor', async () => {
  const stored = { generated: minutesAgo(5), staleAfter: minutesAgo(-85), products: [] };
  const fresh = { generated: new Date().toISOString(), products: [] };
  const read = await makeEnv(stored, fresh)(null, false);
  if (fetchCalls !== 1) return `asked the origin ${fetchCalls} time(s) for a copy 5 minutes old with no stated bound and a 90-second floor`;
  if (!read.ok || read.doc.generated === stored.generated) return 'kept a copy older than the floor';
  return null;
});

check('a bound longer than the ceiling is clamped rather than pinning a stale copy for a day', async () => {
  const stored = { generated: minutesAgo(400), staleAfter: minutesAgo(-500), doorMaxAgeSeconds: 86400, products: [] };
  const fresh = { generated: new Date().toISOString(), products: [] };
  const read = await makeEnv(stored, fresh)(null, false);
  if (fetchCalls !== 1) return `a stated 86400-second bound pinned a 400-minute-old copy: origin asked ${fetchCalls} time(s)`;
  return null;
});

let failed = 0;
for (const c of cases) {
  const why = await c.fn();
  if (why) { console.log(`FAIL  ${c.name} -> ${why}`); failed += 1; } else console.log(`ok    ${c.name}`);
}
console.log(`door-copy-age: ${failed ? `FAIL (${failed} of ${cases.length})` : `PASS (${cases.length} cases against ${workerPath})`}`);
process.exit(failed ? 1 : 0);
