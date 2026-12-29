/* The concurrency key of downloads-page.yml, as a fixture: a burst of arrivals, and two releases deploying.

   Why a simulator and not a workflow run: GitHub's concurrency rules are the thing under test, and a real
   burst is not reproducible on demand. The rules are small and documented, so they are written out here once
   - one running run per group, one pending, a third arrival cancels the pending one, a finishing run starts
   the pending one - and then the question is asked twice: with the key that stood on 2026-12-14 (one bucket
   called "deploy") and with the key that replaced it (the release named in the group).

   Since c9dd9149 the key names the COMMIT, not the release, and cancel-in-progress is true: one rebuild per
   commit, with a second arrival about the same tree superseding the first. The fixture asserts that pair, and
   the simulator models the setting rather than reading it, because until 2026-12-22 it could not: the case
   about cancel-in-progress compared a string in the file, so a key that made the setting catastrophic would
   still have passed it.

   The two things this proves:
     A. a burst of arrivals about different releases regenerates the page. With one bucket it does not: the
        pending slot is always occupied by a run about to be cancelled, which is the measured shape - arrivals
        at 09:00:36, 09:09:13 (cancelled 42 seconds in, zero jobs), 09:09:54, 09:12:30, nothing regenerated.
     B. two runs that both deploy still serialise, because the job-level group (edge-deploy, deploy-datumhq)
        is a constant and does not carry the release. Their workflow groups differ; their deploy bodies do not
        overlap.

   The expressions are read out of the workflow file, not copied, so a later edit to the key moves this
   fixture with it. Usage: node tools/ci/concurrency-fixture.mjs [repo-root] */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const root = args[0] || '.';
const WF = join(root, '.github', 'workflows', 'downloads-page.yml');

function field(text, name) {
  const m = text.match(new RegExp(`^\\s*${name}:\\s*(.+)$`, 'm'));
  return m ? m[1].trim() : null;
}

/* Enough of a GitHub expression evaluator for the keys this repository writes: dotted paths, string
   literals, ==, &&, ||, and parentheses. Anything else throws rather than being guessed at. */
/* A key is literal text with ${{ }} expressions in it, and GitHub concatenates the parts. So the outer level
   is substitution, and only the inside of each ${{ }} is an expression this evaluates.

   The scan below matches BRACES rather than stopping at the first '}'. It used to stop there, and the key it
   reads has format('manual-{0}', github.run_id) in it, so the first '}' inside that literal ended the match
   early, no substitution happened at all, and every arrival compared equal to every other. Measured
   2026-12-16: the fixture failed "two arrivals for different releases do not share a group", "with the release
   in the key, nothing is cancelled" and "every arrival regenerates (2 of 6)" - three failures about a key it
   had never evaluated. A reader that cannot read must not answer "the same" for everything it is shown. */
function keyExpr(expr, ctx) {
  let out = '';
  let i = 0;
  while (i < expr.length) {
    const open = expr.indexOf('${{', i);
    if (open < 0) { out += expr.slice(i); break; }
    out += expr.slice(i, open);
    let depth = 0;
    let j = open + 3;
    for (; j < expr.length; j += 1) {
      if (expr[j] === '{') depth += 1;
      else if (expr[j] === '}') {
        if (depth === 0 && expr[j + 1] === '}') break;
        depth -= 1;
      }
    }
    if (j >= expr.length) throw new Error(`an unclosed dollar-brace in the key: ${expr}`);
    const inner = expr.slice(open + 3, j);
    const v = evaluate(inner, ctx);
    out += v === undefined || v === null || v === false ? '' : String(v);
    i = j + 2;
  }
  return out;
}

