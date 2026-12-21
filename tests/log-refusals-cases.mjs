// One case per way the refusal reader can be wrong, each making it go wrong.
//
// tools/ci/log-refusals.sh reads a failed job's log and names the files a check refused on, and the gate that
// consumes it puts a person's name on each file. GitHub prints every step's script into that log, so a script
// line mentioning a refusal - an echo, a comment, a grep pattern - is indistinguishable from a refusal unless
// the echo block is dropped first. Nobody had seen this go wrong, so the cases below plant both directions.
//
// Run: node tests/log-refusals-cases.mjs       exit 0 when every case behaves as its name says.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = process.env.LOG_REFUSALS_SCRIPT || 'tools/ci/log-refusals.sh';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logref-'));
let failures = 0;

function run(name, log, want) {
  const file = path.join(dir, `${name}.log`);
  fs.writeFileSync(file, log);
  let got = '';
  try {
    got = execFileSync('bash', [SCRIPT, file], { encoding: 'utf8' }).trim();
  } catch (e) {
    got = `EXIT ${e.status}: ${(e.stderr || '').trim().split('\n').pop()}`;
  }
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}`);
  if (!ok) console.log(`        wanted: ${JSON.stringify(want)}\n        got:    ${JSON.stringify(got)}`);
}

// 1. A passing step whose script mentions a refusal must name nothing. This is the false red with a person's
//    name on it: the step below passed, and only its source text contains a refusal.
run('a script echo is not a refusal', [
  '##[group]Run bash tools/ci/some-check.sh',
  'echo "FAIL: tools/ci/planted-check.py named this and the check passed"',
  '##[endgroup]',
  'the check passed',
].join('\n'), '');

// 2. A real refusal is still read, and it names the file.
run('a refusal is read', 'FAIL: tools/release/check-pin-wiring.sh: 12 workflows restore a keystore and never check it\n',
  'tools/release/check-pin-wiring.sh');

// 3. An echo block before a real refusal does not hide the refusal.
run('a refusal after an echo block is still read', [
  '##[group]Run node tests/thing.mjs',
  'node tests/thing.mjs',
  '##[endgroup]',
  'COULD-NOT-RUN: tools/ci/probe.py could not read the feed',
].join('\n'), 'tools/ci/probe.py');

// 4. Several refusals of one file are one file, and two files are two.
run('duplicates collapse and distinct files do not', [
  'FAIL: tools/ci/a.py: one',
  'FAIL: tools/ci/a.py: two',
  'CANNOT MEASURE: .github/workflows/b.yml: three',
].join('\n'), '.github/workflows/b.yml\ntools/ci/a.py');

// 5. A log that cannot be read is a COULD-NOT-RUN naming the reader, not an empty list of refusals.
const missing = path.join(dir, 'no-such.log');
let out = '';
try {
  out = execFileSync('bash', [SCRIPT, missing], { encoding: 'utf8', stdio: 'pipe' }).trim();
} catch (e) {
  out = `${e.status}`;
}
const okMissing = out === '78';
if (!okMissing) failures++;
console.log(`${okMissing ? 'ok  ' : 'FAIL'}  an unreadable log is COULD-NOT-RUN (78)`);

fs.rmSync(dir, { recursive: true, force: true });
console.log(failures === 0 ? '\nevery case behaved as its name says' : `\n${failures} case(s) did not`);
process.exit(failures === 0 ? 0 : 1);
