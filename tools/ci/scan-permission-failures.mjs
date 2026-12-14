#!/usr/bin/env node
/* Find the lines in a log that report a permissions refusal, and nothing that merely mentions one.

   Three times on 2026-12-14 a scan for "Resource not accessible by integration" or "403" reported a
   failure that was not one: the match was a comment in a workflow quoting the error it explains, or the
   milliseconds of a timestamp ending in 403. A scan for an error string will always find the comment that
   explains the string, so the exclusion lives here rather than in the memory of whoever runs the scan.

   Usage: node tools/ci/scan-permission-failures.mjs <log file> [...]
          node tools/ci/scan-permission-failures.mjs -            (stdin)
          node tools/ci/scan-permission-failures.mjs --self-test

   Exit 0 when no line reports a refusal, 1 when at least one does, 3 when nothing could be read. */
import { readFileSync } from 'node:fs';

// The refusals worth reporting. Each is a sentence a person reads, not a bare number: "403" alone matches
// timestamps, and a scan that reports timestamps is a scan nobody trusts by the second morning.
const REFUSAL = /Resource not accessible by integration|refusing to allow[^\n]{0,80}|does not have [a-z ]{0,30}permission|HTTP 403|status code 403|status":"403"|Resource protected by organization/;

const CASES_DECLARED = 4;

function judge(line) {
  // A shell or YAML comment is where the tree explains an error, so it is the one place the error string
  // is expected. Indented comments too: the workflows quote their own failures four spaces in.
  if (/^\s*#/.test(line)) return false;
  // A runner log line starts with a timestamp; the body after it is what a person reads. Strip it so the
  // match is about the sentence rather than about the milliseconds, which is how ".403Z" was counted once.
  const body = line.replace(/^\S+Z\s?/, '');
  if (/^\s*#/.test(body)) return false;
  return REFUSAL.test(body);
}

if (process.argv.includes('--self-test')) {
  let cases = 0;
  const st_case = (ok, label) => { cases += 1; console.log((ok ? 'ok   ' : 'FAIL ') + label); if (!ok) process.exitCode = 1; };
  st_case(judge('2026-12-14T11:18:27.3Z creating x by api: {"message":"Resource not accessible by integration","status":"403"}') === true,
          'a real refusal line is reported');
  st_case(judge('          # "Resource not accessible by integration" (403) to an installation token that holds') === false,
          'the same sentence inside an indented comment is not reported - this is the false positive that cost three scans');
  st_case(judge('2026-12-14T10:19:46.403Z [command]/usr/bin/git config --local gc.auto 0') === false,
          'a timestamp ending in 403 is not a refusal');
  st_case(judge('2026-12-14T11:22:11Z # installation API budget answered "API rate limit exceeded for installation ... (HTTP 403)",') === false,
          'a comment that quotes a 403 in a runner line is not reported');
  console.log(`CASES RUN: ${cases}`);
  if (cases !== CASES_DECLARED) { console.log(`FAIL: CASES_DECLARED is ${CASES_DECLARED} and ${cases} case(s) ran`); process.exitCode = 1; }
  process.exit(process.exitCode || 0);
}

const args = process.argv.slice(2);
if (!args.length) { console.log('COULD-NOT-RUN: no log file named, so nothing was scanned'); process.exit(3); }
let hits = 0, read = 0;
for (const a of args) {
  let text;
  try { text = a === '-' ? readFileSync(0, 'utf8') : readFileSync(a, 'utf8'); }
  catch (e) { console.log(`COULD-NOT-RUN: ${a} could not be read (${e.message}), so nothing in it was scanned`); continue; }
  read += 1;
  for (const line of text.split('\n')) {
    if (judge(line)) { hits += 1; console.log(`${a}: ${line.trim().slice(0, 220)}`); }
  }
}
if (!read) { console.log('COULD-NOT-RUN: none of the named logs could be read'); process.exit(3); }
console.log(`${hits} permission refusal line(s) in ${read} log(s)`);
process.exit(hits ? 1 : 0);
