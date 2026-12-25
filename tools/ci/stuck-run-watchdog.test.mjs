// The stuck-run watchdog's own cases, including the one that must go red.
// Run: node tools/ci/stuck-run-watchdog.test.mjs
//
// WHY. On 2026-12-25 run 51695061343 sat in_progress for 2h11m past its workflow's own 25-minute ceiling and
// nothing in the fleet said so; the next reader would have believed a deploy was still running. A rule that
// catches that has to be proved in both directions, or the next lane learns to trust a green that never looked.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseCeilings, judgeRun, evaluate, reanchor, PLATFORM_DEFAULT_MINUTES } from './stuck-run-watchdog.mjs';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log('PASS: ' + what); return; }
  fails += 1;
  console.log('FAIL: ' + what);
}

const WF = [
  'name: x',
  'on:',
  '  schedule:',
  "    - cron: '0 * * * *'",
  'jobs:',
  '  decide:',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 35',
  '    steps: []',
  '  deploy:',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 25',
  '    steps: []',
  '  tidy:',
  '    runs-on: ubuntu-latest',
  '    steps: []',
].join('\n');

// 1. The ceilings a file declares are read per job, and the largest is the one a run is judged against.
const c = parseCeilings(WF);
ok(c.max === 35 && c.maxJob === 'decide', 'the largest declared ceiling is 35m and the reader names the job that declares it');
ok(c.declared.length === 2 && c.jobs.length === 3, 'two of the three jobs declare a ceiling, and the reader counts what it saw');

// 2. A run past its ceiling is STUCK, and the reason carries the age and the ceiling.
const stuck = judgeRun({ ageMinutes: 131, ceilingMinutes: 35, ceilingSource: 'the largest timeout-minutes in wf' });
ok(stuck.verdict === 'stuck', 'a run 131m old against a 35m ceiling is stuck');
ok(/131m/.test(stuck.reason) && /35m/.test(stuck.reason), 'the reason names the age and the ceiling it passed');

// 3. A run inside it is ok - the rule does not red everything.
ok(judgeRun({ ageMinutes: 20, ceilingMinutes: 35, ceilingSource: 'x' }).verdict === 'ok', 'a run 20m old against a 35m ceiling is not stuck');

// 4. Exactly at the ceiling is not past it (strictly greater), stated so nobody has to guess.
ok(judgeRun({ ageMinutes: 35, ceilingMinutes: 35, ceilingSource: 'x' }).verdict === 'ok', 'a run exactly at its ceiling is not yet past it');

// 5. A run with no start time cannot be judged, and says so instead of passing.
ok(judgeRun({ ageMinutes: null, ceilingMinutes: 35, ceilingSource: 'x' }).verdict === 'unjudged', 'a run with no usable start time is unjudged, never ok');

// 6. A workflow that declares no ceiling uses the platform default AND SAYS SO.
const noCeil = evaluate({ runs: [{ id: 1, name: 'w', run_started_at: '2026-12-25T00:00:00Z' }], now: Date.parse('2026-12-25T01:00:00Z'), workflowText: 'jobs:\n  a:\n    runs-on: ubuntu-latest\n', workflowLabel: 'wf.yml' });
ok(noCeil[0].ceilingMinutes === PLATFORM_DEFAULT_MINUTES, 'with no declared ceiling the comparison uses the platform default');
ok(/declares no timeout-minutes/.test(noCeil[0].ceilingSource), 'and says that is what it used, so it cannot be read as the workflow approving');
ok(noCeil[0].verdict === 'ok', 'an hour-old run under the 360m default is not stuck');

// 7. A workflow file that cannot be read makes its runs unjudged - not ok, not stuck.
const blind = evaluate({ runs: [{ id: 2, name: 'w', run_started_at: '2026-12-25T00:00:00Z' }], now: Date.parse('2026-12-25T06:00:00Z'), workflowText: null, workflowLabel: 'missing.yml' });
ok(blind[0].verdict === 'unjudged' && /could not be read/.test(blind[0].reason), 'a run whose workflow file cannot be read is unjudged and says why');

// 8. The measured case, end to end through evaluate(): the run that froze tonight.
const real = evaluate({
  runs: [{ id: 51695061343, name: 'Download page and update feeds', run_started_at: '2026-12-25T00:35:48Z' }],
  now: Date.parse('2026-12-25T02:47:00Z'),
  workflowText: WF,
  workflowLabel: '.github/workflows/downloads-page.yml',
});
ok(real[0].verdict === 'stuck', 'the run that froze tonight is named stuck by the rule, from its own numbers');
ok(/decide/.test(real[0].ceilingSource), 'and the ceiling it is measured against names the job that declares it');