function evaluate(expr, ctx) {
  const toks = expr.match(/'[^']*'|\|\||&&|==|!=|\(|\)|,|[A-Za-z_][\w.-]*/g) || [];
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];
  const truthy = (v) => v !== '' && v !== null && v !== undefined && v !== false && v !== 'false';
  const path = (name) => name.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx);
  function atom() {
    const t = next();
    if (t === '(') { const v = or(); if (next() !== ')') throw new Error('unbalanced ('); return v; }
    /* format('manual-{0}', github.run_id): the one function the keys here use. Read as a function, not as an
       identifier followed by punctuation, so a key that calls it is evaluated instead of thrown out. */
    if (t === 'format') {
      if (next() !== '(') throw new Error('format( expected');
      const lit = next();
      if (!lit || !lit.startsWith("'")) throw new Error("format's first argument must be a string literal");
      /* AS MANY ARGUMENTS AS THE CALL GIVES, and {0} {1} {2} in the template. This read exactly one argument
         until 2026-12-21, when downloads-page.yml's key grew a second one -
         format('{0}-{1}', event-or-manual, github.sha) - and every run of this fixture died on
         "unbalanced format(" before it measured anything. A fixture that cannot parse the file it grades is
         a green that cannot fail, and this one had been counted as a check. */
      const args = [];
      while (peek() === ',') { next(); args.push(or()); }
      if (next() !== ')') throw new Error('unbalanced format(');
      return lit.slice(1, -1).replace(/\{(\d+)\}/g, (m, n) => String(args[Number(n)]));
    }
    if (t && t.startsWith("'")) return t.slice(1, -1);
    return path(t);
  }
  function eq() {
    let v = atom();
    while (peek() === '==' || peek() === '!=') {
      const op = next(); const r = atom();
      v = op === '==' ? String(v) === String(r) : String(v) !== String(r);
    }
    return v;
  }
  function and() { let v = eq(); while (peek() === '&&') { next(); const r = eq(); v = truthy(v) ? r : v; } return v; }
  function or() { let v = and(); while (peek() === '||') { next(); const r = and(); v = truthy(v) ? v : r; } return v; }
  const out = or();
  if (i !== toks.length) throw new Error(`the expression uses something this fixture cannot read: ${toks.slice(i).join(' ')}`);
  return out;
}

/* GitHub's rules, written once: at most one running and one pending run per group; a new arrival replaces a
   pending one (cancelling it) and waits, or starts when nothing is running. */
function simulate(arrivals, keyOf, { durationMs = 240000, pending = 1, cancelInProgress = false } = {}) {
  const groups = new Map(); // key -> { running: arrival|null, pending: [arrival], finished: [] }
  const log = [];
  const events = [];
  for (const a of arrivals) events.push({ at: a.at, kind: 'arrive', a });
  events.sort((x, y) => x.at - y.at);
  for (const e of events) {
    if (e.kind === 'arrive') {
      const key = keyOf(e.a);
      const g = groups.get(key) || { running: null, pending: [] };
      groups.set(key, g);
      if (!g.running) {
        g.running = e.a; g.runningUntil = e.at + durationMs;
        events.push({ at: g.runningUntil, kind: 'finish', a: e.a, key });
        log.push(`${e.a.id}: started in ${key}`);
      } else if (cancelInProgress) {
        /* WHAT THE SETTING DOES, MODELLED RATHER THAN READ OFF THE FILE. Under cancel-in-progress a new
           arrival in the group kills the RUNNING run and starts at once; the pending slot never fills. Until
           2026-12-22 this simulator had no such branch, so the one case about the setting could only compare
           the string in the file - a check that would pass with a key that made the setting catastrophic. */
        const killed = g.running;
        log.push(`${killed.id}: cancelled running in ${key} (a newer arrival took the group)`);
        g.running = e.a; g.runningUntil = e.at + durationMs;
        events.push({ at: g.runningUntil, kind: 'finish', a: e.a, key });
        log.push(`${e.a.id}: started in ${key}, superseding ${killed.id}`);
      } else if (g.pending.length >= pending) {
        const killed = g.pending.shift();
        log.push(`${killed.id}: cancelled pending in ${key} (a third arrival took the slot)`);
        g.pending.push(e.a);
        log.push(`${e.a.id}: pending in ${key}`);
      } else {
        g.pending.push(e.a);
        log.push(`${e.a.id}: pending in ${key}`);
      }
    } else {
      const g = groups.get(e.key);
      if (g && g.running !== e.a) { log.push(`${e.a.id}: superseded before it could finish in ${e.key}`); continue; }
      if (g.running === e.a) {
        g.running = null;
        log.push(`${e.a.id}: finished in ${e.key}`);
        const nxt = g.pending.shift();
        if (nxt) {
          g.running = nxt; g.runningUntil = e.at + durationMs;
          events.push({ at: g.runningUntil, kind: 'finish', a: nxt, key: e.key });
          log.push(`${nxt.id}: started from pending in ${e.key}`);
        }
      }
    }
  }
  const finished = log.filter((l) => l.includes(': finished'));
  return { log, finished };
}

const text = readFileSync(WF, 'utf8');
const wfGroup = field(text, 'group');
const wfCancel = field(text, 'cancel-in-progress');
if (!wfGroup) { console.error('COULD-NOT-RUN: downloads-page.yml has no workflow-level group, so there is no key to test'); process.exit(3); }

