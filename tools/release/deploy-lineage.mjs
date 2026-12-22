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
 * ONE VOCABULARY, AND order() ASKS THE QUESTION ITSELF. The first version of this module had lineage() answer
 * 'yes' | 'no' | 'not established' while order() recognised 'yes' | 'backwards' | 'not established', so the
 * answer for "my tree is the newer one" - 'no' - fell through to the stamps and a legitimate deploy carrying an
 * older stamp was refused as 'older'. The header told lanes to wire it exactly that way. The six self-tests
 * passed because every case handed order() a hand-written string and nothing crossed the two vocabularies: the
 * test agreed with the code instead of with the contract. Found by the Nur lane, reproduced against main.
 *
 * So now there is one set of words, they are these four, and order() takes COMMITS and calls lineage() itself -
 * a caller cannot translate between two vocabularies because it is never asked to:
 *
 *   lineage(a, b) -> 'a-before-b'  a is an ancestor of b, so b's tree is the later one
 *                 | 'b-before-a'  b is an ancestor of a, so a's tree is the later one
 *                 | 'same'        the two names are the same commit
 *                 | 'unknown'     git could not answer (a shallow checkout that could not fetch it, or a name
 *                                 that is not a commit)
 *
 *   order({ inWhen, liveWhen, inCommit, liveCommit })
 *                 -> 'superseded'  the served tree is later than this run's: do not deploy
 *                  | 'allow'       this run's tree is the later one, or nothing can order them and the stamps
 *                                  say it is not older
 *                  | 'covered'     the same commit, already published after this run generated
 *                  | 'older'       the served tree is later by stamp and git cannot say which tree is later
 *
 *   import { order } from './deploy-lineage.mjs';
 *   const verdict = order({ inWhen: Date.parse(mine.generated), liveWhen: Date.parse(served.generated),
 *                           inCommit: mine.commit, liveCommit: served.commit });
 *
 * tools/release/refuse-backwards-deploy.mjs is the first caller. A lane that deploys a page should be the next.
 *
 * Self-test: node tools/release/deploy-lineage.mjs --self-test
 *   The pure cases are the decision table. The last case is the one that was missing: it makes a real git
 *   repository, asks lineage() for its answer, and feeds THAT into order() - so the two functions are held to
 *   each other rather than each to itself.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const looksLikeCommit = (c) => /^[0-9a-f]{7,64}$/i.test(String(c || ''));

export function lineage(a, b, { cwd = process.cwd() } = {}) {
  if (!looksLikeCommit(a) || !looksLikeCommit(b)) return 'unknown';
  if (String(a).toLowerCase() === String(b).toLowerCase()) return 'same';
  const ask = (older, newer) => {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', older, newer], { cwd, stdio: 'ignore' });
      return true;
    } catch (e) {
      return e && e.status === 1 ? false : null;   // null is "could not tell", not "no"
    }
  };
  let forward = ask(a, b);
  if (forward === null) {
    /* A shallow checkout does not hold the other commit. Ask for it once, shallowly, and ask again: a guard
       that cannot see the lineage is allowed to say so, but not before trying. */
    try {
      execFileSync('git', ['fetch', '--quiet', '--depth=50', 'origin', String(b)], { cwd, stdio: 'ignore' });
      forward = ask(a, b);
    } catch { /* still unknown */ }
  }
  if (forward === true) return 'a-before-b';
  const backward = ask(b, a);
  if (backward === true) return 'b-before-a';
  return 'unknown';
}

/* The ordering decision, in the one vocabulary. It asks lineage() itself: a caller that has to translate
   between two sets of words is a caller that can get the translation wrong, and one did. */
export function order({ inWhen, liveWhen, inCommit, liveCommit, cwd }) {
  const relation = lineage(inCommit, liveCommit, cwd ? { cwd } : undefined);
  if (relation === 'same') return inWhen < liveWhen ? 'covered' : 'allow';
  if (relation === 'a-before-b') return 'superseded';   // the served tree is the later one
  if (relation === 'b-before-a') return 'allow';        // this run's tree is the later one
  return inWhen < liveWhen ? 'older' : 'allow';         // git cannot say: the stamps decide the tie they can
}

/* ONLY WHEN THIS FILE IS THE PROGRAM. A module that answers --self-test for any importer runs its own cases
   and exits before the importer's - refuse-backwards-deploy.mjs and refuse-superseded-worker-deploy.mjs both
   have cases of their own and neither could be reached. A module that hijacks its importer's argv is the same
   shape as a gate wired to its instrument. (Added by the room lane while this file was being rewritten.) */
