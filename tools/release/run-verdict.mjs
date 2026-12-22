#!/usr/bin/env node
/* A run that never started a step is not a failed run.
 *
 * Measured 2026-12-22: aethongroup/overdrive is a private repository in an org whose account payments have
 * failed, so every job in it is refused before it starts - "the job was not started because recent account
 * payments have failed". The run list shows those as plain failures, and that colour was read as "the
 * workflow runs and fails": its android-locale.yml has never executed a single step, and a statement about
 * what that gate proves was built on the colour.
 *
 * The facts that tell them apart are in the API: a refused job has NO STEPS and completes in seconds. This
 * classifies a run into PASS / FAIL / CANCELLED / COULD-NOT-RUN, and the last one is the answer for a run
 * whose jobs never started.
 *
 *   node tools/release/run-verdict.mjs --repo aethongroup/overdrive --run 51042852018
 *   node tools/release/run-verdict.mjs --self-test
 */
import { execFileSync } from 'node:child_process';

/** classify(jobs) -> 'could-not-run' | null. Pure, so the rule can be tested without the network. */
export function classifyJobs(jobs) {
  if (!jobs || !jobs.length) return 'could-not-run';
  const started = jobs.filter((j) => (j.steps || []).length > 0);
  if (started.length === 0) return 'could-not-run';
  return null;
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) {
    let pass = 0, fail = 0;
    const t = (name, jobs, want) => {
      const got = classifyJobs(jobs);
      if (got === want) { pass++; console.log(`PASS self-test: ${name}`); }
      else { fail++; console.log(`FAIL self-test: ${name} -> ${got}, wanted ${want}`); }
    };
    t('a refused job (no steps) is could-not-run', [{ name: 'locale', conclusion: 'failure', steps: [] }], 'could-not-run');
    t('every job refused is could-not-run', [
      { name: 'budget', conclusion: 'failure', steps: [] },
      { name: 'mac', conclusion: 'skipped', steps: [] }], 'could-not-run');
    t('one job that ran a step is a real verdict', [
      { name: 'budget', conclusion: 'failure', steps: [] },
      { name: 'linux', conclusion: 'success', steps: [{ name: 'Check out', conclusion: 'success' }] }], null);
    t('no jobs at all is could-not-run', [], 'could-not-run');
    console.log(`self-test: ${pass}/${pass + fail} - ${fail} failed`);
    return fail ? 1 : 0;
  }
  const opt = (k, d = '') => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const repo = opt('--repo'), run = opt('--run');
  if (!repo || !run) { console.error('usage: run-verdict.mjs --repo <owner/name> --run <id> [--self-test]'); return 2; }
  let info, jobs;
  try {
    info = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/runs/${run}`], { stdio: 'pipe' }).toString());
    jobs = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/runs/${run}/jobs`], { stdio: 'pipe' }).toString()).jobs || [];
  } catch (e) {
    console.error(`COULD-NOT-RUN: run ${run} in ${repo} could not be read (${String(e.message || e).split('\n')[0]})`);
    return 3;
  }
  const kind = classifyJobs(jobs);
  if (kind === 'could-not-run') {
    console.log(`COULD-NOT-RUN: run ${run} in ${repo} concluded "${info.conclusion}" with ${jobs.length} job(s) and zero steps - the jobs were never started, so nothing was measured. This is not a failure of the thing the run is named for.`);
    return 3;
  }
  console.log(`run ${run} in ${repo}: ${info.status}/${info.conclusion} across ${jobs.length} job(s), ${jobs.reduce((n, j) => n + (j.steps || []).length, 0)} step(s) run`);
  return info.conclusion === 'success' ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
