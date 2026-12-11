// One /dl/versions request used to make 48 upstream GitHub calls against Cloudflare's fifty-subrequest
// ceiling, and the count grows with the release feed, so the route answered 500 for every client that
// asked - including ORION's shipped in-app update check. A route that dies by growing is invisible
// until someone asks it, so the count itself is asserted here against the real feed.
//
// Budget: 30. Today's number is 17. The ceiling is 50 and anything approaching it is a warning we
// want in CI rather than in production.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BUDGET = 30;
const SRC = 'tools/release/datum-dl-worker/worker.js';
const realFetch = globalThis.fetch;
let calls = 0;
let saw403 = false;

globalThis.fetch = async (input, init) => {
  calls++;
  const r = await realFetch(input, init);
  if (r && r.status === 403) saw403 = true;
  return r;
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-worker-budget-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;

const env = process.env.GH_TOKEN ? { GH_TOKEN: process.env.GH_TOKEN } : {};
const res = await worker.fetch(new Request('https://dl.example.invalid/dl/versions'), env, { waitUntil() {} });
const body = await res.text();

let failures = 0;
const ok = (cond, what) => { console.log((cond ? 'PASS: ' : 'FAIL: ') + what); if (!cond) failures++; };

/* A run with no GitHub allowance is not a measurement of this route. It used to print
   "the versions table answers 200 on the real feed (got 502)", which sends the next person to the
   Worker when the Worker was never the problem - the same shape as every other red today that named
   the wrong component. COULD-NOT-RUN, exit 3, naming the credential. */
let upstreamRefusal = null;
if (res.status !== 200) {
  try { const j = JSON.parse(body); upstreamRefusal = j && (j.message || j.error) || null; } catch { upstreamRefusal = body.slice(0, 200); }
}
const noCredential = !process.env.GH_TOKEN && !process.env.GITHUB_TOKEN;
if (res.status !== 200 && saw403) {
  console.error('COULD-NOT-RUN: the real release feed answered 403 to this run, so the table could not be read and the subrequest count means nothing. That is a credential or an allowance, not a verdict on the Worker.');
  if (noCredential) console.error('  no GH_TOKEN or GITHUB_TOKEN was set, which is the usual reason.');
  console.error('  set GH_TOKEN (or GITHUB_TOKEN) and run it again.');
  process.exit(3);
}

ok(res.status === 200, 'the versions table answers 200 on the real feed (got ' + res.status + ')');
ok(calls <= BUDGET, 'one /dl/versions request makes at most ' + BUDGET + ' upstream calls (made ' + calls + ')');
if (res.status === 200) {
  let json = null;
  try { json = JSON.parse(body); } catch { /* reported below */ }
  ok(json && json.products && typeof json.products === 'object', 'the body parses and carries a products table');
  ok(json && json.ok === true, 'the table reports ok:true (got ' + (json && json.ok) + ')');
  const table = JSON.stringify((json && json.products) || {});
  ok(!table.includes('orion-sim'), 'no product in the table is offered the Simulator');
  const orion = (json && json.products && json.products.orion) || {};
  // ORION ships a desktop family now, so a Windows entry is expected. What must stay true is that it
  // is ORION's own build and never the Simulator, which the check above already holds table-wide.
  ok(!orion.windows || /orion-desktop-v/.test(JSON.stringify(orion.windows)), "ORION's Windows entry, when it exists, is the desktop family and not another product");
}

fs.unlinkSync(tmp);
console.log(failures ? '\n' + failures + ' FAILED (calls: ' + calls + ')' : '\nall budget checks passed (calls: ' + calls + ')');
process.exit(failures ? 1 : 0);
