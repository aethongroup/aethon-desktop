#!/usr/bin/env node
/* TWO CONSTANTS IN TWO FILES THAT MUST RELATE, SO THE RELATION IS CHECKED IN BOTH DIRECTIONS, NOT COMMENTED.
 *
 * Measured 2027-01-02: .github/workflows/feed-due.yml asked the writer to run only after 240 minutes of quiet,
 * while tools/release/derive-downloads.mjs let the document claim fresh for 1560 minutes. Nothing compared
 * them, so the feed claimed to be current for six times longer than anything would ever ask it to move, and on
 * 31 December a three-hour-old snapshot read as fresh to every consumer that trusted it. A comment beside each
 * number would not have caught that, and will not catch the next person who edits one of them.
 *
 * So: the poller's backstop must be STRICTLY SHORTER than the feed's tolerance. Strictly, because equal numbers
 * mean the document goes stale at the same moment the poller is allowed to notice, which reads as stale for the
 * length of a generation every cycle.
 *
 * usage: node tools/release/check-feed-cadence.mjs [--feed-due FILE] [--generator FILE] [--self-test]
 * exit: 0 the backstop is shorter than the tolerance, 1 it is not (both numbers named), 3 a number could not
 *       be read - which is never a pass, because "could not compare" is the state that produced this defect.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const FEED_DUE = opt('feed-due', '.github/workflows/feed-due.yml');
const GENERATOR = opt('generator', 'tools/release/derive-downloads.mjs');

/* The poller's number, read from the shell line that uses it: `backstop=$(( 30 ))`. Read, never restated -
   a second copy of the number is how the daily cron name drifted into four conditions on 2026-12-27. */
export function backstopMinutes(text) {
  const m = /^[ \t]*backstop=\$\(\([ \t]*([0-9]+)(?:[ \t]*\*[ \t]*([0-9]+))?[ \t]*\)\)/m.exec(String(text || ''));
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] === undefined ? 1 : Number(m[2]);
  return Number.isFinite(a) && Number.isFinite(b) ? a * b : null;
}
/* The feed's tolerance, read from the constant that writes both staleAfter and max_age_seconds. */
export function toleranceMinutes(text) {
  const m = /const STALE_AFTER_MINUTES = ([0-9]+);/.exec(String(text || ''));
  return m ? Number(m[1]) : null;
}

export function judge(backstop, tolerance) {
  const unread = [];
  if (!Number.isFinite(backstop) || backstop <= 0) unread.push('the poller\'s backstop could not be read from feed-due.yml (expected a `backstop=$(( N ))` line)');
  if (!Number.isFinite(tolerance) || tolerance <= 0) unread.push('the feed\'s tolerance could not be read from derive-downloads.mjs (expected `const STALE_AFTER_MINUTES = N;`)');
  if (unread.length) return { unread, fail: null };
  if (backstop >= tolerance) {
    return { unread: [], fail: `the poller asks the writer to run after ${backstop} minute(s) of quiet while the feed claims fresh for ${tolerance} - the document goes stale at the same moment or before the poller may notice, so every quiet cycle ends with a document that reads stale while nothing is wrong` };
  }
  /* AND THE OTHER DIRECTION, WHICH IS THE DEFECT THIS FILE EXISTS FOR. A backstop shorter than the tolerance is
     not enough on its own: 240 minutes against 1560 satisfied it, and that is precisely what shipped - a
     document claiming fresh for six times longer than anything would ever ask it to move, so a three-hour-old
     snapshot read as current. The tolerance is the number of intervals a snapshot may miss: one is usable, two
     is not. More than two intervals of slack is the fault, whatever the pair happens to be. */
  if (tolerance > 2 * backstop) {
    return { unread: [], fail: `the feed claims fresh for ${tolerance} minute(s) while the poller asks the writer to run after ${backstop} - that is ${(tolerance / backstop).toFixed(1)} intervals of slack, and a snapshot may miss only one (two at the outside). A document this tolerant reads as current long after anything would ask it to move` };
  }
  return { unread: [], fail: null };
}

if (argv.includes('--self-test')) {
  let failed = 0;
  const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };

  check('the backstop is read from the shell line, not restated', backstopMinutes('          backstop=$(( 30 ))') === 30, String(backstopMinutes('          backstop=$(( 30 ))')));
  check('a multiplied form is read as its product', backstopMinutes('          backstop=$(( 4 * 60 ))') === 240, String(backstopMinutes('          backstop=$(( 4 * 60 ))')));

  let r = judge(30, 60);
  check('a 30-minute backstop under a 60-minute tolerance passes', !r.fail && !r.unread.length, r.fail || r.unread.join('; '));

  r = judge(90, 60);
  check('THE PLANTED CASE: a 90-minute backstop under a 60-minute tolerance is refused, naming both numbers',
    !!r.fail && /90 minute/.test(r.fail) && /60/.test(r.fail), r.fail || 'no finding');

  r = judge(240, 1560);
  check('THE CASE THAT ACTUALLY SHIPPED: a 240-minute backstop under a 1560-minute tolerance is refused, because the tolerance is 6.5 intervals',
    !!r.fail && /1560/.test(r.fail) && /240/.test(r.fail), r.fail || 'no finding');

  r = judge(60, 60);
  check('equal numbers are refused too - the document would go stale at the moment the poller may notice',
    !!r.fail, r.fail || 'no finding');

  r = judge(null, 60);
  check('an unreadable backstop is could-not-run, never a pass', r.unread.length === 1 && !r.fail, JSON.stringify(r));

  r = judge(30, null);
  check('an unreadable tolerance is could-not-run, never a pass', r.unread.length === 1 && !r.fail, JSON.stringify(r));

  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: 7 cases - the backstop is read in both forms, a shorter backstop inside two intervals passes, a longer one, an equal one and a six-interval tolerance are refused with both numbers named, and an unreadable number on either side is could-not-run');
  process.exit(failed ? 1 : 0);
}

const isEntry = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) {
let feedDue = '', generator = '';
try { feedDue = readFileSync(FEED_DUE, 'utf8'); } catch (e) { console.log(`COULD-NOT-RUN: ${FEED_DUE} could not be read (${e.message}), so the poller's backstop was not compared with the feed's tolerance`); process.exit(3); }
try { generator = readFileSync(GENERATOR, 'utf8'); } catch (e) { console.log(`COULD-NOT-RUN: ${GENERATOR} could not be read (${e.message}), so the feed's tolerance was not compared with the poller's backstop`); process.exit(3); }

const backstop = backstopMinutes(feedDue);
const tolerance = toleranceMinutes(generator);
const { unread, fail } = judge(backstop, tolerance);
for (const u of unread) console.log('COULD-NOT-RUN: ' + u);
if (unread.length) process.exit(3);
if (fail) { console.log('FAIL: ' + fail); process.exit(1); }
console.log(`feed cadence: the poller asks the writer to run after ${backstop} minute(s) of quiet and the feed claims fresh for ${tolerance}, so a snapshot is asked to move well before it reads as current`);
}
