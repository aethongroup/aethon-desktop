#!/usr/bin/env node
/* Does this push make the feed due?

 * WHY THIS EXISTS. feed-due decides due-ness from the RELEASE LIST: a release published after the live feed's
 * generated stamp makes it due, and nothing else does. That is true of releases and false of the feed's own
 * rules - on 2027-01-01 a wording change in availability-reasons.json was committed, the push started the
 * "arrival, marks only" variant, feed-due ran on its clock and answered NOT DUE because no release had been
 * published since the stamp, and the change sat in the repository while the host kept serving the old
 * sentences. The instrument was asking a copy of the fact (the release list) instead of the fact (did
 * anything the feed is generated FROM change).
 *
 * THE GUARD IS THE WHOLE DESIGN. A push that touches a feed INPUT makes the feed due and asks for a writer.
 * A push that touches only the feed's OUTPUTS must not, or the writer's own commit asks for another writer
 * and the loop never ends - and that is the case that happens every single time, so it is the one the
 * self-test plants first. A push touching both is due on the input's account, once.
 *
 * Usage:
 *   node tools/release/feed-input-push.mjs --commits-json '<json>'   # prints a verdict line, exit 0 due / 1 not due
 *   node tools/release/feed-input-push.mjs --selftest
 */
import { pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* WHAT THE FEED IS GENERATED FROM. A change here changes what the document says, and no release is needed to
   make that true. The reason wording lives inside availability-reasons.json, so it is the same line. */
export const FEED_INPUTS = [
  'tools/release/availability-reasons.json',
  'tools/release/derive-downloads.mjs',
  'tools/release/mirror-version-redirects.mjs',
  'tools/release/datum-dl-worker/retired-prefixes.mjs',
];

/* WHAT THE WRITER PRODUCES. A push that touches only these is the writer's own work arriving, and asking for
   another writer from it is the loop. Kept as a list rather than "anything not an input" so that a new file
   nobody has classified neither dispatches nor is silently treated as an output. */
export const FEED_OUTPUTS = [
  'downloads/versions.json',
  'downloads/build.json',
  'downloads/duplicate-names.json',
  'downloads/_redirects',
];

const norm = (p) => String(p || '').replace(/^\.\//, '').trim();

export function changedPaths(commits) {
  const out = new Set();
  for (const c of commits || []) {
    for (const key of ['added', 'modified', 'removed']) {
      for (const p of (c && c[key]) || []) out.add(norm(p));
    }
  }
  return [...out];
}

/* The decision, pure, so the self-test drives every ending without a network or a push. */
export function decide(commits, inputs = FEED_INPUTS, outputs = FEED_OUTPUTS) {
  const paths = changedPaths(commits);
  const touchedInputs = paths.filter((p) => inputs.includes(p));
  const touchedOutputs = paths.filter((p) => outputs.includes(p));
  const unclassified = paths.filter((p) => !inputs.includes(p) && !outputs.includes(p));
  if (touchedInputs.length) {
    return { due: true, why: `this push changes ${touchedInputs.join(', ')}, which the feed is generated from`, touchedInputs, touchedOutputs, unclassified };
  }
  if (touchedOutputs.length && !unclassified.length) {
    return { due: false, why: `this push changes only the feed's own outputs (${touchedOutputs.join(', ')}), so asking for a writer here would be the writer asking for itself`, touchedInputs, touchedOutputs, unclassified };
  }
  return { due: false, why: paths.length ? `this push changes nothing the feed is generated from (${paths.length} path(s), ${touchedOutputs.length} of them outputs)` : 'this push names no changed paths', touchedInputs, touchedOutputs, unclassified };
}

function selftest() {
  let failed = 0;
  const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };

  const onlyOutput = [{ modified: ['downloads/versions.json', 'downloads/build.json'] }];
  const v1 = decide(onlyOutput);
  check('a push that touches ONLY the feed\'s outputs does not make it due - the case that would loop forever',
    v1.due === false && /outputs/.test(v1.why), JSON.stringify(v1));

  const onlyInput = [{ modified: ['tools/release/availability-reasons.json'] }];
  const v2 = decide(onlyInput);
  check('a push that touches a feed input does make it due, and names the input',
    v2.due === true && v2.why.includes('availability-reasons.json'), JSON.stringify(v2));

  const both = [{ modified: ['tools/release/derive-downloads.mjs', 'downloads/versions.json'] }];
  const v3 = decide(both);
  check('a push that touches both is due on the input\'s account, once',
    v3.due === true && v3.touchedOutputs.length === 1, JSON.stringify(v3));

  const unrelated = [{ added: ['docs/clone-fresh-per-push.md'] }];
  check('a push that touches neither is not due', decide(unrelated).due === false, JSON.stringify(decide(unrelated)));

  const empty = [];
  check('a push with no changed paths is not due, and says so rather than guessing',
    decide(empty).due === false && /names no changed paths/.test(decide(empty).why), JSON.stringify(decide(empty)));

  const split = [{ added: ['tools/release/availability-reasons.json'] }, { modified: ['downloads/versions.json'] }];
  check('the paths are collected across every commit in the push',
    decide(split).due === true && decide(split).touchedOutputs.length === 1, JSON.stringify(decide(split)));

  const unknown = [{ modified: ['tools/release/something-new.mjs'] }];
  const v4 = decide(unknown);
  check('a path nobody has classified does not dispatch, and is reported as unclassified',
    v4.due === false && v4.unclassified.length === 1, JSON.stringify(v4));

  if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
  console.log('SELFTEST: every planted case behaved, in both directions');
}

if (IS_PROGRAM) {
  if (process.argv.includes('--selftest')) selftest();
  else {
    const i = process.argv.indexOf('--commits-json');
    const raw = i >= 0 ? process.argv[i + 1] : '[]';
    let commits;
    try { commits = JSON.parse(raw); } catch (e) { console.log('COULD-NOT-RUN: the commits payload is not JSON (' + e.message + ')'); process.exit(3); }
    const v = decide(commits);
    console.log((v.due ? 'DUE' : 'NOT-DUE') + ': ' + v.why);
    if (v.unclassified.length) console.log('unclassified path(s), neither an input nor an output: ' + v.unclassified.join(', '));
    process.exit(v.due ? 0 : 1);
  }
}
