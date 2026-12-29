#!/usr/bin/env node
/* ONE NUMBER, TWO REPOSITORIES, AND SOMETHING THAT WATCHES THEM AGREE.

   The ?v= cache-buster on an asset URL is written by each repository's own stamper and read by
   aethon-desktop's payload-stamp-check. Its width is declared once for the fleet in
   tools/release/content-id.json (label_hex) - but eon cannot read another repository's file at build time, so
   eon carries the number in tools/label-width.json as well. A mirrored declaration is the thing the fleet is
   removing, so it cannot stand unwatched: this compares the two and refuses by name when they differ. A
   build-time fetch of the fleet file would turn a missing network into a failed build, which is the class of
   problem we spent 2026-12-29 deleting, so the fetch lives here instead, where a network failure is a
   could-not-measure and not a broken build.

   THE ARGUMENTS ARE PARSED, NOT SEARCHED FOR. On 2026-12-29 the push lane found that this script took
   --selftest and quietly ran the LIVE check for --self-test, the spelling used everywhere else in the tree:
   a misspelling produced an AGREE that read like a passing selftest. A guard you can misspell your way past
   is not a guard, so an argument this script does not know is a REFUSAL naming the argument and the ones it
   accepts. Both spellings of the selftest work, because both are in the tree and neither should be a trap.

   Exit: 0 the two agree, 1 they disagree (both numbers and both paths named), 2 the arguments were refused,
   3 could not measure (a source unreadable, or a file that does not carry the field).

   --last-agreed <stamp> adds when this check last agreed, when the caller knows it. A warning that repeats
   identically on every push reads as fresh every time; the thing that matters is a gap that has lasted a
   week, and that is only visible beside a date.

   --selftest (--self-test) proves it can fail. A comparison of two files that both say 8 passes whether or
   not it is reading the right field, so the selftest points the same code at a doctored pair and requires a
   DISAGREE naming both numbers, and at a pair missing the field and requires a COULD-NOT-MEASURE.
*/
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LOCAL = { label: 'aethon-desktop tools/release/content-id.json', field: 'label_hex' };
export const REMOTE = {
  label: 'aethongroup/eon tools/label-width.json',
  url: 'https://raw.githubusercontent.com/aethongroup/eon/main/tools/label-width.json',
  field: 'label_hex',
};
export const ACCEPTS = '--selftest (or --self-test), --last-agreed <stamp>, or nothing for the live comparison';

/* THE ARGUMENTS. Pure, and exported, so the selftest can hand it a misspelling and require a refusal. */
export function parseArgs(argv) {
  const out = { mode: 'live', lastAgreed: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--selftest' || a === '--self-test') out.mode = 'selftest';
    else if (a === '--last-agreed') {
      const v = argv[++i];
      if (!v || v.startsWith('--')) return { error: '--last-agreed needs a stamp after it, and nothing followed it' };
      out.lastAgreed = v;
    } else return { error: `this script does not take ${JSON.stringify(a)}` };
  }
  return out;
}

/* The comparison, on values rather than on files, so the selftest can hand it a doctored pair. */
export function compareWidths(local, remote) {
  const bad = [];
  for (const [side, v] of [['the fleet file', local], ['eon', remote]]) {
    if (!Number.isInteger(v)) bad.push(`${side} declares ${JSON.stringify(v)}, which is not a width`);
  }
  if (bad.length) {
    return { state: 'COULD-NOT-MEASURE', line: `${bad.join('; ')}, so the two label widths were not compared` };
  }
  if (local !== remote) {
    return {
      state: 'DISAGREE',
      line: `the fleet declares a ${local}-hex ?v= label (${LOCAL.label}) and eon declares ${remote} (${REMOTE.label}), so a label one of them writes is a label the other cannot match - a label that is not matched is not checked, and it is not a hole either`,
    };
  }
  return { state: 'agree', line: `both declare a ${local}-hex ?v= label (${LOCAL.label} and ${REMOTE.label})` };
}

/* WHEN THIS LAST AGREED, when the caller knows it. Silence when it does not: an invented date would be
   worse than no date, and the scheduled run is what turns a long gap red regardless. */
export function withHistory(line, lastAgreed) {
  const stamp = (lastAgreed || '').trim();
  return stamp ? `${line} - the last agreement on record was ${stamp}` : line;
}

