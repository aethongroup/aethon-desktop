#!/usr/bin/env node
/* WHICH OF TWO DEPLOYS IS LATER IS A QUESTION ABOUT THE COMMIT GRAPH, NOT ABOUT THE CLOCKS.
 *
 * Every deploy path in this fleet has the same hole: a run that waited in a queue generates its tree LATE
 * from an OLD commit, so its stamp is the newest thing on the site and the tree underneath it is the oldest.
 * Ordered by stamps it looks newer; ordered by commits it is a deploy going backwards.
 *
 * Measured 2026-12-22 on the download site: run 51044818773 was created at 11:22Z from 7c6506b8a, before the
 * orbit digest-alias fix in 919d94520, waited, generated at 11:40:44Z and deployed over a site already serving
 * 919d94520. Every stamp said it was newer, so the guard allowed it. The route it removed answered 404 fifteen
 * minutes after it had been verified live.
 *
 * This module exists so the answer can be called from anywhere rather than copied into each lane's workflow:
 *
 *   import { lineage, order } from './deploy-lineage.mjs';
 *   const descends = lineage(myCommit, servedCommit);   // 'yes' | 'no' | 'not established'
 *   const verdict  = order({ inWhen, liveWhen, inCommit: myCommit, liveCommit: servedCommit, descends });
 *   // 'superseded' -> the site already serves a later tree; do not deploy
 *   // 'allow' | 'covered' | 'older' -> as the caller's own rule says
 *
 * tools/release/refuse-backwards-deploy.mjs is the first caller. A lane that deploys a page should be the
 * next: the check is one fetch of the served build stamp and one git question, and it turns "a stale run
 * quietly won" into a run that says so.
 *
 * BEFORE YOU WRITE A COMPARISON FOR A DEPLOY PATH, READ tools/release/deploy-lineage-callers.md: it names
 * every path that calls this module, every path that deploys without it, and what each one would have to
 * pass. On 2026-12-22 two lanes wrote their own comparison in one afternoon because nothing pointed here
 * from this file or from that survey; one of those files was withdrawn and the other became --site in the
 * guard. A new caller belongs in the survey in the same commit that adds it.
 *
 * Self-test: node tools/release/deploy-lineage.mjs --self-test
 *
 * A CALLER'S HARNESS RUNS THESE CASES EXPLICITLY. This file answers --self-test only when it is the program
 * (see the bottom of the file), so importing it can never answer for its importer. A harness that wants the
 * module's cases run must invoke them itself, as refuse-backwards-deploy.mjs --self-test does before its own.
 */
import { execFileSync } from 'node:child_process';

export function lineage(older, newer) {
  const known = (c) => /^[0-9a-f]{7,64}$/i.test(String(c || ''));
  if (!known(older) || !known(newer)) return 'not established';
  const ask = () => {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', older, newer], { stdio: 'ignore' });
      return 'yes';
    } catch (e) {
      return e && e.status === 1 ? 'no' : 'not established';
    }
  };
  let answer = ask();
  if (answer === 'not established') {
    /* A shallow checkout does not hold the other commit. Ask for it once, shallowly, and ask again: a guard
       that cannot see the lineage is allowed to say so, but not before trying. */
    try {
      execFileSync('git', ['fetch', '--quiet', '--depth=50', 'origin', newer], { stdio: 'ignore' });
      answer = ask();
    } catch { /* still unknown; the caller treats that as unknown */ }
  }
  return answer;
}

/* The ordering decision, pure. descends is the direction of the lineage: 'yes' means the live tree is a later
   one, 'backwards' means this run's tree is, and 'not established' leaves the stamps to decide the tie they can
   actually decide - the same commit, or a history git cannot read. */
export function order({ inWhen, liveWhen, inCommit, liveCommit, descends }) {
  if (inCommit && liveCommit && inCommit === liveCommit) return inWhen < liveWhen ? 'covered' : 'allow';
  if (descends === 'yes') return 'superseded';
  if (descends === 'backwards') return 'allow';
  return inWhen < liveWhen ? 'older' : 'allow';
}

/* ONLY WHEN THIS FILE IS THE PROGRAM. It used to answer --self-test for any importer, so a caller invoked
   with --self-test ran THIS file's cases and exited before its own - refuse-backwards-deploy.mjs and
   refuse-superseded-worker-deploy.mjs both have cases of their own and neither could be reached. A module
   that hijacks its importer's argv is the same shape as a gate wired to its instrument. */
const invokedDirectly = /deploy-lineage\.mjs$/.test(process.argv[1] || '');
if (invokedDirectly && process.argv.includes('--self-test')) {
  const cases = [
    [{ inWhen: 200, liveWhen: 100, inCommit: 'aaaaaaa', liveCommit: 'bbbbbbb', descends: 'yes' }, 'superseded', 'a stale run whose stamp is newer than the live one but whose commit the live tree contains'],
    [{ inWhen: 100, liveWhen: 200, inCommit: 'bbbbbbb', liveCommit: 'aaaaaaa', descends: 'backwards' }, 'allow', 'a newer tree published after the live one, whatever the stamps say'],
    [{ inWhen: 100, liveWhen: 200, inCommit: 'aaaaaaa', liveCommit: 'aaaaaaa', descends: 'not established' }, 'covered', 'the same commit, published by a sibling run after this one generated'],
    [{ inWhen: 200, liveWhen: 100, inCommit: 'aaaaaaa', liveCommit: 'aaaaaaa', descends: 'not established' }, 'allow', 'the same commit, this run is the later generation'],
    [{ inWhen: 100, liveWhen: 200, inCommit: 'aaaaaaa', liveCommit: 'bbbbbbb', descends: 'not established' }, 'older', 'an unknown lineage whose stamp is older than the live one'],
    [{ inWhen: 200, liveWhen: 100, inCommit: 'aaaaaaa', liveCommit: 'bbbbbbb', descends: 'not established' }, 'allow', 'an unknown lineage whose stamp is newer than the live one - the case the stamps can still settle'],
  ];
  let bad = 0;
  for (const [input, want, what] of cases) {
    const got = order(input);
    if (got === want) console.log('PASS: ' + what);
    else { console.log(`FAIL: ${what} - order() said ${got}, wanted ${want} (${JSON.stringify(input)})`); bad++; }
  }
  console.log(bad ? `SELF-TEST FAILED: ${bad} case(s)` : `SELF-TEST PASSED: ${cases.length} case(s)`);
  process.exit(bad ? 1 : 0);
}
