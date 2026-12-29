#!/usr/bin/env node
/* Does the console's provenance record describe the page production actually serves?
 *
 * The record is written by the deploy lane, so it is accurate for deployments that went through that
 * lane and blind to every other route: measured 2026-12-12, the console was deployed twice at 23:18 and
 * 23:23 with source "api" in the Cloudflare deployment list, and the record could not have known.
 *
 * The first version of this check read /accounts/.../workers/scripts/<name>. That endpoint returns the
 * most recently UPLOADED script, not the deployed version: on 2026-12-13 it reported one build while the
 * page served another, and it reported the same bytes before and after a rollback that demonstrably
 * changed the page. So this check reads the page a person actually receives, over HTTPS, and hashes those
 * bytes. Whatever route deployed it, this is what is live.
 *
 *   PASS              - a verified record names the served page
 *   NOT RUN           - readback has not verified the declaration yet (exit 3); print both digests
 *   FAIL              - a verified record differs from the served page, or the record cannot be read:
 *                       correct the record to the served page, never the other way round.
 *   COULD-NOT-MEASURE - the host could not be read, so nothing was compared. Exit 3.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* defaulted-input-ok: this tool records one specific console - IDENT's - and compares it against
 * IDENT's provenance file below. The URL is not a caller's choice of subject, it IS the subject,
 * and the pair has to name the same product or the comparison means nothing. */
const PROV_FILE = process.env.PROVENANCE_FILE || 'ident-console/provenance.json';

// The self-test is about the comparison and needs no console, so it runs before the subject is
// required: the run that proves the rule must not be the run the rule refuses. It was the other way
// round for one push - the requirement landed above this dispatch and the self-test step, which sets
// no PAGE_URL, went red with exit 3, a correct rule failing on the one caller that has no subject to
// name (run 49230283793).
if ((IS_PROGRAM && SELFTEST_FLAG)) process.exit(selfTest());

if (!process.env.PAGE_URL) {
  console.error('COULD-NOT-RUN: PAGE_URL names no console, so which console this record describes was not established');
  process.exit(3);
}
const PAGE_URL = process.env.PAGE_URL;