function readField(text, field) {
  try {
    return JSON.parse(text)[field];
  } catch {
    return undefined;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) {
    console.log(`REFUSED: ${args.error}. This script accepts ${ACCEPTS}.`);
    return 2;
  }
  if (args.mode === 'selftest') return selftest();
  const lastAgreed = args.lastAgreed;

  let localText;
  try {
    localText = readFileSync(join(ROOT, 'tools/release/content-id.json'), 'utf8');
  } catch (e) {
    console.log(`COULD-NOT-RUN: ${LOCAL.label} could not be read (${e.code || e.message}), so the fleet's label width is unknown and nothing was compared`);
    return 3;
  }
  let remoteText;
  try {
    const r = await fetch(REMOTE.url, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) {
      console.log(withHistory(`COULD-NOT-RUN: ${REMOTE.label} answered HTTP ${r.status}, so eon's label width was not read and nothing was compared`, lastAgreed));
      return 3;
    }
    remoteText = await r.text();
  } catch (e) {
    console.log(withHistory(`COULD-NOT-RUN: ${REMOTE.label} could not be fetched (${e.message}), so nothing was compared - a network this run did not have is not a disagreement`, lastAgreed));
    return 3;
  }

  const v = compareWidths(readField(localText, LOCAL.field), readField(remoteText, REMOTE.field));
  if (v.state === 'agree') console.log(`AGREE: ${v.line}`);
  else if (v.state === 'DISAGREE') console.log(`DISAGREE: ${v.line}`);
  else console.log(withHistory(`COULD-NOT-RUN: ${v.line}`, lastAgreed));
  return v.state === 'agree' ? 0 : v.state === 'DISAGREE' ? 1 : 3;
}

function selftest() {
  let fail = 0;
  const ok = (name, cond, got) => {
    if (cond) console.log(`PASS ${name}`);
    else { console.log(`FAIL ${name}${got !== undefined ? ' - got ' + got : ''}`); fail++; }
  };

  /* THE ARGUMENTS FIRST, because a misspelled flag skipping the selftest is the trap that was measured.
     --self-test has to reach the selftest, and anything else has to be refused rather than ignored. */
  ok('--selftest runs the selftest', parseArgs(['--selftest']).mode === 'selftest', JSON.stringify(parseArgs(['--selftest'])));
  ok('--self-test, the spelling used elsewhere in the tree, runs the same selftest', parseArgs(['--self-test']).mode === 'selftest', JSON.stringify(parseArgs(['--self-test'])));
  ok('no argument is the live comparison', parseArgs([]).mode === 'live', JSON.stringify(parseArgs([])));
  const typo = parseArgs(['--self-testt']);
  ok('a misspelled selftest flag is REFUSED rather than run as the live check', Boolean(typo.error), JSON.stringify(typo));
  ok('and the refusal names the flag it did not recognise', String(typo.error).includes('--self-testt'), typo.error);
  const bare = parseArgs(['--last-agreed']);
  ok('--last-agreed with nothing after it is refused', Boolean(bare.error), JSON.stringify(bare));
  ok('--last-agreed carries its stamp', parseArgs(['--last-agreed', '2026-12-20T04:20:11Z']).lastAgreed === '2026-12-20T04:20:11Z');

  const agree = compareWidths(8, 8);
  ok('two files that both declare 8 agree', agree.state === 'agree', agree.line);

  /* THE DOCTORED PAIR. This is the half that matters: without it the check passes for the wrong reason. */
  const drifted = compareWidths(8, 12);
  ok('a doctored pair disagrees', drifted.state === 'DISAGREE', drifted.line);
  ok('and it names BOTH numbers', drifted.line.includes('8') && drifted.line.includes('12'), drifted.line);
  ok('and it names both files', drifted.line.includes('content-id.json') && drifted.line.includes('label-width.json'), drifted.line);

  const missing = compareWidths(8, undefined);
  ok('a file that does not carry the field is could-not-measure, not agreement', missing.state === 'COULD-NOT-MEASURE', missing.line);
  ok('and it says which side was unreadable', missing.line.includes('eon'), missing.line);

  const notNumber = compareWidths('8', 8);
  ok('a width that is a string is refused rather than compared as one', notNumber.state === 'COULD-NOT-MEASURE', notNumber.line);

  /* THE HISTORY LINE. A gap is only visible beside a date, and an invented date would be worse than none. */
  const dated = withHistory(missing.line, '2026-12-20T04:20:11Z');
  ok('a known last agreement is carried into the line', dated.includes('2026-12-20T04:20:11Z'), dated);
  ok('an unknown one adds nothing rather than inventing a date', withHistory(missing.line, '') === missing.line);

  /* The real files, read from disk, so the shape this repository actually has is exercised too. */
  const real = readField(readFileSync(join(ROOT, 'tools/release/content-id.json'), 'utf8'), LOCAL.field);
  ok(`the fleet file on disk declares an integer width (${real})`, Number.isInteger(real), real);

  console.log(fail ? `LABEL-WIDTH-AGREEMENT SELFTEST FAILED (${fail})` : `LABEL-WIDTH-AGREEMENT SELFTEST PASS (${17 - fail} cases)`);
  return fail ? 1 : 0;
}

if (process.argv[1] && process.argv[1].endsWith('label-width-agreement.mjs')) {
  process.exit(await main());
}
