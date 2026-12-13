#!/usr/bin/env node
/* Does the console's provenance record describe what production actually serves?
 *
 * The record is written by the deploy lane at upload time. That makes it accurate for deployments that
 * went through that step and blind to every other route: measured 2026-12-12, the console was deployed
 * twice at 23:18 and 23:23 with source "api" in the Cloudflare deployment list, and the record could not
 * have known. A record that only sees the road it owns is not a record of what is live.
 *
 * So this check asks the provider, not the path that wrote the record: it reads the served script and its
 * digest and compares them with ident-console/provenance.json. Three outcomes, and they are not the same:
 *
 *   PASS              - the record names the served bytes
 *   FAIL              - they differ. The served bytes are true and the record is the thing that is wrong:
 *                       correct the record to the served bytes, never the other way round. This check does
 *                       not deploy and does not write anything.
 *   COULD-NOT-MEASURE - the token or the API was unavailable, so nothing was compared. Exit 3.
 *
 * The digest is taken over the script with exactly one trailing newline, which is the shape the record is
 * written in. Hashing the raw bytes here would differ from every record by a newline and name the wrong
 * deployment forever.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const ACCOUNT = process.env.CF_ACCOUNT_ID || '958e5017e0e74e6858938ea978382ae9';
const SCRIPT = process.env.CF_SCRIPT_NAME || 'sentrix';
const TOKEN = process.env.CF_API_TOKEN || '';
const PROV_FILE = process.env.PROVENANCE_FILE || 'ident-console/provenance.json';

/* The same part rule console-drift.mjs uses: the answer is multipart, and exactly one part is the script.
   Two candidates is a refusal, not a guess. */
export function scriptFromAnswer(answer) {
  const text = Buffer.isBuffer(answer) ? answer.toString('utf8') : String(answer);
  const boundary = text.match(/^--([-\w]+)\r?\n/);
  if (!boundary) return { ok: false, why: 'the API answer was not multipart, so the script part could not be found' };
  const parts = [];
  for (const raw of text.split('--' + boundary[1])) {
    const cut = raw.indexOf('\r\n\r\n');
    if (cut < 0) continue;
    const head = raw.slice(0, cut);
    if (!/content-disposition/i.test(head)) continue;
    const name = (head.match(/name="([^"]*)"/) || [])[1] || '';
    const filename = (head.match(/filename="([^"]*)"/) || [])[1] || '';
    let body = raw.slice(cut + 4);
    if (body.endsWith('\r\n')) body = body.slice(0, -2);
    else if (body.endsWith('\n')) body = body.slice(0, -1);
    parts.push({ name, filename, body });
  }
  // Measured 2026-12-13: the answer carries one part, name="worker.js", no filename. The rule matches on
  // either, refuses a source map, and refuses two candidates rather than guessing between them.
  const isScript = (p) => {
    const label = p.filename || p.name || '';
    if (/\.map$/.test(label)) return false;
    return /\.(mjs|js)$/.test(label);
  };
  const scripts = parts.filter(isScript);
  if (scripts.length === 0) return { ok: false, why: 'none of the parts is named as the script', parts };
  if (scripts.length > 1) return { ok: false, why: 'more than one part could be the script', parts };
  return { ok: true, part: scripts[0], parts };
}

export function shaOfRecordShape(script) {
  const shaped = script.endsWith('\n') ? script : script + '\n';
  return { bytes: Buffer.byteLength(shaped, 'utf8'), sha256: crypto.createHash('sha256').update(shaped, 'utf8').digest('hex') };
}