export function digest(buf) {
  return { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
}

/* The comparison, as one function, so the self-test exercises the same line the real run does. */
export function compare(served, record) {
  const p = record && record.page;
  if (!p || p.bytes == null || !p.sha256) {
    return { verdict: 'FAIL', why: `the record at ${PROV_FILE} names no page bytes and sha, so it cannot describe what is served` };
  }
  // A source push can start this audit before the deploy has read back the new page. Even equal
  // digests do not let this read claim the deploy recorded verification; only that record can.
  if (p.verified !== true) {
    const state = p.verified === false ? 'verified: false' : 'no verified: true claim';
    return {
      verdict: 'NOT RUN',
      why: `the page declaration has not been verified (${state}); declared ${p.declared_sha256 || p.sha256}; served ${served.bytes} bytes / ${served.sha256}`,
    };
  }
  /* TWO PAIRS, TWO QUESTIONS, and this gate asks the host's one. .page is the page the host answered with,
     written by the deploy's own read-back; worker.page.declared_* is the page the tree builds, written by
     console-id-stamp. This gate compares .page against the host, because that is the fact it owns. The
     deploy's page gate compares the tree against the declared pair, because that is the fact IT owns.
     Neither may ask the host to already be what a change is trying to make it: measured 2026-12-18, when
     both gates demanded a different pair and no single value could satisfy both. */
  if (served.bytes === p.bytes && served.sha256 === p.sha256) {
    return { verdict: 'PASS', why: `the record names the served page: ${served.bytes} bytes, sha256 ${served.sha256}` };
  }
  return {
    verdict: 'FAIL',
    why: `the served page is true and the record is wrong. served ${served.bytes} bytes / ${served.sha256}; record ${p.bytes} bytes / ${p.sha256} (recorded ${p.fetched_at || 'unknown'}, by ${p.fetched_by || 'unknown'}). Correct the record to the served page, never the other way round: a deployment that did not go through the lane is invisible to a record the lane wrote.`,
  };
}

function selfTest() {
  const good = { page: { bytes: 11, sha256: 'a'.repeat(64), verified: true, fetched_at: 'X', fetched_by: 'Y' } };
  const pending = { page: { ...good.page, verified: false, declared_sha256: 'a'.repeat(64) } };
  const unverifiedRead = compare({ bytes: 12, sha256: 'b'.repeat(64) }, pending);
  const cases = [
    ['a declaration racing a deploy is not a mismatch verdict', unverifiedRead, 'NOT RUN'],
    ['even matching bytes do not attest an unverified declaration', compare({ bytes: 11, sha256: 'a'.repeat(64) }, pending), 'NOT RUN'],
    ['an older record without a verified claim cannot attest a page', compare({ bytes: 12, sha256: 'b'.repeat(64) }, { page: { bytes: 11, sha256: 'a'.repeat(64) } }), 'NOT RUN'],
    ['the record names the served page', compare({ bytes: 11, sha256: 'a'.repeat(64) }, good), 'PASS'],
    ['the record names different bytes', compare({ bytes: 12, sha256: 'a'.repeat(64) }, good), 'FAIL'],
    ['the same size and a different sha', compare({ bytes: 11, sha256: 'b'.repeat(64) }, good), 'FAIL'],
    ['there is no record at all', compare({ bytes: 11, sha256: 'a'.repeat(64) }, {}), 'FAIL'],
    ['the record has no page section', compare({ bytes: 11, sha256: 'a'.repeat(64) }, { worker: {} }), 'FAIL'],
  ];
  let bad = 0;
  for (const [label, got, want] of cases) {
    const ok = got.verdict === want;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${got.verdict}${ok ? '' : ' (wanted ' + want + ')'}`);
  }
  const hasDigests = unverifiedRead.why.includes(`declared ${'a'.repeat(64)}`) && unverifiedRead.why.includes(`served 12 bytes / ${'b'.repeat(64)}`);
  if (!hasDigests) bad++;
  console.log(`${hasDigests ? 'ok  ' : 'FAIL'} the in-flight line names both digests`);
  const d = digest(Buffer.from('abc'));
  const okDigest = d.bytes === 3 && d.sha256 === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  if (!okDigest) bad++;
  console.log(`${okDigest ? 'ok  ' : 'FAIL'} the digest is sha256 over the bytes as served, unmodified`);
  console.log(bad === 0 ? `SELFTEST PASS (${cases.length + 2} cases)` : `SELFTEST FAIL (${bad} of ${cases.length + 2})`);
  return bad === 0 ? 0 : 1;
}

let body;
try {
  const r = await fetch(PAGE_URL, { redirect: 'follow' });
  if (!r.ok) {
    console.log(`COULD-NOT-MEASURE: ${PAGE_URL} answered HTTP ${r.status}, so nothing was compared`);
    process.exit(3);
  }
  body = Buffer.from(await r.arrayBuffer());
} catch (e) {
  console.log(`COULD-NOT-MEASURE: ${PAGE_URL} could not be read (${e.message})`);
  process.exit(3);
}
if (body.length < 1000) {
  console.log(`COULD-NOT-MEASURE: ${PAGE_URL} answered ${body.length} bytes, which is not a console page, so nothing was compared`);
  process.exit(3);
}
let record = {};
try {
  record = JSON.parse(fs.readFileSync(PROV_FILE, 'utf8'));
} catch (e) {
  console.log(`FAIL: the record at ${PROV_FILE} could not be read (${e.message}), so it cannot describe what is served`);
  process.exit(1);
}
const got = compare(digest(body), record);
console.log(`${got.verdict}: ${got.why}`);
process.exit(got.verdict === 'PASS' ? 0 : got.verdict === 'NOT RUN' ? 3 : 1);