// 9. A RUN HELD BY ITS OWN CONCURRENCY GROUP IS NOT A HUNG RUN. Run 51809252129, measured 2026-12-25: created
//    15:45:16Z, no job of it started until 16:15:32Z because downloads-page.yml queues behind the run that is
//    executing. The wait is printed beside the run's own time, and the ceiling judges the work.
const HELD_RUN = { id: 51809252129, name: 'Download page and update feeds', created_at: '2026-12-25T15:45:16Z', run_started_at: '2026-12-25T15:45:16Z' };
const held = reanchor({
  run: HELD_RUN,
  jobs: [{ name: 'who-asked', started_at: '2026-12-25T16:15:32Z' }, { name: 'decide', started_at: '2026-12-25T16:15:38Z' }],
  now: Date.parse('2026-12-25T16:22:49Z'),
  ceilingMinutes: 35,
  ceilingSource: 'the largest timeout-minutes in .github/workflows/downloads-page.yml, declared by job decide',
});
ok(held && held.verdict === 'ok', 'the run held 30m16s by its own concurrency group is not called stuck for the wait');
ok(held && /ran 7m17s/.test(held.reason), 'the reason names the run\'s own 7m17s of work, which is what the ceiling is about');
ok(held && /after waiting 30m16s behind its own concurrency group/.test(held.reason), 'and names the wait as its own number rather than folding it into the age');

// 10. The ceiling still does its job on the work: the same wait, with the run's own time past it.
const heldLong = reanchor({
  run: HELD_RUN,
  jobs: [{ name: 'who-asked', started_at: '2026-12-25T16:15:32Z' }],
  now: Date.parse('2026-12-25T17:00:00Z'),
  ceilingMinutes: 35,
  ceilingSource: 'the largest timeout-minutes in wf, declared by job decide',
});
ok(heldLong && heldLong.verdict === 'stuck', 'a run whose own work is past the ceiling is still stuck, wait or no wait');
ok(heldLong && /ran 44m28s after waiting 30m16s/.test(heldLong.reason) && /past the 35m ceiling/.test(heldLong.reason), 'and it compares the run time, not the run time plus the wait');

// 11. A jobs list that cannot answer re-anchors nothing, so the caller keeps the ceiling and says the wait was
//     not measured - it never quietly drops the run, and never invents a zero.
ok(reanchor({ run: HELD_RUN, jobs: [], now: Date.parse('2026-12-25T16:22:49Z'), ceilingMinutes: 35, ceilingSource: 'x' }) === null, 'an empty jobs list re-anchors nothing');
ok(reanchor({ run: HELD_RUN, jobs: [{ name: 'decide', status: 'queued' }], now: Date.parse('2026-12-25T16:22:49Z'), ceilingMinutes: 35, ceilingSource: 'x' }) === null, 'a job with no start time is not a start time');

// 12. END TO END THROUGH THE CLI, because the re-anchor is only worth anything if the run path calls it. The
//     jobs file plants the run's own two jobs; the workflow file declares the 35m ceiling.
const dir = mkdtempSync(join(tmpdir(), 'stuck-watchdog-'));
mkdirSync(join(dir, '.github/workflows'), { recursive: true });
writeFileSync(join(dir, '.github/workflows/downloads-page.yml'), WF);
const runsPath = join(dir, 'runs.json');
writeFileSync(runsPath, JSON.stringify({ workflow_runs: [{ ...HELD_RUN, path: '.github/workflows/downloads-page.yml' }] }));
const jobsPath = join(dir, 'jobs.json');
writeFileSync(jobsPath, JSON.stringify({ '51809252129': [{ name: 'who-asked', started_at: '2026-12-25T16:15:32Z' }, { name: 'decide', started_at: '2026-12-25T16:15:38Z' }] }));
const script = new URL('./stuck-run-watchdog.mjs', import.meta.url).pathname;
const cli = spawnSync(process.execPath, [script, '--runs-file', runsPath, '--jobs-file', jobsPath, '--workflow-dir', dir, '--now', '2026-12-25T16:22:49Z'], { encoding: 'utf8' });
ok(cli.status === 0, 'the CLI exits 0 for a run that waited 30m16s and then worked for 7m17s against a 35m ceiling');
ok(/after waiting 30m16s behind its own concurrency group/.test(cli.stdout || ''), 'and its output carries the wait as its own number');

// 13. And the run that cannot be split keeps the ceiling's judgment, saying the wait was not measured.
const jobsMissing = join(dir, 'jobs-missing.json');
writeFileSync(jobsMissing, JSON.stringify({}));
const cli2 = spawnSync(process.execPath, [script, '--runs-file', runsPath, '--jobs-file', jobsMissing, '--workflow-dir', dir, '--now', '2026-12-25T17:00:00Z'], { encoding: 'utf8' });
ok(cli2.status === 1, 'a run past the ceiling whose wait cannot be split is still stuck, not passed');
ok(/queue wait could not be measured/.test(cli2.stdout || ''), 'and the annotation says the wait was not measured rather than leaving the age to be read as work');

if (fails) { console.log('FAIL: ' + fails + ' assertion(s) above'); process.exit(1); }
console.log('PASS: a run past its own declared ceiling is named with its age and that ceiling, a run inside it is not, and a run the rule cannot judge says so instead of passing');
