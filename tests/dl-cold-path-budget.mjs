#!/usr/bin/env node
// What a person's FIRST click costs, when the cross-check behind it does not answer.
//
// Measured 2026-12-19 05:41:50 on the live router: a cold /version/cortex/linux read spent 14.630s in TTFB
// (DNS 0.010 + TCP 0.012 + TLS 0.035) and the read immediately after spent 0.077s. The 14.6 seconds were
// the cold invocation paying a release-list read whose own ceiling is 8000ms. This case holds the rule that
// replaced it: the row the document states is served, the newest-tag cross-check gets a bounded wait, and
// when the check does not answer the answer goes out marked cross_check "not_answered".
//
// THE CHECK IS NOT TAKEN ON THE REQUEST PATH ANY MORE (2026-12-23). The second opinion - a GitHub read of
// the release list, bounded, to decide whether to annotate document_behind - is gone from /version: the
// generator reads the release list when it writes the document, and a GitHub read inside a request turned a
// cache hit into an edge 504 whenever GitHub was slow (9,217 of them in 15 hours, one anonymous caller).
// So these cases now assert the absence rather than the fallback, inverted on purpose: cross_check is
// "not_run" with a note naming the generator, no background read is left behind, the trace names the
// document and nothing else, and a response that ever names an observed tag again fails here.
//
// WHAT THE FALLBACK IS, stated here because it decides whether a fallback is allowed at all: the
// cross-check cannot change the version this route serves. It reads the release list only to decide whether
// to ADD document_behind (and, when the document is behind, the observed tag beside the same row). So the
// fallback serves the same answer, with an annotation missing, and says which annotation is missing. It is
// never a lesser version and never a guess that the person is current.
//
// Run it against the file:
//   node tests/dl-cold-path-budget.mjs
// And against a version without the bound, to see it go red:
//   node tests/dl-cold-path-budget.mjs --worker /tmp/worker-before.js
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = process.argv.includes('--worker') ? process.argv[process.argv.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
if (!fs.existsSync(SRC)) { console.error('FAIL: no worker at ' + SRC); process.exit(1); }

const DOC = {
  generated: '2026-12-19T00:00:00Z',
  products: {
    cortex: {
      platforms: {
        mac: { state: 'build', version: '5.85.0', tag: 'cortex-desktop-v5.85.0', file: 'CORTEX-5.85.0-arm64.dmg', size: 1 },
      },
    },
  },
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/* The release list: silent, and silent in the way the real one is silent when it is slow - the worker's
   own AbortSignal.timeout(8000) is what ends it in production, so this stub honours the signal instead of
   hanging forever and leaving a timer behind. */
function hangUntilAborted(init) {
  return new Promise((resolve, reject) => {
    const sig = init && init.signal;
    if (sig && sig.aborted) return reject(new Error('aborted'));
    if (sig) sig.addEventListener('abort', () => reject(new Error('the release list did not answer')), { once: true });
  });
}

let mode = 'silent';
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.pathname.endsWith('/versions.json')) return json(DOC);
  if (u.hostname === 'api.github.com') {
    if (mode === 'silent') return hangUntilAborted(init);
    // A cross-check that answers, carrying no tag of this family: the document is not behind.
    return json({ data: { repository: { releases: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } });
  }
  return json({ message: 'not stubbed: ' + u.href }, 500);
};

const mod = await import(pathToFileURL(path.resolve(SRC)).href);
const worker = mod.default;
if (!worker || typeof worker.fetch !== 'function') { console.error('FAIL: the worker has no fetch handler'); process.exit(1); }

let failures = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log('ok    ' + name + (detail ? ' -> ' + detail : '')); return; }
  failures++;
  console.log('FAIL  ' + name + (detail ? ' -> ' + detail : ''));
};

/* A ceiling on the case itself, so a worker that never answers reads as a failed case with a number
   instead of hanging the gate: the version without the bound answers after its own 8-second abort, and a
   gate that waits forever reports "the job hung", which is not the finding. */
const CASE_CEILING_MS = 9000;
async function ask(qs) {
  const waits = [];
  const env = {};
  const ctx = { waitUntil: (p) => { waits.push(p); } };
  const t0 = Date.now();
  const answer = worker.fetch(new Request('https://router.test/version/cortex/mac' + qs), env, ctx);
  const res = await Promise.race([answer, new Promise((resolve) => setTimeout(() => resolve(null), CASE_CEILING_MS))]);
  const ms = Date.now() - t0;
  if (!res) return { ms, body: {}, status: 0, waits, timedOut: true };
  const body = await res.json();
  return { ms, body, status: res.status, waits, timedOut: false };
}

// --- case 1: the cross-check does not answer -------------------------------------------------------
mode = 'silent';
const silent = await ask('?trace=1&cb=' + Date.now());
check('the answer arrives in well under a second when the cross-check is silent', silent.ms < 2000, silent.ms + 'ms');
check('it is the row the document states', silent.body.version === '5.85.0' && silent.body.tag === 'cortex-desktop-v5.85.0', 'version ' + silent.body.version);
check('and it says the cross-check was not taken rather than pretending it answered', silent.body.cross_check === 'not_run', String(silent.body.cross_check));
check('it does not claim document_behind on evidence it never read', silent.body.document_behind === undefined, String(silent.body.document_behind));
check('no read is left running for the next caller', silent.waits.length === 0, silent.waits.length + ' background read(s) - a read that outlives the response is the defect, not the fallback');
check('the trace names the document and no second opinion', Array.isArray(silent.body._trace) && silent.body._trace.some((t) => t.read === 'document') && !silent.body._trace.some((t) => t.read === 'newest-tag'), JSON.stringify(silent.body._trace));
check('and the response never names an observed tag again', silent.body.observed_tag === undefined && silent.body.observed_version === undefined, JSON.stringify([silent.body.observed_tag, silent.body.observed_version]));

// --- case 2: the cross-check answers, so nothing changes -------------------------------------------
mode = 'answering';
const answered = await ask('?trace=1&cb=' + Date.now());
check('a cross-check that answers still produces the plain row', answered.body.version === '5.85.0' && answered.body.cross_check === 'not_run', String(answered.body.cross_check));
check('and no document_behind when the release list carries no newer tag of the family', answered.body.document_behind === undefined, String(answered.body.document_behind));

console.log(failures === 0
  ? 'dl-cold-path-budget: PASS (the answer never waits on the cross-check, and says so when it is missing)'
  : 'dl-cold-path-budget: FAIL (' + failures + ' case(s))');
process.exit(failures === 0 ? 0 : 1);
