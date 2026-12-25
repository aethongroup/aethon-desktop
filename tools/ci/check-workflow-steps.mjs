#!/usr/bin/env node
/* Every guarded workflow's step list, held to tools/ci/workflow-steps.json.
 *
 * On 2026-12-25 an edit to alhayat-win-setup.yml replaced a block between an anchor line and a step name and
 * deleted the step in between. The yaml still parsed and the run went green: a step that is not there does not
 * fail, so nothing in the run could have said so. This is the check that says so.
 *
 * It reads the `- name:` lines at the job-step indentation rather than parsing YAML, because the thing being
 * guarded is the list of steps and a YAML parser would happily agree that a shorter list is a valid workflow.
 *
 * usage: node tools/ci/check-workflow-steps.mjs [workflow ...]     (no arguments: every guarded workflow)
 */
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('tools/ci/workflow-steps.json', 'utf8'));
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(manifest.workflows);
// A step is either a `- name:` or a `- uses:` (an action with no name of its own); both count.
const STEP = /^ {6}- (?:name|uses): (.+)$/;

let bad = 0;
for (const wf of wanted) {
  const expect = manifest.workflows[wf];
  if (!expect) { console.log(`no expected step list for ${wf} - add it to tools/ci/workflow-steps.json`); bad++; continue; }
  // Split on both endings: a Windows runner checks the file out with CRLF, and a regex anchored with $ does not
  // match a line that still ends in \r - which is how this check reported 0 steps on a file that has 9.
  const got = readFileSync(wf, 'utf8').split(/\r?\n/).map((l) => STEP.exec(l)).filter(Boolean).map((m) => m[1].trim());
  if (got.length === expect.length && got.every((n, i) => n === expect[i])) {
    console.log(`${wf}: ${got.length} steps, in the order they are supposed to run`);
    continue;
  }
  bad++;
  console.log(`FAIL ${wf}: the steps it runs are not the steps it is supposed to run`);
  const longest = Math.max(got.length, expect.length);
  for (let i = 0; i < longest; i++) {
    if (got[i] === expect[i]) continue;
    console.log(`  step ${i + 1}: runs ${JSON.stringify(got[i] ?? null)}, supposed to run ${JSON.stringify(expect[i] ?? null)}`);
  }
  if (got.length !== expect.length) console.log(`  ${got.length} step(s) in the file, ${expect.length} expected`);
}
process.exit(bad ? 1 : 0);
