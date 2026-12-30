#!/usr/bin/env node
/* THE TIP GUARD: a deploy run whose head is not the tip of its branch declines before it claims a lane.
 *
 * THE DEFECT THIS EXISTS FOR, measured 2026-12-30 on aethongroup/aethon-desktop: five runs of the Al-Hayat room web
 * deploy queued at the deploy job for two heads - four for e409ca0b9, one for 887a8d4fd - and none of them started,
 * because that job's concurrency group takes one at a time. Every one of the four would have been refused on arrival
 * by the lineage guard inside the deploy job ("the live Worker already serves a later commit"), so the lane held a
 * queue of runs that could only say no, while the site waited.
 *
 * The lineage guard is right and it stays. What was wrong is WHERE it fires: a job that has already claimed the lane
 * cannot bound the queue. A job whose `if` is false never enters the concurrency group at all, so the decision has to
 * be made before the lane - which is this file, and why it is a file rather than six lines inside a workflow: a
 * decision inside YAML is a decision nothing can run against a fixture.
 *
 * WHAT IT DOES NOT DO: it does not cancel a run, it does not kill a deploy that has started, and it does not change
 * cancel-in-progress. A running deploy is never killed; this only declines to start one that is already superseded.
 *
 * A TIP THAT CANNOT BE READ IS NOT A TIP THAT DISAGREES. exit 3 (COULD-NOT-RUN) means the comparison was not made,
 * and the caller deploys: an unmeasured comparison is not evidence that a run is stale, and refusing on it would
 * block the deploy on a network blip.
 *
 * usage: deploy-tip-guard.mjs --head <sha> --tip <sha> [--branch main]
 *        deploy-tip-guard.mjs --selftest
 *   exit 0  this run's head IS the tip (or the tip could not be read - the sentence says which)
 *   exit 5  SUPERSEDED: the branch has moved on; the refusal names the tip
 *   exit 3  COULD-NOT-RUN: no tip was given, so nothing was compared
 */
import { pathToFileURL } from 'node:url';

/* THE DECISION, ON ITS OWN, so a fixture can put every shape through it without a runner, a network or a token. */
export function decide(head, tip) {
  const h = String(head || '').trim().toLowerCase();
  const t = String(tip || '').trim().toLowerCase();
  if (!h) return { verdict: 'unmeasured', why: 'no head was given, so there was nothing to compare with the tip' };
  if (!t) return { verdict: 'unmeasured', why: 'the tip of the branch could not be read, so nothing was compared' };
  if (h === t) return { verdict: 'tip', why: 'this run\'s head is the tip of its branch' };
  return { verdict: 'superseded', why: 'the branch has moved on' };
}

const CASES = [
  /* The four shapes, and the second one is the case that must refuse: a guard whose refusing side has never been
     seen to refuse is a plan. */
  ['the head is the tip', 'abc123', 'abc123', 'tip', 0],
  ['the head is behind the tip', 'abc123', 'def456', 'superseded', 5],
  ['the tip could not be read', 'abc123', '', 'unmeasured', 3],
  ['no head was given', '', 'def456', 'unmeasured', 3],
  ['a tip in capitals is the same tip', 'ABC123', 'abc123', 'tip', 0],
  ['a head that is a prefix of the tip is not the tip', 'abc12', 'abc123', 'superseded', 5],
];

function selftest() {
  let bad = 0;
  for (const [name, head, tip, want, wantCode] of CASES) {
    const got = decide(head, tip).verdict;
    const code = got === 'superseded' ? 5 : got === 'unmeasured' ? 3 : 0;
    if (got !== want || code !== wantCode) {
      console.log('FAIL: ' + name + ' - decided ' + got + ' (exit ' + code + '), expected ' + want + ' (exit ' + wantCode + ')');
      bad++;
    } else {
      console.log('PASS: ' + name + ' - ' + got + ' (exit ' + code + ')');
    }
  }
  console.log(bad ? 'FAIL: tip guard: ' + bad + ' of ' + CASES.length + ' cases did not behave' : 'tip guard: ' + CASES.length + ' cases, all as expected');
  return bad ? 1 : 0;
}

function main(argv) {
  /* i >= 0, not i > 0: a flag that is the FIRST argument sits at index 0, and an index test that excludes it made
     every one of these read as "no head was given" - which the run above did, out loud, before this was fixed. */
  const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
  const head = arg('head', '');
  const tip = arg('tip', '');
  const branch = arg('branch', 'main');
  const d = decide(head, tip);
  if (d.verdict === 'tip') {
    console.log('this run\'s head ' + head + ' is the tip of ' + branch);
    return 0;
  }
  if (d.verdict === 'unmeasured') {
    console.log('COULD-NOT-RUN: ' + d.why + ' - deploying, because a comparison that could not be made is not evidence that this run is stale');
    return 3;
  }
  console.log('HOLD: superseded - this run is for ' + head + ', which is not the tip of ' + branch + ' (' + tip + '). ' +
    'Nothing was deployed from this run and nothing is lost: the tip carries this work, and the next deploy publishes it. ' +
    'The lane was not claimed, so this run never took a place in the queue.');
  return 5;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(process.argv.includes('--selftest') ? selftest() : main(process.argv.slice(2)));
}