const invokedDirectly = /deploy-lineage\.mjs$/.test(process.argv[1] || '');
if (invokedDirectly && process.argv.includes('--self-test')) {
  let bad = 0;
  const pure = [
    [{ inWhen: 100, liveWhen: 200, inCommit: 'aaaaaaa', liveCommit: 'aaaaaaa' }, 'covered', 'the same commit, published by a sibling run after this one generated'],
    [{ inWhen: 200, liveWhen: 100, inCommit: 'aaaaaaa', liveCommit: 'aaaaaaa' }, 'allow', 'the same commit, this run is the later generation'],
    [{ inWhen: 100, liveWhen: 200, inCommit: 'aaaaaaa', liveCommit: 'bbbbbbb' }, 'older', 'a history git cannot read, whose stamp is older than the live one'],
    [{ inWhen: 200, liveWhen: 100, inCommit: 'aaaaaaa', liveCommit: 'bbbbbbb' }, 'allow', 'a history git cannot read, whose stamp is newer than the live one - the tie the stamps can settle'],
  ];
  for (const [input, want, what] of pure) {
    const got = order(input);
    if (got === want) console.log('PASS: ' + what);
    else { console.log(`FAIL: ${what} - order() said ${got}, wanted ${want} (${JSON.stringify(input)})`); bad++; }
  }

  /* THE CASE THAT WAS MISSING: a real graph, asked for its answer, fed into the decision. Every earlier case
     handed order() a hand-written string, so the two functions were never held to each other and a vocabulary
     mismatch between them passed six green cases. */
  {
    const dir = mkdtempSync(join(tmpdir(), 'deploy-lineage-'));
    const run = (args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    const out = (args) => execFileSync('git', args, { cwd: dir }).toString().trim();
    try {
      run(['init', '-q', '.']);
      run(['config', 'user.email', 't@t.invalid']);
      run(['config', 'user.name', 't']);
      writeFileSync(join(dir, 'f'), 'a\n');
      run(['add', 'f']); run(['commit', '-qm', 'A']);
      const A = out(['rev-parse', 'HEAD']);
      writeFileSync(join(dir, 'f'), 'b\n');
      run(['commit', '-qam', 'B']);
      const B = out(['rev-parse', 'HEAD']);

      const fwd = lineage(A, B, { cwd: dir });
      if (fwd === 'a-before-b') console.log('PASS: lineage() says a-before-b when the second commit descends from the first');
      else { console.log(`FAIL: lineage(A, B) said ${fwd}, wanted a-before-b`); bad++; }
      const back = lineage(B, A, { cwd: dir });
      if (back === 'b-before-a') console.log('PASS: lineage() says b-before-a in the other direction');
      else { console.log(`FAIL: lineage(B, A) said ${back}, wanted b-before-a`); bad++; }
      if (lineage(A, A, { cwd: dir }) === 'same') console.log('PASS: lineage() says same for one commit against itself');
      else { console.log('FAIL: lineage(A, A) was not same'); bad++; }
      if (lineage('not-a-sha', B, { cwd: dir }) === 'unknown') console.log('PASS: lineage() says unknown for a name that is not a commit');
      else { console.log('FAIL: lineage(not-a-sha, B) was not unknown'); bad++; }

      /* The stale queued run: its stamp is the newest on the site, its commit is the older tree. */
      const stale = order({ inWhen: 200, liveWhen: 100, inCommit: A, liveCommit: B, cwd: dir });
      if (stale === 'superseded') console.log('PASS: order() refuses a stale run whose stamp is newer than the served one, using lineage()\'s own answer');
      else { console.log(`FAIL: order() said ${stale} for the stale run (stamp newer, commit older), wanted superseded`); bad++; }
      /* And the other direction, which is the one the vocabulary mismatch broke. */
      const forwardDeploy = order({ inWhen: 100, liveWhen: 200, inCommit: B, liveCommit: A, cwd: dir });
      if (forwardDeploy === 'allow') console.log('PASS: order() allows a run whose tree is the later one even when its stamp is older - the case the two vocabularies got wrong');
      else { console.log(`FAIL: order() said ${forwardDeploy} for a later tree carrying an older stamp, wanted allow`); bad++; }
    } finally {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* nothing to clean */ }
    }
  }

  console.log(bad ? `SELF-TEST FAILED: ${bad} case(s)` : 'SELF-TEST PASSED: the decision table and the two functions held to each other');
  process.exit(bad ? 1 : 0);
}