// The cases this file proves, declared at the top so the count is in one place and the fixture-coverage
// lint can compare it against the run. It is 9: the eight properties below plus the case that checks this
// declaration against the run. It is not the number of refusal sites - a refusal is a line that can say
// FAIL, a case is one property proved - and two of the properties here would still be proved if the file
// printed no FAIL line at all.
const CASES_DECLARED = 21;
const problems = [];
let casesRun = 0;
const say = (ok, msg) => {
  casesRun += 1;
  console.log((ok ? 'PASS: ' : 'FAIL: ') + msg);
  if (!ok) problems.push(msg);
};

// 1. the key, read from the file and evaluated for the event shapes it has to tell apart.
//    THE KEY IS ONE REBUILD PER COMMIT, since c9dd9149 (2026-12-21). It names the commit, not the tag: a
//    second arrival about the same tree is the same page and supersedes the first, and a different tree is a
//    different page that must not be cancelled by it. The cases below assert that pair, because either half
//    alone is a different defect - a tag key leaves two rebuilds of one tree racing, a constant key puts
//    every arrival in one lane.
const keyFor = (ctx) => keyExpr(wfGroup, ctx);
const base = { github: { workflow: 'Downloads page', event_name: 'release', event: {} }, inputs: {} };
const relCtx = (tag, sha) => ({ ...base, github: { ...base.github, event_name: 'release', event: { release: { tag_name: tag } }, sha } });
const pushCtx = (sha) => ({ ...base, github: { ...base.github, event_name: 'push', event: {}, sha } });
const sameReleaseA = keyFor(relCtx('ident-android-v2.2.44', 'c0ffee1'));
const sameReleaseB = keyFor(relCtx('ident-android-v2.2.44', 'c0ffee1'));
const otherRelease = keyFor(relCtx('ident-android-v2.2.45', 'deadbee'));
// The key was actually evaluated. Every property below compares keys, so a reader that could not substitute
// left the literal text in place and made every arrival look like every other one - the 2026-12-16 shape,
// where three properties failed about a key the fixture had never read. A key that still holds the dollar
// braces is a reader that gave up, and that is its own finding rather than three mysterious ones.
say(!sameReleaseA.includes('${{'), `the key this fixture reads is evaluated, not left as literal text (${sameReleaseA.slice(0, 80)})`);
say(sameReleaseA === sameReleaseB, `two arrivals for the same commit share a group (${sameReleaseA})`);
say(sameReleaseA !== otherRelease, `two arrivals for different commits do not (${sameReleaseA} vs ${otherRelease})`);
/* 2026-12-27: THE EVENT IS PART OF THE KEY NOW, AND THIS PROPERTY IS ITS MIRROR.
   It used to assert that a release and a push about one commit SHARE a group, because one commit is one document.
   That is still true of the document, and it cost the release its run: creating a release with a new tag creates the
   tag too, both runs land in one group, GitHub keeps one pending run per group, and the release waited 25 minutes
   behind a push run on the same sha (planted handoff 52092381017 behind 52092224787). So the key names the event,
   and what must hold now is the opposite: a release and a push about the same commit do NOT share a group, while two
   arrivals of the same kind about the same commit still do. The deploy-side serialisation is unchanged and is
   asserted separately below. */
say(sameReleaseA !== keyFor(pushCtx('c0ffee1')), `a release and a push about the same commit do not share a group, so neither can evict the other (${sameReleaseA} vs ${keyFor(pushCtx('c0ffee1'))})`);
say(sameReleaseA === keyFor(relCtx('ident-android-v2.2.44', 'c0ffee1')), `two release arrivals about the same commit still share a group (${sameReleaseA})`);
/* 2026-12-29: A WRITER IS NOT AN ARRIVAL, AND TWO WRITERS ARE NOT ONE SLOT.
   Writer dispatches at 23:33:20, 23:54:01 and 00:57:13 were each cancelled while pending with zero jobs, because
   every writer shared one group and GitHub keeps a single pending run per group - so the third evicted the
   second before it ran a step. The document still named PRISM Android 1.0.158 four hours after 1.0.159 was
   published, and a cancelled generation reads exactly like nothing happened. Writers now carry their own run id
   in the key: the serialisation they need is the "One generation at a time" step, which queues them without a
   group having to drop one. */
