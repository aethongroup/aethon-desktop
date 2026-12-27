#!/usr/bin/env node
// One reader for a step's log. Every gate that decides "did this work" from a log calls this instead of
// writing its own grep, so that a log can only ever produce one of four answers and none of them is a
// quiet green:
//
//   PASS          something ran, it exited 0, and nothing in the log contradicts that.
//   FAILED        a line says it failed, or a readback disagrees with what the step claimed, or it
//                 exited non-zero. Always carries the line that says so.
//   COULD-NOT-RUN something it needed to read could not be read, or there is no exit code and no
//                 failure sentence, so nothing in the log says the work happened. Always says what it
//                 could not read.
//   SKIPPED       a step that had to run did not run. Names the step.
//
// The rule that makes this worth having: a failure sentence with no recorded exit code is FAILED, never
// COULD-NOT-RUN (a refusal is a fact, not a gap), and no exit code with no failure sentence is
// COULD-NOT-RUN, never PASS (absence of evidence is not a pass).
//
// Exit codes of this tool carry the verdict, so a workflow step can call it and do nothing else:
//   0 PASS, 1 FAILED, 3 COULD-NOT-RUN, 4 SKIPPED.
//
// The fleet already uses exit 3 for "could not run" and 124 for a timeout, so those two exit codes are
// COULD-NOT-RUN here too, and any other non-zero exit is FAILED.
//
// Usage:
//   node tools/ci/log-verdict.mjs --log path/to/log [--exit CODE] [--json]
//   node tools/ci/log-verdict.mjs --self-test

import fs from 'node:fs';

export const PASS = 'PASS';
export const FAILED = 'FAILED';
export const COULD_NOT_RUN = 'COULD-NOT-RUN';
export const SKIPPED = 'SKIPPED';

// A line that says, in the step's own words, that the work failed. These are read before anything else:
// a refusal is a fact even when nothing recorded an exit code, which is the shape that produced
// "COULD-NOT-RUN" over a log that said "DEPLOY FAILED" in plain English.
const FAILURE = [
  /\bDEPLOY FAILED\b/i,
  /\bPUBLISH FAILED\b/i,
  /\bFAIL(ED)?:/,
  /^\s*FAILED\b/,
  /##\[error\]/,
  /^\s*\[error\]/i,
  /✘ \[ERROR\]/i,
  /\bAssertionError\b/,
  /Traceback \(most recent call last\)/,
  /\bfatal:/i,
  /^\s*not ok\b/,
  /Process completed with exit code [1-9]\d*/,
];

// A readback that disagrees with what the step claimed. The step can exit 0 and still be wrong: this is
// the deploy that reported success while the route answered with the previous version.
const DISAGREEMENT = [
  /\bexpected\b[^.\n]*\b(got|serves|answered|saw|found)\b/i,
  /\b(serves|answers|answered with)\b[^.\n]*\bversion\b[^.\n]*\bexpected\b/i,
  /\bstill (serves|answers|serving)\b/i,
  /\bdoes not match\b/i,
  /\bmismatch\b/i,
  /\breadback\b[^.\n]*\b(disagrees|differs|wrong)\b/i,
];

// A required step that did not run. A job's colour is decided by the steps that ran, so a skipped step
// leaves nothing red behind it and the job reads green.
const SKIP = [
  /^\s*SKIPPED\b/i,
  /\bNOT RUN:/,
  /\bstep .* was skipped\b/i,
  /\bskipped because\b/i,
  /##\[warning\][^\n]*\bskipped\b/i,
];

// Something the step needed could not be read. This is a gap in the evidence, not a failure: it says
// nothing about whether the thing being measured is good or bad, only that this log cannot tell.
const UNREADABLE = [
  /\bCOULD[- ]NOT[- ]RUN\b/i,
  /\bCOULD NOT MEASURE\b/i,
  /\bcould not parse\b/i,
  /\bdid not parse\b/i,
  /\bJSONDecodeError\b/,
  /\bExpecting value\b/,
  /\binvalid JSON\b/i,
  /\bcould not read\b/i,
  /\bcannot read\b/i,
  /\bunreadable\b/i,
  /\bno answer\b/i,
  /\bdid not answer\b/i,
  /\btimed out\b/i,
  /\btimeout\b/i,
  /\bHTTP 5\d\d\b/,
  /\b(answered|returned|got|status)\b[^.\n]*\b5\d\d\b/i,
  /\berror 1042\b/i,
];

