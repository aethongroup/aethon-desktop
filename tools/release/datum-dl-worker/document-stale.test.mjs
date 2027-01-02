// The two routes that answer from the same document must not disagree about whether it is stale.
//
// Measured 2026-12-24 on the served bundle: /version/<product> parsed the document's staleAfter and refused
// with 503 document_stale once it passed; /version/<product>/<os> parsed nothing and answered the row as
// though the document were fresh. One document, two verdicts, and which one an app got depended on the path
// it called. The fix is one function that decides, asked by every route; this test is the thing that keeps
// it that way.
//
// The planted case is the one that cannot be produced by accident: a document whose own staleAfter is in the
// past. Both routes must call it stale, and both must report the same generated and the same staleAfter.
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORKER = process.argv[2] || fileURLToPath(new URL('./worker.js', import.meta.url));
const workerPath = path.resolve(WORKER);
if (!existsSync(workerPath)) {
  console.log(`COULD-NOT-RUN: there is no worker at ${workerPath}, so nothing about staleness was measured`);
  process.exit(3);
}

const docWith = ({ generated, staleAfter, forgeVersion = '1.0.59' }) => {
  const doc = {
    generated,
    products: {
      forge: { product: 'forge', label: 'FORGE', platforms: { windows: { state: 'build', version: forgeVersion, tag: 'forge-desktop-v' + forgeVersion, file: 'forge_' + forgeVersion + '_x64-setup.exe', published: '2026-12-23T07:00:00Z' } } },
      ident: { product: 'ident', label: 'IDENT', platforms: {} },
      alhayat: { product: 'alhayat', label: 'Al-Hayat', platforms: {} },
    },
  };
  if (staleAfter !== undefined) doc.staleAfter = staleAfter;
  return doc;
};

async function answer(doc, p) {
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/versions\.json$/.test(url)) return new Response(JSON.stringify(doc), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  };
  const mod = await import(pathToFileURL(workerPath).href + '?doc=' + encodeURIComponent(doc.generated + ':' + (doc.staleAfter || 'none')));
  const res = await mod.default.fetch(new Request('https://aethon-dl.example' + p, { headers: { accept: 'application/json' } }), {}, {});
  let body = null; try { body = await res.json(); } catch { /* not json */ }
  return { status: res.status, body, text: JSON.stringify(body) };
}

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };

/* ---------------------------------------------------------------- the planted case
   A document the generator itself says is past its own staleAfter. */
const aged = docWith({ generated: '2026-12-24T10:00:00.000Z', staleAfter: '2026-12-24T11:30:00.000Z' });
const aggStale = await answer(aged, '/version/forge');
const osStale = await answer(aged, '/version/forge/windows');

check('the aggregate refuses an aged document, and names it stale',
  aggStale.status === 503 && aggStale.body && aggStale.body.error === 'document_stale' && aggStale.body.stale === true,
  aggStale.status + ' ' + aggStale.text.slice(0, 240));
check('the per-OS route answers the aged document instead of refusing (an updater needs a row)',
  osStale.status === 200 && osStale.body && osStale.body.version === '1.0.59',
  osStale.status + ' ' + osStale.text.slice(0, 240));
check('and it says stale: true, so the row it hands out is not passed off as fresh',
  osStale.body && osStale.body.stale === true, osStale.text.slice(0, 240));
check('the two routes report the same generated for one document',
  aggStale.body && osStale.body && aggStale.body.generated === osStale.body.generated && aggStale.body.generated === aged.generated,
  `agg ${aggStale.body && aggStale.body.generated} os ${osStale.body && osStale.body.generated} doc ${aged.generated}`);
check('the two routes report the same staleAfter for one document',
  aggStale.body && osStale.body && aggStale.body.staleAfter === osStale.body.staleAfter && aggStale.body.staleAfter === aged.staleAfter,
  `agg ${aggStale.body && aggStale.body.staleAfter} os ${osStale.body && osStale.body.staleAfter} doc ${aged.staleAfter}`);