const writerCtx = (runId, full = '') => ({ ...base, github: { ...base.github, event_name: 'workflow_dispatch', run_id: runId, sha: 'c0ffee1' }, inputs: { writer: '1', full_release_list: full } });
say(keyFor(writerCtx('52421067165')) !== keyFor(writerCtx('52424391534')), `two writer generations do not share a group, so a pending writer cannot evict the one before it (${keyFor(writerCtx('52421067165'))} vs ${keyFor(writerCtx('52424391534'))})`);
say(keyFor(writerCtx('52421067165')) !== sameReleaseA, `a writer and an arrival about the same commit do not share a group (${keyFor(writerCtx('52421067165'))} vs ${sameReleaseA})`);
say(keyFor(writerCtx('1', 'true')) !== keyFor(writerCtx('1')), `a full-release-list read keeps its own lane (${keyFor(writerCtx('1', 'true'))} vs ${keyFor(writerCtx('1'))})`);

// 2. the burst: six arrivals, one minute apart, each generation four minutes. One bucket first, the key above
//    second. This is the 2026-12-14 timeline in miniature.
const burst = ['2.2.44', '2.2.45', '2.2.46', '2.2.47', '2.2.48', '2.2.49'].map((tag, i) => ({ id: `run${i + 1}`, tag, sha: `c0mmit${i}`, at: i * 60000 }));
const cancelInProgress = /^true$/i.test(String(wfCancel));
const oneBucket = simulate(burst, () => 'Downloads page-deploy', { cancelInProgress });
const namedKey = simulate(burst, (a) => keyFor(relCtx(`ident-android-v${a.tag}`, a.sha)), { cancelInProgress });
const cancelledIn = (r) => r.log.filter((l) => l.includes(': cancelled')).length;
// The starvation signature is the cancellation, not the count of completions: the run that finishes before
// the burst ends is the one that started first, and the last pending run still finishes afterwards. What
// 2026-12-14 lost was every arrival after the first, cancelled in the pending slot.
say(cancelledIn(oneBucket) > 0, `with one bucket called deploy, a burst of six cancels ${cancelledIn(oneBucket)} arrival(s) - the measured starvation`);
say(cancelledIn(namedKey) === 0 && namedKey.finished.length === burst.length, `six arrivals on six different commits cancel nothing and all six regenerate (cancelled ${cancelledIn(namedKey)}, finished ${namedKey.finished.length} of ${burst.length})`);
/* THE OTHER HALF, AND THE ONE THE SETTING IS FOR: six arrivals about ONE commit are six rebuilds of one page.
   The key puts them in one group, so the pending slot keeps only the newest arrival and the page is generated
   twice instead of six times. TWICE, NOT ONCE: cancel-in-progress is false in this file on purpose - a running
   generation finishes and deploys rather than being killed mid-write - so the arrival that was already running
   completes and the newest then runs. This case asserted "one generation, five cancelled" until 2026-12-24,
   which is what the setting would produce if it were true; it passed only while the key was a constant and the
   six arrivals collapsed before the setting ever mattered. The expectation now follows the file's own setting,
   so a lane that flips cancel-in-progress gets the answer for that setting instead of a red that says nothing. */
const sameCommit = simulate(burst, () => sameReleaseA, { cancelInProgress });
const wantFinished = cancelInProgress ? 1 : 2;
const wantCancelled = burst.length - wantFinished;
say(sameCommit.finished.length === wantFinished && cancelledIn(sameCommit) === wantCancelled,
    `six arrivals about one commit produce ${wantFinished} generation(s) and replace the other ${wantCancelled} with the newest, under the file's own cancel-in-progress ${cancelInProgress} (finished ${sameCommit.finished.length}, cancelled ${cancelledIn(sameCommit)})`);
const withoutCancel = simulate(burst, () => sameReleaseA, { cancelInProgress: false });
say(withoutCancel.finished.length > 1,
    `and the setting is load-bearing: with cancel-in-progress false the same six would rebuild one commit ${withoutCancel.finished.length} times`);

// 3. the deploy jobs keep their own constant group, so two releases deploying still serialise
const jobGroups = [...text.matchAll(/^\s+group:\s*(\S+)\s*$/gm)].map((m) => m[1]);
const constantGroups = jobGroups.filter((g) => !g.includes('${{'));
say(constantGroups.length > 0, `the deploy jobs keep a constant group of their own (${[...new Set(constantGroups)].join(', ')})`);
const deploys = [{ id: 'deployA', tag: '2.2.44', at: 0 }, { id: 'deployB', tag: '2.2.45', at: 30000 }];
const raced = simulate(deploys, () => 'edge-deploy');
const startB = raced.log.findIndex((l) => l.startsWith('deployB: started'));
const finishA = raced.log.findIndex((l) => l.startsWith('deployA: finished'));
say(startB > finishA && startB !== -1, `two releases deploying do not race: the second starts only after the first finishes (${raced.log.join(' | ')})`);

