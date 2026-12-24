#!/usr/bin/env node
// What a person's FIRST click costs, and what it may never cost them.
//
// Measured 2026-12-19 05:41:50 on the live router: a cold /version/cortex/linux read spent 14.630s in TTFB
// (DNS 0.010 + TCP 0.012 + TLS 0.035) and the read immediately after spent 0.077s. The 14.6 seconds were
// the cold invocation paying a release-list read whose own ceiling is 8000ms. The first answer to that was
// a bounded cross-check; the answer since 2026-12-24 is that there is no cross-check at all. Measured
// 2026-12-23 from the account's request table, the bounded check still cost 44,015 GitHub GraphQL requests
// in a day with 42,210 abandoned at the eight-second ceiling, so the bound ended the waiting and not the
// read. /version now answers the document's row and never asks GitHub.
//
// So this file holds the stronger rule, and the assertions below moved with it on purpose: a first click
// never pays for a release-list read, the answer says cross_check "not_run" rather than pretending a check
// happened, there is no background read left running for the next caller, and no trace entry claims a read
// that was never made. A test that asserts a mechanism the worker deliberately removed teaches the next
// reader that the removal was a mistake, so the mechanism is gone from here too.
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

// --- case 1: the answer never waits, because there is nothing to wait for ---------------------------
mode = 'silent';
const silent = await ask('?trace=1&cb=' + Date.now());
check('the answer arrives in well under a second', silent.ms < 2000, silent.ms + 'ms');
check('it is the row the document states', silent.body.version === '5.85.0' && silent.body.tag === 'cortex-desktop-v5.85.0', 'version ' + silent.body.version);
check('and it says the cross-check was not run rather than pretending it answered', silent.body.cross_check === 'not_run', String(silent.body.cross_check));
check('it does not claim document_behind on evidence it never read', silent.body.document_behind === undefined, String(silent.body.document_behind));
check('and nothing is left running behind the answer', silent.waits.length === 0, silent.waits.length + ' background read(s)');
check('the trace names no release-list read, because none was made', Array.isArray(silent.body._trace) && !silent.body._trace.some((t) => t.read === 'newest-tag'), JSON.stringify(silent.body._trace));

// --- case 2: a feed that would answer changes nothing, because it is never asked ---------------------
mode = 'answering';
const answered = await ask('?trace=1&cb=' + Date.now());
check('a feed that would answer still leaves the document row alone', answered.body.version === '5.85.0' && answered.body.cross_check === 'not_run', String(answered.body.cross_check));
check('and no document_behind, which would be a claim about a read that did not happen', answered.body.document_behind === undefined, String(answered.body.document_behind));

console.log(failures === 0
  ? 'dl-cold-path-budget: PASS (the answer never waits on a release-list read, because it never makes one)'
  : 'dl-cold-path-budget: FAIL (' + failures + ' case(s))');
process.exit(failures === 0 ? 0 : 1);
