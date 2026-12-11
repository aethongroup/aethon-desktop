#!/usr/bin/env node
/* The red reporter's `needs:` list must name every job in the workflow it reports on.
 *
 * Why this exists: a red is reported by a job that lists the jobs it waits for, and a job that is not in
 * that list can go red without anybody being told. The list is therefore a copy of the job ids, and a copy
 * drifts the first time someone adds a job - which is exactly the failure the reporter exists to prevent,
 * moved one level up. This reads both sides out of the file and fails when they disagree, naming the job.
 *
 * It also refuses the reverse: a name in `needs` that is not a job in the file, because a typo there makes
 * GitHub refuse the whole workflow, and a red gate then looks like a broken file rather than a red gate.
 *
 * Usage:
 *   node tools/ci/check-reporter-needs.mjs [file ...]
 *   node tools/ci/check-reporter-needs.mjs --self-test      (proves the two verdicts it can reach)
 *
 * exit 0  every reporter covers every job, and every name it waits for exists
 * exit 1  a verdict: a job is not covered, or a name is not a job
 * exit 3  could not check: a file has no jobs block or no reporter job, so nothing is known
 */
import { readFileSync } from 'node:fs';

const DEFAULT = [
  '.github/workflows/workflow-hygiene.yml',
  '.github/workflows/workflow-hygiene-push.yml',
  '.github/workflows/gate-rules.yml',
];
const REPORTERS = ['report-red', 'report-cancelled'];

/* One implementation, used by the real files and by the self-test. A self-test that re-implements the rule
   proves the copy, not the rule. */
export function analyse(text) {
  // A file may begin with the jobs block - a fixture does - and indexOf would then answer -1 and this
  // would say COULD-NOT-RUN about a file it can read perfectly well.
  const jobsAt = text.startsWith('jobs:') ? 0 : text.indexOf('\njobs:');
  if (jobsAt < 0) return { couldNotRun: 'no jobs: block' };
  const body = text.slice(jobsAt + 1);
  const jobIds = [...body.matchAll(/^  ([a-z0-9][a-z0-9_-]*):$/gm)].map((m) => m[1]);
  const present = REPORTERS.filter((r) => body.includes('\n  ' + r + ':'));
  if (!present.length) return { couldNotRun: 'no report-red or report-cancelled job' };
  const expected = jobIds.filter((j) => !REPORTERS.includes(j));
  const perReporter = [];
  for (const r of present) {
    const report = body.slice(body.indexOf('\n  ' + r + ':'));
    const needsLine = /^    needs: \[([^\]]*)\]$/m.exec(report);
    if (!needsLine) return { couldNotRun: `${r} has no "needs: [...]" line` };
    const needs = needsLine[1].split(',').map((x) => x.trim()).filter(Boolean);
    perReporter.push({
      reporter: r,
      missing: expected.filter((j) => !needs.includes(j)),
      extra: needs.filter((n) => !expected.includes(n)),
    });
  }
  return { expected, perReporter };
}

function report(file, res) {
  if (res.couldNotRun) {
    console.log(`COULD-NOT-RUN: ${file} ${res.couldNotRun}`);
    return 'couldNotRun';
  }
  let failed = false;
  for (const r of res.perReporter) {
    if (r.missing.length) {
      console.log(`FAIL: ${file} ${r.reporter} does not wait for ${r.missing.length} job(s): ${r.missing.join(', ')} - a red there would be reported to nobody`);
      failed = true;
    }
    if (r.extra.length) {
      console.log(`FAIL: ${file} ${r.reporter} waits for ${r.extra.length} name(s) that are not jobs in this file: ${r.extra.join(', ')} - GitHub refuses the workflow over a name that does not exist`);
      failed = true;
    }
    if (!r.missing.length && !r.extra.length) {
      console.log(`PASS ${file}: ${r.reporter} covers all ${res.expected.length} job(s), and every name it waits for exists`);
    }
  }
  return failed ? 'failed' : 'passed';
}

/* Two cases, no runner, no files on disk. The first is the shape that must pass; the second is the planted
   disagreement that must be named. A check whose only known behaviour is "quiet" has not been proved. */
function selfTest() {
  const covered = `jobs:
  alpha:
    runs-on: ubuntu-latest
  beta:
    runs-on: ubuntu-latest
  report-red:
    needs: [alpha, beta]
  report-cancelled:
    needs: [alpha, beta]
`;
  const planted = `jobs:
  alpha:
    runs-on: ubuntu-latest
  gamma:
    runs-on: ubuntu-latest
  report-red:
    needs: [alpha]
  report-cancelled:
    needs: [alpha]
`;
  let bad = 0;
  const ok = (cond, msg) => { console.log((cond ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + msg); if (!cond) bad++; };

  const a = analyse(covered);
  ok(!a.couldNotRun && a.perReporter.every((r) => !r.missing.length && !r.extra.length),
    'a workflow whose two reporters cover every job passes with no missing and no extra name');

  const b = analyse(planted);
  ok(!b.couldNotRun && b.perReporter.every((r) => r.missing.length === 1 && r.missing[0] === 'gamma'),
    'a planted job neither reporter waits for is reported as missing by both, named gamma');

  const c = analyse('on: push\n');
  ok(!!c.couldNotRun, 'a file with no jobs block says COULD-NOT-RUN rather than passing');

  if (bad) { console.log(`self-test: ${bad} case(s) failed`); process.exit(1); }
  console.log('self-test: 3 cases, both verdicts reachable');
  process.exit(0);
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) selfTest();

const files = argv.length ? argv : DEFAULT;
let failed = 0;
let couldNotRun = 0;
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    console.log(`COULD-NOT-RUN: ${file} could not be read (${e.message}), so nothing is known about its reporter`);
    couldNotRun++;
    continue;
  }
  const verdict = report(file, analyse(text));
  if (verdict === 'failed') failed++;
  if (verdict === 'couldNotRun') couldNotRun++;
}

if (failed) {
  console.log(`reporter coverage: ${failed} file(s) disagree with their own job list`);
  process.exit(1);
}
if (couldNotRun) {
  console.log(`reporter coverage: ${couldNotRun} file(s) could not be checked, so this is not a pass`);
  process.exit(3);
}
console.log(`reporter coverage: ${files.length} file(s) checked, every job covered`);