/* ---------------------------------------------------------------- the document's own age
   The age must be stated beside the row, not left to the reader's subtraction. The aged fixture above was
   generated on 2026-12-24, so its age is thousands of seconds; the fresh one below is generated now. */
check('the per-OS route states the document\'s age in seconds, beside the row',
  osStale.body && typeof osStale.body.ageSeconds === 'number' && osStale.body.ageSeconds > 3600,
  osStale.text.slice(0, 200));
check('and they do not disagree about the verdict itself',
  !!(aggStale.body && osStale.body) && aggStale.body.stale === osStale.body.stale,
  `agg ${aggStale.body && aggStale.body.stale} os ${osStale.body && osStale.body.stale}`);

/* ---------------------------------------------------------------- a fresh document */
const future = new Date(Date.now() + 90 * 60 * 1000).toISOString();
const fresh = docWith({ generated: new Date().toISOString(), staleAfter: future, forgeVersion: '1.0.60' });
const aggFresh = await answer(fresh, '/version/forge');
const osFresh = await answer(fresh, '/version/forge/windows');

check('a fresh document answers on both routes',
  aggFresh.status === 200 && osFresh.status === 200,
  aggFresh.status + '/' + osFresh.status + ' ' + aggFresh.text.slice(0, 200));
check('and both routes state the same age for one document',
  !!(aggFresh.body && osFresh.body) && typeof aggFresh.body.ageSeconds === 'number' &&
  Math.abs(aggFresh.body.ageSeconds - osFresh.body.ageSeconds) <= 5,
  `agg ${aggFresh.body && aggFresh.body.ageSeconds} os ${osFresh.body && osFresh.body.ageSeconds}`);

check('and both call it fresh, with the same stamp',
  !!(aggFresh.body && osFresh.body) && aggFresh.body.stale === false && osFresh.body.stale === false &&
  aggFresh.body.generated === osFresh.body.generated && aggFresh.body.staleAfter === osFresh.body.staleAfter,
  `agg ${aggFresh.body && aggFresh.body.stale}/${aggFresh.body && aggFresh.body.generated} os ${osFresh.body && osFresh.body.stale}/${osFresh.body && osFresh.body.generated}`);

check('a document generated now states an age near zero, not the staleAfter arithmetic',
  osFresh.body && typeof osFresh.body.ageSeconds === 'number' && osFresh.body.ageSeconds < 120,
  osFresh.text.slice(0, 200));

/* ---------------------------------------------------------------- a document with no deadline
   The field the publish path can drop. It must not become a fleet-wide refusal, and it must not be
   reported as fresh either: a missing value is missing, not passing. stale: null is falsy, so a reader
   that asks `if (stale)` behaves as it did before this field existed, and a reader that wants to tell
   unknown from fresh can. */
const noDeadline = docWith({ generated: new Date().toISOString(), forgeVersion: '1.0.59' });
const aggNone = await answer(noDeadline, '/version/forge');
const osNone = await answer(noDeadline, '/version/forge/windows');

check('a document with no staleAfter still answers on both routes',
  aggNone.status === 200 && osNone.status === 200, aggNone.status + '/' + osNone.status + ' ' + aggNone.text.slice(0, 200));
check('and both report staleAfter: null rather than inventing one',
  !!(aggNone.body && osNone.body) && aggNone.body.staleAfter === null && osNone.body.staleAfter === null,
  `agg ${aggNone.body && aggNone.body.staleAfter} os ${osNone.body && osNone.body.staleAfter}`);
check('and both report stale: null - unknown, not fresh and not stale',
  !!(aggNone.body && osNone.body) && aggNone.body.stale === null && osNone.body.stale === null,
  `agg ${JSON.stringify(aggNone.body && aggNone.body.stale)} os ${JSON.stringify(osNone.body && osNone.body.stale)}`);
const noStamp = docWith({ generated: undefined, staleAfter: undefined, forgeVersion: '1.0.59' });
const osNoStamp = await answer(noStamp, '/version/forge/windows');
check('a document with no generated stamp reports ageSeconds: null - missing, not zero',
  osNoStamp.status === 200 && osNoStamp.body && osNoStamp.body.ageSeconds === null,
  osNoStamp.status + ' ' + osNoStamp.text.slice(0, 200));
