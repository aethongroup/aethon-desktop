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

for (const p of ['/latest/orion/windows', '/latest/nur/android', '/version/orion/windows']) {
  const r = await ask(p);
  ok(!r.readError, p + ' returns a body that can still be read', r.readError ? String(r.readError.message || r.readError) : r.body.slice(0, 120));
  ok(r.status === 502, p + ' answers 502 rather than 500 when the token is exhausted', 'status ' + r.status);
  ok(!!r.json && r.json.error === 'lookup_failed', p + ' still says lookup_failed, so a consumer can tell "could not ask" from "nothing published"', r.body.slice(0, 200));
}

fs.unlinkSync(tmp);
console.log(failures ? '\n' + failures + ' FAILED' : '\nall consumed-body checks passed');
process.exit(failures ? 1 : 0);
