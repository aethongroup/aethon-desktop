#!/usr/bin/env node
/*
 * A check the cadence skipped must leave the previous answer standing - in the state the card paints, not only
 * in the log line that says so.
 *
 * The defect this exists for, measured 2026-12-24 on LUCID 1.10.156 against the live feed: updCheck() set
 * status='checking' on entry, and its skip branch read
 *   upd.status = upd.status === 'checking' ? 'idle' : upd.status
 * which, the status having just been set to 'checking', is always 'idle'. So a cadence skip erased an
 * "available 1.10.157" the previous check had found, while the log printed "the previous answer stands" at the
 * same moment. The update card disappeared and a person on 1.10.156 had no way to update at all.
 *
 * Three things are checked, and each one alone would have missed it:
 *   1. the behaviour - what stateAfterSkip returns for each status a check can start from;
 *   2. the shape - main.js calls it, and the old expression is gone from that branch;
 *   3. the planted fault - the rule the old code implemented is fed the same states and must FAIL the same
 *      expectations, so this fixture is known to be able to go red.
 *
 *   node tools/desktop/shell/check-skip-keeps-answer.mjs
 *   node tools/desktop/shell/check-skip-keeps-answer.mjs --self-test   (the same cases; the fleet discovers
 *                                                                       self-tests by that flag)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
const doc = require(path.join(ROOT, 'lucid-desk-src', 'update-doc.cjs'));

const SELF_TEST = process.argv.includes('--self-test');
let bad = 0;
const fail = (m) => { bad += 1; console.log('FAIL: ' + m); };
const ok = (m) => console.log('ok   ' + m);

/* 1. THE BEHAVIOUR. */
const cases = [
  /* the one that cost the card: an available version must survive a skip */
  [{ status: 'available', version: '1.10.157', url: 'u', sha256Url: 's', error: null, errorKind: null },
   { status: 'available', version: '1.10.157' }, 'an available version stands through a skipped check'],
  /* an error must survive too: a skip is not a clean bill of health */
  [{ status: 'unknown', error: 'the document answered 304 and this install has no row cached', errorKind: 'not_modified' },
   { status: 'unknown', error: 'the document answered 304 and this install has no row cached' }, 'an error stands through a skipped check'],
  /* a check already in flight cannot be restored as 'checking' - that would spin forever */
  [{ status: 'checking' }, { status: 'idle' }, 'a skip that finds a check in flight settles to idle'],
  /* nothing known before the check */
  [undefined, { status: 'idle' }, 'a skip on a fresh process is idle'],
  /* 'current' is an answer too */
  [{ status: 'current', version: '1.10.157' }, { status: 'current', version: '1.10.157' }, 'a current answer stands through a skipped check']
];
for (const [before, want, label] of cases) {
  const got = doc.stateAfterSkip(before);
  const wrong = Object.keys(want).filter((k) => got[k] !== want[k]);
  if (wrong.length) fail(`${label}: ${wrong.map((k) => `${k}=${JSON.stringify(got[k])} wanted ${JSON.stringify(want[k])}`).join(', ')}`);
  else ok(label);
}

/* 2. THE SHAPE. A helper nobody calls proves nothing, and the expression that caused the defect must be gone. */
const mainSrc = fs.readFileSync(path.join(ROOT, 'lucid-desk-src', 'main.js'), 'utf8');
if (!/updDoc\.stateAfterSkip\(before\)/.test(mainSrc)) fail('main.js does not put the previous answer back through stateAfterSkip');
else ok('main.js restores the previous answer through stateAfterSkip');
if (/upd\.status\s*=\s*upd\.status\s*===\s*'checking'\s*\?\s*'idle'/.test(mainSrc)) fail("main.js still carries the expression that erased the answer (upd.status === 'checking' ? 'idle' : ...)");
else ok('the expression that erased the answer is gone from main.js');

/* 3. THE PLANTED FAULT. The rule the old code implemented, run through the same expectations, must fail them -
   otherwise this fixture is one that cannot go red and would have blessed the defect. */
const oldRule = (before) => ({ status: (before && before.status) === 'checking' ? 'idle' : 'idle', version: null });
let planted = 0;
for (const [before, want] of cases) {
  const got = oldRule(before);
  const wrong = Object.keys(want).filter((k) => got[k] !== want[k]);
  if (wrong.length) planted += 1;
}
if (planted === 0) fail('the old rule passed every expectation, so this fixture cannot tell the defect from the fix');
else ok(`the old rule fails ${planted} of ${cases.length} expectation(s), so this fixture can go red`);

console.log(bad ? `FAIL: ${bad} check(s)` : `${SELF_TEST ? 'SELF-TEST PASS' : 'PASS'}: ${cases.length} behaviour case(s), the shape, and the planted fault`);
process.exit(bad ? 1 : 0);
