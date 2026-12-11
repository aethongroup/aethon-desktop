/* The cases that matter: a match that names its deployment, a live script the record does not name,
 * and a record that names nothing. Each one asserts on the sentence a person reads in the log. */
import { describeDeployment } from './console-deployment.mjs';

const A = 'a'.repeat(64), B = 'b'.repeat(64);
const cases = [];
function check(name, got, want) {
  const ok = want.every((s) => got.includes(s));
  cases.push({ name, ok, got });
}

const prov = { worker: { sha256: A, bytes: 1000, fetched_by: 'read from the Cloudflare API by console-provenance-record.yml after deploy run 48760708554; ...' }, history: [] };

check('the live bytes are the recorded deployment', describeDeployment(prov, A, 1000).line, ['48760708554', 'the live bytes are the ones', 'sha256 ' + A.slice(0, 12)]);
check('live bytes newer than the record', describeDeployment(prov, B, 1001).line, ['not the ones', '48760708554', A.slice(0, 12), B.slice(0, 12)]);
check('no record at all', describeDeployment({}, B, 1).line, ['unknown', 'names no deployment']);
check('record without a run id still names the sha', describeDeployment({ worker: { sha256: A, bytes: 1 } }, A, 1).line, ['does not name by run id', 'the live bytes are the ones']);

let bad = 0;
for (const c of cases) {
  console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + '\n      ' + c.got);
  if (!c.ok) bad++;
}
if (bad) { console.log(`${bad} of ${cases.length} cases failed`); process.exit(1); }
console.log(`console-deployment: ${cases.length} cases pass`);
