// The stuck-run watchdog's own cases, including the one that must go red.
// Run: node tools/ci/stuck-run-watchdog.test.mjs
//
// WHY. On 2026-12-25 run 51695061343 sat in_progress for 2h11m past its workflow's own 25-minute ceiling and
// nothing in the fleet said so; the next reader would have believed a deploy was still running. A rule that
// catches that has to be proved in both directions, or the next lane learns to trust a green that never looked.
import { parseCeilings, judgeRun, evaluate, PLATFORM_DEFAULT_MINUTES } from './stuck-run-watchdog.mjs';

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

if (fails) { console.log('FAIL: ' + fails + ' assertion(s) above'); process.exit(1); }
console.log('PASS: a run past its own declared ceiling is named with its age and that ceiling, a run inside it is not, and a run the rule cannot judge says so instead of passing');