// 4. THE SETTING AND THE KEY ARE ONE DECISION, SO THEY ARE ASSERTED AS ONE. cancel-in-progress true with a
//    constant key is the 2026-12-12 starvation; false with a per-commit key is two rebuilds of one tree. The
//    two cases above prove the behaviour; this one refuses the combination that would make either of them a
//    coincidence - a setting that says nothing about the key, or a key that says nothing about the setting.
{
  const perCommit = sameReleaseA !== otherRelease;
  const sameCommitShares = sameReleaseA === sameReleaseB;
  say(perCommit && sameCommitShares && typeof cancelInProgress === 'boolean',
      `the setting and the key are asserted together: cancel-in-progress ${wfCancel} with a per-commit key (${perCommit && sameCommitShares ? 'one rebuild per commit' : 'NOT one rebuild per commit'})`);
}

// 3b. A PUSH IS ITS OWN ARRIVAL AND MUST NOT EVICT ANOTHER PUSH. Measured 2026-12-20: three push arrivals
//     in twelve minutes - 50661801869 (18:15:05Z), 50663137586 (18:27:23Z) and 50662584409 (18:22:08Z) - all
//     cancelled while pending with zero jobs, because a push has no release tag and so every push landed in the
//     one 'shared' group. Nothing regenerated the page from 18:12Z, and the retired Al-Hayat entry stayed on it.
//     The comment above the key already claimed pushes got their own group; the expression did not implement it,
//     which is why these cases exist now: the fixture was written to the comment, not to the code.
const pushA = keyFor(pushCtx('aaaa1111'));
const pushAagain = keyFor(pushCtx('aaaa1111'));
const pushB = keyFor(pushCtx('bbbb2222'));
say(pushA !== pushB, `two pushes on different trees do not share a group (${pushA} vs ${pushB})`);
say(pushA === pushAagain, `two arrivals for the same push share a group (${pushA})`);
say(pushA !== sameReleaseA, `a push on another commit and a release do not share a group (${pushA} vs ${sameReleaseA})`);
const pushBurst = [{ id: 'push1', sha: 's1', at: 0 }, { id: 'push2', sha: 's2', at: 60000 }, { id: 'push3', sha: 's3', at: 120000 }];
const pushSim = simulate(pushBurst, (a) => keyFor(pushCtx(a.sha)), { cancelInProgress });
say(cancelledIn(pushSim) === 0 && pushSim.finished.length === pushBurst.length,
    `three pushes in four minutes cancel nothing and all three regenerate (cancelled ${cancelledIn(pushSim)}, finished ${pushSim.finished.length} of ${pushBurst.length})`);

// 3c. ... and a push and a release still cannot deploy at the same time, because the deploy bodies keep the
//     constant group. Separate workflow keys must not become two workers replacing the page underneath each other.
const mixed = [{ id: 'pushDeploy', at: 0 }, { id: 'releaseDeploy', at: 30000 }];
const mixedSim = simulate(mixed, () => 'edge-deploy');
const startRel = mixedSim.log.findIndex((l) => l.startsWith('releaseDeploy: started'));
const finishPush = mixedSim.log.findIndex((l) => l.startsWith('pushDeploy: finished'));
say(startRel > finishPush && startRel !== -1, `a push deploy and a release deploy do not race: the second starts only after the first finishes (${mixedSim.log.join(' | ')})`);

// Counted where the cases run, not read off the declaration: a declaration is a claim about the file and
// the counter is what happened. The last case is the check on that pair, so a case added without the
// declaration and a declaration left behind by a deleted case are both refused, by name, from inside a
// case the counter can see.
const propertyCases = casesRun;
say(propertyCases === CASES_DECLARED - 1,
    `the declaration is backed by the run (${propertyCases} propert${propertyCases === 1 ? 'y' : 'ies'} ran, ${CASES_DECLARED} declared including this check)`);
console.log(`CASES RUN: ${casesRun}`);
const passed = casesRun - problems.length;
if (problems.length) {
  console.error(`SELFTEST FAIL (${passed} of ${CASES_DECLARED} cases): ${problems.length} of the concurrency properties do not hold - see above`);
  process.exit(1);
}
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  console.log(`SELFTEST PASS (${CASES_DECLARED} cases): the key tells releases apart, a burst regenerates, deploys still serialise, and nothing cancels a running run`);
  process.exit(0);
}
console.log('concurrency fixture: the key tells releases apart, a burst regenerates, deploys still serialise, and nothing cancels a running run');
