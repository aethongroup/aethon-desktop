#!/usr/bin/env node
/* A STATUS READ AFTER A PIPE IS THE LAST COMMAND'S STATUS, NOT THE ONE YOU WANTED.
 *
 * Measured 2026-12-28: `python3 build/verify-shell.py 2>&1 | tail -4; echo "rc=$?"` printed 0 for a gate that exits 1,
 * and a report went out saying the gate lies. The gate was right; `$?` was tail's. The same reading cost a second
 * finding an hour later on tools/release/hand-publish-is-recorded.sh, and a third earlier in the evening.
 *
 * WHAT THIS SEES, AND WHAT IT DOES NOT, because a lint that overstates itself is the same defect in a smaller form:
 *   SEEN   - `cmd | tail; echo $?`            the pipe and the $? on one added line
 *   SEEN   - `x=$(cmd | head); rc=$?`         same line, inside a substitution
 *   NOT SEEN - the pipe on one line and the $? on the next, which is the shape a person writes when they mean it
 *   NOT SEEN - an exit status carried in a variable across lines, or read inside a function
 * The two it cannot see are named in the failure message too, so nobody reads a green as "there are none anywhere".
 */
import { execFileSync } from 'node:child_process';

const PIPE_AND_STATUS = /\|.*\$\?|\$\?.*\|/;

export function findStatusAfterPipe(addedLines) {
  const out = [];
  for (const { file, line, text } of addedLines) {
    if (PIPE_AND_STATUS.test(text)) out.push({ file, line, text: text.trim() });
  }
  return out;
}

function selfTest() {
  let pass = 0, fail = 0;
  const want = (c, m) => { c ? (pass++, console.log('PASS ' + m)) : (fail++, console.log('FAIL ' + m)); };
  const l = (text) => [{ file: 'x.sh', line: 1, text }];
  want(findStatusAfterPipe(l('python3 gate.py 2>&1 | tail -4; echo "rc=$?"')).length === 1, 'a status read after a pipe on one line is caught');
  want(findStatusAfterPipe(l('rc=$(./gate.sh | head -3); echo $?')).length === 1, 'the same inside a command substitution is caught');
  want(findStatusAfterPipe(l('rc=$?')).length === 0, 'a status read with no pipe is not this shape');
  want(findStatusAfterPipe(l('./gate.sh | tail -3')).length === 0, 'a pipe whose status is never read is not this shape');
  want(findStatusAfterPipe(l('set -o pipefail; ./gate.sh | tail -3; echo $?')).length === 1, 'pipefail does not silence it - the line is still worth a look, and the message says why');
  console.log(`status-after-pipe self-test: ${pass} passed, ${fail} failed`);
  return fail ? 1 : 0;
}

function addedLinesFromDiff(diffText) {
  const added = [];
  let file = '(unknown)';
  let line = 0;
  for (const raw of diffText.split('\n')) {
    if (raw.startsWith('+++ b/')) { file = raw.slice(6); continue; }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) { line = Number(hunk[1]); continue; }
    if (raw.startsWith('+') && !raw.startsWith('+++')) { added.push({ file, line, text: raw.slice(1) }); line++; continue; }
    if (!raw.startsWith('-')) line++;
  }
  return added;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());
const unknown = process.argv.slice(2).filter((a) => a.startsWith('-'));
if (unknown.length) { console.error(`REFUSED: unknown flag(s) ${unknown.join(', ')}. This lint knows --self-test only; it reads git diff ${process.env.STATUS_AFTER_PIPE_RANGE || 'HEAD~1..HEAD'}.`); process.exit(2); }
let diff = '';
// The range is the push, not one commit: a push can carry several, and HEAD~1 would examine only the last of them.
const RANGE = process.env.STATUS_AFTER_PIPE_RANGE || 'HEAD~1..HEAD';
try { diff = execFileSync('git', ['diff', RANGE, '--unified=0'], { encoding: 'utf8' }); }
catch (e) { console.error('COULD-NOT-RUN: git diff could not be read here, so no status read was examined. A check that cannot look has no verdict.'); process.exit(3); }
const found = findStatusAfterPipe(addedLinesFromDiff(diff));
for (const f of found) {
  console.log(`${f.file}:${f.line}: a status is read after a pipe on this line - $? is the last command's, not the pipeline's. Take the status without the pipe, or turn on set -o pipefail and say so.`);
}
console.log(found.length
  ? `FAIL: ${found.length} added line(s) read a status after a pipe. This lint sees the same-line shape only: a pipe on one line and the $? on the next, or a status carried in a variable, is NOT examined here.`
  : 'ok: no added line reads a status after a pipe (same-line shape only; a split shape is not examined here)');
process.exit(found.length ? 1 : 0);
