// The night the door broke: GitHub's matching-refs answered 403 on an exhausted shared token, and
// /latest/<product>/<os> answered 500 to people trying to install three products. The handler read the
// failure body with await resolved.text() to find out why, then returned that same Response - and a
// Response whose body has been read cannot be returned. So the one path written to keep the door open
// while GitHub is busy was the path that slammed it.
//
// The assertion is the body, not the status: a returned Response with a disturbed body still has a
// status, and reading it throws. Every answer below must be readable, and must still say why.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';
let failures = 0;
const ok = (cond, name, detail) => {
  if (!cond) { failures++; console.log('FAIL  ' + name + ' :: ' + (detail || '')); }
  else console.log('pass  ' + name + (detail ? ' :: ' + detail : ''));
};

// Every upstream call fails the way an exhausted token fails.
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  return new Response(JSON.stringify({ message: 'API rate limit exceeded for user ID 1.' }),
    { status: 403, headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '0' } });
};
// No last complete answer exists, which is the case that reaches the final fallthrough.
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-worker-consumed-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const mod = await import('file://' + tmp);
const worker = mod.default;
const ORIGIN = 'https://aethon-dl.example.workers.dev';

async function ask(p) {
  const res = await worker.fetch(new Request(ORIGIN + p), {}, { waitUntil() {} });
  let body = '';
  let readError = null;
  try { body = await res.text(); } catch (e) { readError = e; }
  let json = null;
  try { json = JSON.parse(body); } catch (e) { json = null; }
  return { status: res.status, body, json, readError };
}

/* The property this case exists for is not the number: it is that a consumer can tell "could not ask"
   from "nothing published". The body carries that distinction and the status carries it too, but the
   numbers moved on purpose - /version answers 503 could_not_check when the release feed cannot be read,
   which is a more precise sentence than a 502 lookup_failed.
   Updated again on 2026-12-13, when /latest stopped calling GitHub at all: it reads the generated
   document and nothing else, so with every upstream call refused the document is unreadable and the
   route answers 503 document_unreadable. That is the same property this file exists for - a consumer
   can tell "could not read the row" from "nothing is published" - expressed on the route's new path.
   A test that expects a status the route deliberately stopped sending teaches everyone to ignore the
   colour, so the expectation moves with the policy and the reason is written here.
   Updated once more on 2026-12-24: /version no longer walks the release list at all, so an unreadable
   document is a recorded miss - 404 document_missing with the reason - rather than a 503 could_not_check.
   The property is unchanged: a consumer can still tell "the row was not read" from "nothing is published". */
const NOT_AN_ANSWER = ['lookup_failed', 'could_not_check', 'document_unreadable', 'document_missing'];
for (const p of ['/latest/orion/windows', '/latest/nur/android', '/version/orion/windows']) {
  const r = await ask(p);
  ok(!r.readError, p + ' returns a body that can still be read', r.readError ? String(r.readError.message || r.readError) : r.body.slice(0, 120));
  const recordedMiss = !!r.json && r.json.error === 'document_missing';
  ok(r.status === 502 || r.status === 503 || (recordedMiss && r.status === 404), p + ' answers a failure status rather than a 500 when the token is exhausted', 'status ' + r.status);
  ok(!!r.json && NOT_AN_ANSWER.includes(r.json.error), p + ' says it could not ask, so a consumer can tell that from "nothing published"', r.body.slice(0, 200));
  ok(!!r.json && r.json.error !== 'no_release' && r.json.error !== 'not_available', p + ' does not report the product as absent when the question could not be asked', r.body.slice(0, 200));
}

fs.unlinkSync(tmp);
console.log(failures ? '\n' + failures + ' FAILED' : '\nall consumed-body checks passed');
process.exit(failures ? 1 : 0);