check('and the per-OS route still hands out a row, so a dropped field cannot take the fleet down',
  osNone.status === 200 && osNone.body && !!osNone.body.version, osNone.status + ' ' + osNone.text.slice(0, 200));

/* ---------------------------------------------------------------- the bound as a number
   The generator now writes max_age_seconds beside staleAfter, from one constant. This is the consumer half of
   that: a document past its own max_age_seconds must make the aggregate route REFUSE, not warn - a bound
   nobody enforces is the gate-nobody-reads defect in a different hat. The planted document is the one that
   cannot happen by accident: its staleAfter is comfortably in the future while its max_age_seconds has long
   passed, so a reader that still trusts the instant alone answers 200 and this case goes red. */
const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
const farFuture = new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString();
const bounded = docWith({ generated: twoHoursAgo, staleAfter: farFuture, forgeVersion: '1.0.59' });
bounded.max_age_seconds = 3600;
const aggBounded = await answer(bounded, '/version/forge');
const osBounded = await answer(bounded, '/version/forge/windows');
check('a document older than its own max_age_seconds is refused by the aggregate, even though its staleAfter is in the future',
  aggBounded.status === 503 && aggBounded.body && aggBounded.body.error === 'document_stale' && aggBounded.body.stale === true,
  aggBounded.status + ' ' + aggBounded.text.slice(0, 240));
check('and the per-OS route still hands out the row, saying stale: true, so an updater is not taken down',
  osBounded.status === 200 && osBounded.body && osBounded.body.stale === true,
  osBounded.status + ' ' + osBounded.text.slice(0, 240));
const young = docWith({ generated: new Date().toISOString(), staleAfter: farFuture, forgeVersion: '1.0.59' });
young.max_age_seconds = 3600;
const aggYoung = await answer(young, '/version/forge');
check('a document inside its max_age_seconds answers normally', aggYoung.status === 200, aggYoung.status + ' ' + aggYoung.text.slice(0, 200));

/* ---------------------------------------------------------------- the structural guard
   The behavioural cases above cannot stop someone adding a second opinion to a route added later, so the
   source is read too: staleAfter is parsed in exactly one place, and each route that answers from the
   document asks that one function. */
const src = readFileSync(workerPath, 'utf8');
const fnStart = src.indexOf('function documentStaleness(doc)');
const fnEnd = src.indexOf('\n}\n', fnStart);
const fnBody = fnStart >= 0 && fnEnd > fnStart ? src.slice(fnStart, fnEnd) : '';

check('there is one documentStaleness function to ask', fnStart >= 0, 'no function named documentStaleness');
const allReads = (src.match(/doc\.staleAfter/g) || []).length;
const fnReads = (fnBody.match(/doc\.staleAfter/g) || []).length;
check('and every read of the document\'s staleAfter happens inside it',
  fnReads >= 1 && allReads === fnReads,
  `${allReads} read(s) in the source, ${fnReads} of them inside the function`);
check('and no route parses staleAfter for itself',
  !/Date\.parse\(String\((?:read\.doc|doc)\.staleAfter/.test(src),
  'a route still computes staleness on its own');

const sliceBetween = (a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i + 1); return i >= 0 && j > i ? src.slice(i, j) : ''; };
const routes = [
  ['/version/<product>/<os>', sliceBetween('function describeFromReleases', 'function walkAnswer')],
  ['the ident compatibility path', sliceBetween('async function compatibilitySelection', 'async function compatibilityResponse')],
  ['/version/<product>', sliceBetween('async function handle', 'export default')],
];
for (const [name, body] of routes) {
  check(`${name} asks documentStaleness rather than deciding for itself`,
    body.length > 0 && body.includes('documentStaleness('), body ? 'no call in that function' : 'could not find the function');
}

if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
console.log('PASSED: one function decides staleness, both routes carry its verdict, and they agree on the document they were given');
