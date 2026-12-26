#!/usr/bin/env node
/* FOUR SHAPES A RUN CAN HAVE, AND ONLY ONE OF THEM IS A PRODUCT DEFECT.
 *
 * 2026-12-26: a workflow_dispatch was accepted (HTTP 204) and produced a run with zero jobs and the conclusion
 * "startup_failure". Read as a red, that sends a lane hunting the product; read as a cancellation, it looks like
 * concurrency; read as could-not-run, it looks like a broken instrument. It is none of those - the platform
 * never created the run - and the fleet had no word for it. This is the word.
 *
 *   never-started  the run exists and no job ever ran: startup_failure, or a completed run whose job list is
 *                  empty. Nothing was measured and nothing was built. NOT a failed build.
 *   cancelled      superseded, usually by a concurrency group. Never a red.
 *   red            a job ran and failed. The failing step is named, because that is the sentence to quote.
 *   could-not-run  a job failed at a step whose own name says it could not measure. Still not a product defect,
 *                  and still not a pass.
 *
 * Usage: node tools/ci/lane-run-shapes.mjs --runs <json>            (a file: the API's runs array, or [{run,jobs}])
 *        node tools/ci/lane-run-shapes.mjs --self-test
 * Exit:  0 every run classified, 1 a run could not be classified, 3 the input could not be read.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : ''; };

/* THREE SHAPES OF NEVER-STARTED, NAMED SEPARATELY, because the fixes are different: a disabled workflow is a
   setting, a caller refused for permissions is a workflow file, and a zero-job run is the platform declining to
   create anything. Measured 2026-12-26: all three read as "startup_failure, no log" to anyone without the run
   page, and two of them sent lanes hunting the product. */
function classify(run, jobs, workflowState) {
  const conclusion = run.conclusion || '';
  const status = run.status || '';
  if (conclusion === 'startup_failure') {
    if (workflowState && workflowState !== 'active') return { shape: 'never-started:disabled', why: `the workflow is ${workflowState}, so no run could start` };
    return { shape: 'never-started:refused', why: 'the platform created no job - read the run page: a disabled workflow or a caller/callee permissions mismatch, and the sentence there names which' };
  }
  if (status === 'completed' && Array.isArray(jobs) && jobs.length === 0) return { shape: 'never-started:zero-jobs', why: 'the run completed with no job at all' };
  if (conclusion === 'cancelled') return { shape: 'cancelled', why: 'superseded - not a red' };
  if (conclusion === 'success') return { shape: 'green', why: 'every job passed' };
  if (conclusion === 'failure') {
    const failed = [];
    for (const j of jobs || []) for (const s of j.steps || []) if (s.conclusion === 'failure') failed.push(s.name || '(unnamed step)');
    const blind = failed.filter((n) => /could-not-run|could not run/i.test(n));
    if (failed.length && blind.length === failed.length) return { shape: 'could-not-run', why: 'the failing step(s) say they could not measure: ' + failed.join('; ') };
    if (!failed.length) return { shape: 'red', why: 'no failed step was reported - read the job log, the reason is in it' };
    return { shape: 'red', why: 'failed at: ' + failed.join('; ') };
  }
  return { shape: 'unclassified', why: `conclusion ${JSON.stringify(conclusion)} status ${JSON.stringify(status)}` };
}

if (argv.includes('--self-test')) {
  let bad = 0;
  const check = (name, got, want) => {
    if (got === want) console.log('ok ' + name);
    else { console.error(`FAIL ${name}: got ${got}, wanted ${want}`); bad++; }
  };
  check('a startup_failure on an active workflow is refused-at-startup, not a failed build',
    classify({ status: 'completed', conclusion: 'startup_failure' }, [], 'active').shape, 'never-started:refused');
  check('a startup_failure on a disabled workflow is named as disabled',
    classify({ status: 'completed', conclusion: 'startup_failure' }, [], 'disabled_manually').shape, 'never-started:disabled');
  check('a completed run with no jobs is zero-jobs',
    classify({ status: 'completed', conclusion: 'failure' }, [], 'active').shape, 'never-started:zero-jobs');
  check('a cancelled run is cancelled, not a red',
    classify({ status: 'completed', conclusion: 'cancelled' }, [{ steps: [] }], 'active').shape, 'cancelled');
  check('a failed step names itself as a red',
    classify({ status: 'completed', conclusion: 'failure' }, [{ steps: [{ name: 'Deploy', conclusion: 'failure' }] }], 'active').shape, 'red');
  check('a step that could not measure is could-not-run, not a red',
    classify({ status: 'completed', conclusion: 'failure' }, [{ steps: [{ name: 'COULD-NOT-RUN: the feed was unreadable', conclusion: 'failure' }] }], 'active').shape, 'could-not-run');
  check('a pass is green',
    classify({ status: 'completed', conclusion: 'success' }, [{ steps: [] }], 'active').shape, 'green');
  check('an unknown conclusion is unclassified rather than guessed',
    classify({ status: 'completed', conclusion: 'weird' }, [{ steps: [] }], 'active').shape, 'unclassified');
  if (bad) { console.error(`FAIL self-test: ${bad} case(s) wrong`); process.exit(1); }
  console.log('PASS self-test: 9 cases - never-started, cancelled, red, could-not-run, green and unclassified are told apart');
  process.exit(0);
}

const file = arg('runs');
if (!file) { console.error('usage: lane-run-shapes.mjs --runs <json> | --self-test'); process.exit(2); }
let input;
try { input = JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
  console.error(`COULD-NOT-RUN: ${file} could not be read as JSON (${e.message})`); process.exit(3);
}
const rows = Array.isArray(input) ? input : input.workflow_runs || [];
let states = {};
if (arg('workflows')) {
  try { states = JSON.parse(readFileSync(arg('workflows'), 'utf8')).workflows || {}; } catch (e) { states = {}; }
}
if (!rows.length) { console.error(`COULD-NOT-RUN: ${file} carries no run to classify`); process.exit(3); }
let unclassified = 0;
for (const row of rows) {
  const run = row.run || row;
  const jobs = row.jobs || [];
  const { shape, why } = classify(run, jobs, states[run.workflow_id]);
  if (shape === 'unclassified') unclassified++;
  console.log(`${shape.padEnd(14)} ${String(run.id || '').padEnd(12)} ${(run.name || '').slice(0, 40).padEnd(42)} ${why}`);
}
process.exit(unclassified ? 1 : 0);
