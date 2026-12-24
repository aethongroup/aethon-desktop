#!/usr/bin/env node
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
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
const SHAPE = /^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml|json|md|txt|html|css|svg|xml|toml)):(\d+)(?::|[ \t]{1,4})(.+)$/;

const WHOLE_FILE_NOTE = '(no line: this finding is about the whole file)';

export function formatFinding(path, line, objection) {
  const where = (line === null || line === undefined || line === '' || Number(line) === 0) ? 0 : Number(line);
  let text = String(objection).replace(/\s+/g, ' ').trim();
  // The note goes first, not last, for the same reason it does in findings.py: a reader met the zero
  // before the sentence explaining it. The machine token is unchanged, still path:0.
  if (where === 0) text = `${WHOLE_FILE_NOTE} ${text}`;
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

/* The objection with the whole-file note removed from either end: the note is the format's, not the
   finding's, so the two spellings either side of the day it moved are one identity. See findings.py. */
export function stripWholeFileNote(objection) {
  let text = String(objection).replace(/\s+/g, ' ').trim();
  while (text.startsWith(WHOLE_FILE_NOTE)) text = text.slice(WHOLE_FILE_NOTE.length).trim();
  while (text.endsWith(WHOLE_FILE_NOTE)) text = text.slice(0, -WHOLE_FILE_NOTE.length).trim();
  return text;
}

export function parse(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const m = SHAPE.exec(raw);
    if (m) out.push([m[1], Number(m[2]), stripWholeFileNote(m[3])]);
  }
  return out;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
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
  if (!whole.startsWith(`package.json:0  ${WHOLE_FILE_NOTE}`)) {
    console.log(`SELF-TEST FAIL: a whole-file finding must print line 0 and say the position is unknown before the objection: ${whole}`);
    bad++;
  }
  const gotWhole = parse(whole);
  if (!gotWhole.length || gotWhole[0][1] !== 0 || gotWhole[0][2] !== 'the address is gone') {
    console.log(`SELF-TEST FAIL: a whole-file finding must parse as line 0 with the note stripped: ${JSON.stringify(gotWhole)}`);
    bad++;
  }
  // The planted case for the day the note moved: the base tree's log was written with the note last,
  // this tree writes it first, and both must be the same finding or a pre-existing defect reads as new.
  const oldFormat = parse(`package.json:0  the address is gone ${WHOLE_FILE_NOTE}`);
  if (!oldFormat.length || oldFormat[0][0] !== gotWhole[0][0] || oldFormat[0][2] !== gotWhole[0][2]) {
    console.log(`SELF-TEST FAIL: the note moved and the same finding now reads as two: ${JSON.stringify(oldFormat)} vs ${JSON.stringify(gotWhole)}`);
    bad++;
  }
  let refused = false;
  try { emitShaped('  NEW tools/ci/x.sh:12  a bound is fixed'); } catch { refused = true; }
  if (!refused) { console.log('SELF-TEST FAIL: emitShaped accepted a line that is not the shape'); bad++; }
  if (bad) { console.log(`SELF-TEST FAIL: ${bad} case(s) wrong`); process.exit(1); }
  console.log('SELF-TEST PASS: the six shape cases behave, emit and parse agree in both directions, a whole-file finding prints line 0 with the note in front of the objection, the old and new spellings are one identity, and a pre-built line that is not the shape is refused');
}