/* The comparison, as one function, so the self-test exercises the same line the real run does. */
export function compare(served, record) {
  if (!record || !record.worker || record.worker.bytes == null || !record.worker.sha256) {
    return { verdict: 'FAIL', why: `the record at ${PROV_FILE} names no worker bytes and sha, so it cannot describe production` };
  }
  if (served.bytes === record.worker.bytes && served.sha256 === record.worker.sha256) {
    return { verdict: 'PASS', why: `the record names the served bytes: ${served.bytes} / ${served.sha256}` };
  }
  return {
    verdict: 'FAIL',
    why: `the served bytes are true and the record is wrong. served ${served.bytes} / ${served.sha256}; record ${record.worker.bytes} / ${record.worker.sha256} (fetched_at ${record.worker.fetched_at || 'unknown'}). Correct the record to the served bytes, never the other way round; a deployment that did not go through the lane is invisible to a record it wrote.`,
  };
}

function selfTest() {
  const good = { worker: { bytes: 11, sha256: 'a'.repeat(64), fetched_at: 'X' } };
  const cases = [
    ['the record names the served bytes', compare({ bytes: 11, sha256: 'a'.repeat(64) }, good), 'PASS'],
    ['the record names different bytes', compare({ bytes: 12, sha256: 'a'.repeat(64) }, good), 'FAIL'],
    ['the record names the same size and a different sha', compare({ bytes: 11, sha256: 'b'.repeat(64) }, good), 'FAIL'],
    ['there is no record at all', compare({ bytes: 11, sha256: 'a'.repeat(64) }, {}), 'FAIL'],
    ['the record has no worker section', compare({ bytes: 11, sha256: 'a'.repeat(64) }, { worker: null }), 'FAIL'],
  ];
  let bad = 0;
  for (const [label, got, want] of cases) {
    const ok = got.verdict === want;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${got.verdict}${ok ? '' : ' (wanted ' + want + ')'}`);
  }
  const body = '--B\r\nContent-Disposition: form-data; name="worker.mjs"\r\n\r\nvar a=1;\r\n--B\r\nContent-Disposition: form-data; name=""; filename="worker.js.map"\r\n\r\n{}\r\n--B--';
  const read = scriptFromAnswer(Buffer.from(body));
  const okRead = read.ok && read.part.body === 'var a=1;';
  if (!okRead) bad++;
  console.log(`${okRead ? 'ok  ' : 'FAIL'} the read takes the script part, not the source map`);
  const shaped = shaOfRecordShape('var a=1;');
  const okShape = shaped.bytes === 9 && /^[0-9a-f]{64}$/.test(shaped.sha256);
  if (!okShape) bad++;
  console.log(`${okShape ? 'ok  ' : 'FAIL'} the digest is taken over the record's shape (one trailing newline)`);
  console.log(bad === 0 ? `SELFTEST PASS (${cases.length + 2} cases)` : `SELFTEST FAIL (${bad} of ${cases.length + 2})`);
  return bad === 0 ? 0 : 1;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

if (!TOKEN) {
  console.log('COULD-NOT-MEASURE: no CF_API_TOKEN, so production was not read and nothing was compared');
  process.exit(3);
}
let answer;
try {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${SCRIPT}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  if (!r.ok) {
    console.log(`COULD-NOT-MEASURE: the Cloudflare API answered HTTP ${r.status} for the ${SCRIPT} script`);
    process.exit(3);
  }
  answer = Buffer.from(await r.arrayBuffer());
} catch (e) {
  console.log(`COULD-NOT-MEASURE: the Cloudflare API could not be reached (${e.message})`);
  process.exit(3);
}
const read = scriptFromAnswer(answer);
if (!read.ok) {
  console.log(`COULD-NOT-MEASURE: ${read.why}`);
  process.exit(3);
}
const served = shaOfRecordShape(read.part.body);
let record = {};
try {
  record = JSON.parse(fs.readFileSync(PROV_FILE, 'utf8'));
} catch (e) {
  console.log(`FAIL: the record at ${PROV_FILE} could not be read (${e.message}), so it cannot describe production`);
  process.exit(1);
}
const got = compare(served, record);
console.log(`${got.verdict}: ${got.why}`);
process.exit(got.verdict === 'PASS' ? 0 : 1);
