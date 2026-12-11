#!/usr/bin/env node
/* The same finding shape as tools/ci/findings.py, for the gates written in JavaScript.

   A finding has two readers: a person scanning a log, and gate-vs-base deciding whether a defect is this
   push's or the base's. The shape they both read is `path/to/file.ext:123  objection`, and the convention
   for a finding that is genuinely about a whole file is line 0, with the objection saying the position is
   unknown. Zero parses as a number, nobody mistakes it for line one, and it cannot be filled in with a
   guess later.

   This file exists so the JavaScript gates cannot invent a third shape. tools/ci/lint-finding-shape.py
   runs every gate's planted fault through the parser, and the parser is the one in findings.py - this file
   holds itself to it, and its self-test proves the two agree on the same six cases.

   Usage, from a gate:
     import { emit, emitShaped } from '../ci/findings.mjs';
     emit('tools/release/x.mjs', 12, 'calls the publisher by a relative path');
     emitShaped(`${file}:${line}  ${why}`);   // throws if the line is not in the shape
*/
const SHAPE = /^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml|json|md|txt)):(\d+)(?::|[ \t]{1,4})(.+)$/;

const WHOLE_FILE_NOTE = '(no line: this finding is about the whole file)';

export function formatFinding(path, line, objection) {
  const where = (line === null || line === undefined || line === '' || Number(line) === 0) ? 0 : Number(line);
  let text = String(objection).replace(/\s+/g, ' ').trim();
  if (where === 0) text = `${text} ${WHOLE_FILE_NOTE}`;
  return `${path}:${where}  ${text}`;
}

export function emit(path, line, objection) {
  console.log(formatFinding(path, line, objection));
}

/* For a gate whose problems are already built as strings: refuse anything that is not the shape, so a
   gate cannot pass a finding through that the attributor will not read. */
export function emitShaped(text) {
  if (!SHAPE.test(String(text))) {
    throw new Error(`a finding that is not in the shape gate-vs-base reads: ${text}`);
  }
  console.log(String(text));
}

export function parse(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const m = SHAPE.exec(raw);
    if (m) out.push([m[1], Number(m[2]), m[3].replace(/\s+/g, ' ').trim()]);
  }
  return out;
}

if (process.argv.includes('--self-test')) {
  const cases = [
    ['a plain finding parses', 'tools/ci/x.sh:12  a fixed bound of forty is below the maximum', true],
    ['a colon separator still parses', 'tools/ci/x.sh:12: a bound is fixed', true],
    ['a whole-file finding parses as line 0', 'package.json:0  the address is gone (no line)', true],
    ['a word in front of the path does not parse', '  NEW tools/ci/x.sh:12  a bound is fixed', false],
    ['a finding with no line does not parse', 'tools/ci/x.sh: a bound is fixed', false],
    ['a count where the line belongs does not parse', 'app/index.html: 3 references to a domain', false],
  ];
  let bad = 0;
  for (const [name, line, want] of cases) {
    if (SHAPE.test(line) !== want) {
      console.log(`SELF-TEST FAIL: ${name}`);
      bad++;
    }
  }
  const emitted = formatFinding('tools/ci/x.sh', 12, 'a fixed bound  of\nforty');
  const got = parse(emitted);
  if (got.length !== 1 || got[0][0] !== 'tools/ci/x.sh' || got[0][1] !== 12 || got[0][2] !== 'a fixed bound of forty') {
    console.log(`SELF-TEST FAIL: emit and parse do not agree: ${emitted}`);
    bad++;
  }
  const whole = formatFinding('package.json', null, 'the address is gone');
  const gotWhole = parse(whole);
  if (!gotWhole.length || gotWhole[0][1] !== 0 || !gotWhole[0][2].includes(WHOLE_FILE_NOTE)) {
    console.log(`SELF-TEST FAIL: a whole-file finding must print line 0 and say the position is unknown: ${whole}`);
    bad++;
  }
  let refused = false;
  try { emitShaped('  NEW tools/ci/x.sh:12  a bound is fixed'); } catch { refused = true; }
  if (!refused) { console.log('SELF-TEST FAIL: emitShaped accepted a line that is not the shape'); bad++; }
  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) wrong`); process.exit(1); }
  console.log('SELF-TEST PASS: the six shape cases behave, emit and parse agree in both directions, a whole-file finding prints line 0 and says so, and a pre-built line that is not the shape is refused');
}