// A log that was cut short. A page that shows the last fifty lines of a long step is not evidence that
// the step hung, and it is not evidence that it finished either.
const TRUNCATION = [
  /\btruncated\b/i,
  /\bshowing the last \d+ lines\b/i,
  /\b\d+ lines omitted\b/i,
  /\.\.\. \(\d+ lines?/,
  /… \d+ lines/,
];

// A counter that says nothing failed is not a failure: "0 failed", "failures: 0", "expected 0 failures".
//
// This is the one place where someone will be tempted to "fix" a false red by loosening the FAILURE
// patterns above, and that is the wrong repair: a reader that stops matching "FAIL:" turns a refused
// deploy back into a pass, which is the defect it was built to stop. If a healthy suite is being read as
// failed, the fix belongs here - teach the reader the counter shape that produced it - and the FAILURE
// list stays as it is. Fixture 14 is the case; it passes only because this line reads the count.
const ZERO_COUNTER = /(^|\s)0\s+(failed|failures|errors)\b|\b(failed|failures|errors)\s*[:=]\s*0\b|\bno failures\b/i;

// A COUNT IS A MEASUREMENT, AND A CHECKER MUST READ THE NUMBER RATHER THAN THE NOUN.
//
// The fleet writes its counts in one shape: "<n> <word>(s)", as in "0 mismatch(es)". Reading that word
// without its number turned a clean generation into a red on this reader's first two runs (b21412d,
// 2026-12-24): "link check: 94 row(s) checked, 0 transient retry(ies), 0 mismatch(es), 0 quarantined, 0
// could not be fetched" was graded FAILED on the word "mismatch". Dropping the phrase instead is the
// worse repair, because "3 mismatch(es)" would then read as a pass and ship the broken link this reader
// exists to refuse. So the number is parsed and it decides: zero is nothing to report, above zero is a
// failure that names its count, and a count nobody wrote down ("some mismatch(es)") is a failure rather
// than a guess. The FAILURE list above is untouched: a line that says FAIL: is a failure whatever
// numbers it carries.
//
// THE NOUN CAN BE THE SECOND WORD OF A COMPOUND. Measured the same evening, run 51612594910: the next shape
// the reader met was "94 row(s) compared, 0 kept at a higher version, 5 not comparable, 0 replaced-asset
// failure(s)", where the count is "0 replaced-asset failure(s)" - a number, a qualifier, then the noun. Read
// as a noun with no number, it refused a clean generation for the second time in an hour, so the count form
// allows one qualifier word before the noun.
const COUNT_NOUNS = String.raw`mismatch|disagreement|quarantined|unfetchable|regression|failure`;
const COUNT_WITH_NUMBER = new RegExp(String.raw`(?:^|\s)(\d+)\s+(?:([A-Za-z][A-Za-z-]*)\s+)?(${COUNT_NOUNS})\(([a-z]{1,3})\)`, 'gi');
const COUNT_NO_NUMBER = new RegExp(String.raw`(?:^|[^A-Za-z0-9])(?:${COUNT_NOUNS})\([a-z]{1,3}\)`, 'i');

// Read every count form in the log once. What comes back is what the reader needs to answer with a
// number instead of a word: the first count above zero, the first count form that carries no number at
// all, and the lines with the counted phrases removed so a bare noun left in prose still matches.
function countForms(lines) {
  const stripped = [];
  let positive = null;
  let unnumbered = null;
  for (const line of lines) {
    let number = null;
    let noun = null;
    const without = line.replace(COUNT_WITH_NUMBER, (_m, num, qualifier, word, suffix) => {
      if (number === null && Number(num) > 0) {
        number = Number(num);
        noun = `${qualifier ? `${qualifier} ` : ''}${word}(${suffix})`;
      }
      return ' ';
    });
    if (number !== null && positive === null) positive = { line: line.trim(), number, noun };
    if (unnumbered === null && COUNT_NO_NUMBER.test(without)) unnumbered = line.trim();
    stripped.push(without);
  }
  return { positive, unnumbered, stripped };
}

// A LINE THAT SAYS WHAT IT IS NOT IS NOT THE THING IT DENIES. Measured 2026-12-24, run 51619546158: the download
// generator's own summary of a held-out part reads "This is absence, not a mismatch: a published part that does
// not match its record still refuses the whole generation." It says in plain words that nothing disagreed, and
// the reader graded it FAILED because the words "mismatch" and "does not match" appear in it. The sentence exists
// to tell a reader which case this is, so the reader has to read it: a line that frames itself as absence is not
// a disagreement, and the phrases that do the framing are listed here rather than guessed at.
const ABSENCE_STATEMENT = /\babsence,?\s+not\s+a\s+mismatch\b|\bnot\s+a\s+mismatch\b|\bno\s+mismatches?\b|\bnothing\s+(?:here\s+)?disagrees\b/i;

function firstMatch(lines, patterns) {
  for (const line of lines) {
    if (ZERO_COUNTER.test(line)) continue;
    if (patterns === DISAGREEMENT && ABSENCE_STATEMENT.test(line)) continue;
    for (const re of patterns) {
      if (re.test(line)) return line.trim();
    }
  }
  return null;
}

function allMatches(lines, patterns) {
  const out = [];
  for (const line of lines) {
    if (ZERO_COUNTER.test(line)) continue;
    if (patterns.some((re) => re.test(line))) out.push(line.trim());
  }
  return out;
}

/**
 * Read one log and answer with exactly one verdict.
 *
 * @param {string} logText  the step's log, as text
 * @param {object} [opts]
 * @param {number|null} [opts.exitCode]  the step's exit code, when one was recorded
 * @param {string} [opts.logPath]        the path the log came from, for the reason when it cannot be read
 * @returns {{verdict: string, line: string|null, reason: string, exitCode: number|null, truncated: boolean}}
 */
export function logVerdict(logText, opts = {}) {
  const exitCode = Number.isInteger(opts.exitCode) ? opts.exitCode : null;
  const where = opts.logPath ? ` (${opts.logPath})` : '';

  if (typeof logText !== 'string' || logText.trim() === '') {
    return {
      verdict: COULD_NOT_RUN,
      line: null,
      reason: `the log is empty${where}, so nothing in it says the work happened`,
      exitCode,
      truncated: false,
    };
  }

  const lines = logText.split(/\r?\n/);
  const counts = countForms(lines);
  const failure = firstMatch(lines, FAILURE);
  const disagreement = firstMatch(counts.stripped, DISAGREEMENT);
  const skipped = firstMatch(lines, SKIP);
  const unreadable = firstMatch(lines, UNREADABLE);
  const truncation = firstMatch(lines, TRUNCATION);
  const truncated = truncation !== null;

  // 1. A line that says it failed wins over everything, with or without an exit code. This is the rule
  //    that refuses to turn a plain-English refusal into "could not run".
  if (failure) {
    return { verdict: FAILED, line: failure, reason: 'a line in the log says the work failed', exitCode, truncated };
  }

  // 2. A count the log wrote down, read as a number. Above zero is a failure that says how many; a count
  //    form with no number beside it is a failure too, because the reader will not guess which it is.
  if (counts.positive) {
    return {
      verdict: FAILED,
      line: `the log reported ${counts.positive.number} ${counts.positive.noun}`,
      reason: `the log's own count is above zero: ${counts.positive.number} ${counts.positive.noun}`,
      exitCode,
      truncated,
    };
  }
  if (counts.unnumbered) {
    return {
      verdict: FAILED,
      line: counts.unnumbered,
      reason: 'the log names a count in the fleet\'s (s) form with no number beside it, so the count cannot be read and is not assumed to be zero',
      exitCode,
      truncated,
    };
  }

  // 3. A readback that disagrees with the claim is a failure even though the step exited 0.
  if (disagreement) {
    return { verdict: FAILED, line: disagreement, reason: 'a readback in the log disagrees with what the step claimed', exitCode, truncated };
  }

  // 4. A required step that did not run. A green job is not evidence that the step ran.
  if (skipped) {
    return { verdict: SKIPPED, line: skipped, reason: 'a step that had to run was skipped', exitCode, truncated };
  }

  // 5. Something the step needed could not be read.
  if (unreadable) {
    return { verdict: COULD_NOT_RUN, line: unreadable, reason: 'the log says something it needed could not be read', exitCode, truncated };
  }

  // 6. A non-zero exit with no failure sentence of its own. 3 and 124 are the fleet's "could not run"
  //    and "timed out", so they are gaps rather than failures.
  if (exitCode !== null && exitCode !== 0) {
    if (exitCode === 3 || exitCode === 124) {
      return { verdict: COULD_NOT_RUN, line: null, reason: `the step exited ${exitCode}, which says it could not run rather than that it failed`, exitCode, truncated };
    }
    return { verdict: FAILED, line: null, reason: `the step exited ${exitCode} and wrote no line saying why`, exitCode, truncated };
  }

  // 7. No exit code at all. A truncated log with no exit code says nothing about the work, so it is a
  //    gap: reading the missing lines as a hang is how a healthy build was called hung.
  if (exitCode === null) {
    if (truncated) {
      return { verdict: COULD_NOT_RUN, line: truncation, reason: 'the log is truncated and no exit code was recorded, so a failure above what was shown cannot be ruled out', exitCode, truncated };
    }
    return { verdict: COULD_NOT_RUN, line: null, reason: 'no exit code was recorded and no line says it failed, so nothing in the log says the work happened', exitCode, truncated };
  }

  // 8. Exit 0, no failure sentence, nothing unreadable: the one shape that is a pass.
  return { verdict: PASS, line: null, reason: 'the step exited 0 and nothing in the log contradicts it', exitCode, truncated };
}

/** Every line in the log that the instrument read as a signal, for a report that has to show its work. */
export function logSignals(logText) {
  const lines = typeof logText === 'string' ? logText.split(/\r?\n/) : [];
  const counts = countForms(lines);
  return {
    failure: allMatches(lines, FAILURE),
    counted: counts.positive ? [counts.positive.line] : (counts.unnumbered ? [counts.unnumbered] : []),
    disagreement: allMatches(counts.stripped, DISAGREEMENT),
    skipped: allMatches(lines, SKIP),
    unreadable: allMatches(lines, UNREADABLE),
    truncation: allMatches(lines, TRUNCATION),
  };
}

/** One line a gate can write into a verdict file: the verdict, then the evidence. */
export function oneLine(result) {
  const evidence = result.line || result.reason;
  if (result.verdict === FAILED) {
    // A line that already starts with the fleet's own word is carried as it was written; anything else is
    // labelled, so a verdict file always begins with FAIL and never with a sentence nobody can grep.
    return /^FAIL\b/.test(evidence) ? evidence : `FAIL: ${evidence}`;
  }
  if (result.verdict === COULD_NOT_RUN) return `COULD-NOT-RUN: ${evidence}`;
  if (result.verdict === SKIPPED) return `SKIPPED: ${evidence}`;
  return `PASS: ${evidence}`;
}

const TOOL_EXIT = { [PASS]: 0, [FAILED]: 1, [COULD_NOT_RUN]: 3, [SKIPPED]: 4 };

function parseArgs(argv) {
  const out = { log: null, exitCode: null, json: false, oneline: false, selfTest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--log') out.log = argv[++i];
    else if (a === '--exit') out.exitCode = Number(argv[++i]);
    else if (a === '--json') out.json = true;
    else if (a === '--oneline') out.oneline = true;
    else if (a === '--self-test') out.selfTest = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`log-verdict: ${e.message}`);
    process.exit(3);
  }

  if (args.help) {
    console.log('usage: log-verdict --log FILE [--exit CODE] [--json] | --self-test');
    process.exit(0);
  }

  if (args.selfTest) {
    const { selfTest } = await import('./log-verdict.fixtures.mjs');
    process.exit(selfTest());
  }

  if (!args.log) {
    console.error('log-verdict: --log FILE is required (or --self-test)');
    process.exit(3);
  }

  let text;
  try {
    text = fs.readFileSync(args.log, 'utf8');
  } catch (e) {
    const result = { verdict: COULD_NOT_RUN, line: null, reason: `the log could not be read: ${e.message}`, exitCode: args.exitCode, truncated: false };
    if (args.oneline) console.log(oneLine(result));
    else if (args.json) console.log(JSON.stringify(result));
    else console.log(`VERDICT: ${result.verdict}\nreason: ${result.reason}`);
    process.exit(TOOL_EXIT[result.verdict]);
  }

  const result = logVerdict(text, { exitCode: args.exitCode, logPath: args.log });
  if (args.oneline) {
    console.log(oneLine(result));
    process.exit(TOOL_EXIT[result.verdict]);
  }
  if (args.json) {
    console.log(JSON.stringify(result));
  } else {
    console.log(`VERDICT: ${result.verdict}`);
    if (result.line) console.log(`line: ${result.line}`);
    console.log(`reason: ${result.reason}`);
    if (result.exitCode !== null) console.log(`exit: ${result.exitCode}`);
    if (result.truncated) console.log('note: the log is truncated');
  }
  process.exit(TOOL_EXIT[result.verdict]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
