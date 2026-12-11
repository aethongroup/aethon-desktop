#!/usr/bin/env node
/* The red reporter's `needs:` list must name every job in the workflow it reports on.
 *
 * Why this exists: a red is reported by a job that lists the jobs it waits for, and a job that is not in
 * that list can go red without anybody being told. The list is therefore a copy of the job ids, and a copy
 * drifts the first time someone adds a job - which is exactly the failure the reporter exists to prevent,
 * moved one level up. This reads both sides out of the file and fails when they disagree, naming the job
 * that is missing.
 *
 * It also refuses the reverse: a name in `needs` that is not a job in the file, because a typo there makes
 * GitHub refuse the whole workflow and a red gate then looks like a broken file rather than a red gate.
 *
 * Usage: node tools/ci/check-reporter-needs.mjs [file ...]
 *   exit 0  every job is covered and every name exists
 *   exit 1  a verdict: these jobs are not covered, or these names are not jobs
 *   exit 3  could not check: a file has no `jobs:` block or no `report-red:` job
 */
import { readFileSync } from 'node:fs';

const DEFAULT = [
  '.github/workflows/workflow-hygiene.yml',
  '.github/workflows/workflow-hygiene-push.yml',
  '.github/workflows/gate-rules.yml',
];
const files = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT;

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
  const jobsAt = text.indexOf('\njobs:');
  if (jobsAt < 0) {
    console.log(`COULD-NOT-RUN: ${file} has no jobs: block`);
    couldNotRun++;
    continue;
  }
  const body = text.slice(jobsAt + 1);
  // Job ids sit at exactly two spaces of indentation and are the only lines that do in this shape.
  const jobIds = [...body.matchAll(/^  ([a-z0-9][a-z0-9_-]*):$/gm)].map((m) => m[1]);
  // Two reporters, one per conclusion: report-red for a failure, report-cancelled for a cancel. They are
  // siblings, not steps of one another, so neither may appear in the other's needs - and both must cover
  // every job that is not a reporter.
  const REPORTERS = ['report-red', 'report-cancelled'];
  const present = REPORTERS.filter((r) => body.includes('\n  ' + r + ':'));
  if (!present.length) {
    console.log(`COULD-NOT-RUN: ${file} has no report-red or report-cancelled job, so there is no list to check`);
    couldNotRun++;
    continue;
  }
  const expected = jobIds.filter((j) => !REPORTERS.includes(j));
  for (const r of present) {
    const reportAt = body.indexOf('\n  ' + r + ':');
    const report = body.slice(reportAt);
    const needsLine = /^    needs: \[([^\]]*)\]$/m.exec(report);
    if (!needsLine) {
      console.log(`FAIL: ${file} ${r} has no "needs: [...]" line this can read`);
      failed++;
      continue;
    }
    checkOne(file, r, needsLine[1].split(',').map((x) => x.trim()).filter(Boolean), expected);
  }
}

function checkOne(file, job, needs, expected) {
  const missing = expected.filter((j) => !needs.includes(j));
  const extra = needs.filter((n) => !expected.includes(n));
  if (missing.length) {
    console.log(`FAIL: ${file} ${job} does not wait for ${missing.length} job(s): ${missing.join(', ')} - a red there would be reported to nobody`);
    failed++;
  }
  if (extra.length) {
    console.log(`FAIL: ${file} ${job} waits for ${extra.length} name(s) that are not jobs in this file: ${extra.join(', ')} - GitHub refuses the workflow over a name that does not exist`);
    failed++;
  }
  if (!missing.length && !extra.length) {
    console.log(`PASS ${file}: ${job} covers all ${expected.length} job(s), and every name it waits for exists`);
  }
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
