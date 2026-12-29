#!/usr/bin/env node
/* A workflow may not write a version over the package it builds.

   Why: on 8 Dec 2026 CORTEX 5.84.0 was "published" as a number that was never a build of anything.
   The packaging workflow wrote 5.84.0 into package.json at build time, so the label said 5.84.0
   while the code inside was 5.83.x. A version written over the package is a claim the artifact does
   not carry. The fix is the same shape everywhere: the payload's own package.json states the
   version, and the workflow reads it and fails if it disagrees with what the run was asked to build.

   This test freezes the past rather than pretending it away: tests/version-write-exceptions.json
   lists the workflows that still write a version, recorded on 2026-12-08. The list may shrink and it
   may never grow - a new workflow that writes a version fails here before it can ship a label. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { formatFinding } from '../tools/ci/findings.mjs';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const DIR = '.github/workflows';
const EXC = 'tests/version-write-exceptions.json';

const WRITES = [
  [/j\.version\s*=(?!=)/, 'assigns package.json version'],
  [/\.version\s*=\s*['"][^'"]*['"]/, 'assigns a version string'],
  [/npm version\s+\S/, 'runs npm version'],
  [/-c\.mac\.bundleVersion=/, 'overrides the mac bundle version'],
  [/sed -i[^\n]*['"]version['"]/, 'sed-edits a version field'],
];

/* --self-test proves this checker can fail. Until 10 December it had no test of any kind: the
   exception list, the grow rule and the shrink note were all unexercised, so a checker that had stopped
   matching anything would have printed PASS forever. Three cases in a temporary tree: an unlisted
   workflow that writes a version must FAIL, a listed one must pass, and a listed one that has stopped
   writing must be reported as stale. */
const SELF_TEST = (IS_PROGRAM && SELFTEST_FLAG);

function run(dir, exc, quiet) {
  if (!existsSync(exc)) {
    return { rc: 1, out: ['FAIL: ' + exc + ' is missing, so this test would pass by having nothing to compare against'] };
  }
  const recorded = JSON.parse(readFileSync(exc, 'utf8'));
  const exceptions = new Set(recorded.files || []);
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  const grew = [];
  const still = [];
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    const hit = WRITES.find(([re]) => re.test(text));
    if (!hit) continue;
    if (exceptions.has(f)) still.push(f);
    else {
      /* The line is where the version write sits, so a person reading the finding lands on the statement
         rather than searching the workflow for it. A write this cannot locate prints line 0. */
      const idx = text.search(hit[0]);
      const line = idx < 0 ? 0 : text.slice(0, idx).split('\n').length;
      grew.push(formatFinding(join(dir, f).split('\\').join('/'), line, hit[1]));
    }
  }
  const stale = [...exceptions].filter((f) => !files.includes(f) || !WRITES.some(([re]) => re.test(readFileSync(join(dir, f), 'utf8'))));
  const out = [];
  out.push('workflows on disk: ' + files.length);
  out.push('recorded as still writing a version on ' + recorded.recorded_at + ': ' + exceptions.size);
  out.push('still writing: ' + still.length + ', no longer writing: ' + stale.length);
  if (grew.length) {
    out.push('FAIL: ' + grew.length + ' workflow(s) write a version over the package and are not recorded:');
    for (const g of grew) out.push('  ' + g);
    out.push('A workflow must read the payload version and assert it, not write it. See the comment at the top of this file.');
    return { rc: 1, out };
  }
  if (stale.length) out.push('note: ' + stale.length + ' recorded workflow(s) no longer write a version (' + stale.slice(0, 6).join(', ') + (stale.length > 6 ? ', ...' : '') + '); the list can shrink.');
  out.push('PASS: no workflow outside the recorded list writes a version over the package it builds');
  return { rc: 0, out, stale: stale.length };
}

if (SELF_TEST) {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const d = mkdtempSync(join(tmpdir(), 'novw-'));
  const writes = 'jobs:\n  b:\n    steps:\n      - run: node -e "p.version = \'1.0.0\'"\n';
  const reads = 'jobs:\n  b:\n    steps:\n      - run: node -e "console.log(p.version)"\n';
  writeFileSync(join(d, 'writes.yml'), writes);
  writeFileSync(join(d, 'listed.yml'), writes);
  writeFileSync(join(d, 'fixed.yml'), reads);
  let fails = 0;
  const exc = (files) => { const e = join(d, 'exc-' + files.join('-') + '.json'); writeFileSync(e, JSON.stringify({ recorded_at: '2026-12-10', files })); return e; };
  const unlisted = run(d, exc([]));
  if (unlisted.rc === 1 && unlisted.out.some((l) => l.includes('writes.yml'))) {
    console.log('ok   an unlisted workflow that writes a version fails, and the message names it');
  } else { console.log('FAIL an unlisted workflow that writes a version was not caught'); fails++; }
  const listed = run(d, exc(['writes.yml', 'listed.yml']));
  if (listed.rc === 0) console.log('ok   a recorded workflow passes');
  else { console.log('FAIL a recorded workflow was still reported'); fails++; }
  const shrunk = run(d, exc(['writes.yml', 'listed.yml', 'fixed.yml']));
  if (shrunk.rc === 0 && shrunk.stale === 1) console.log('ok   a recorded workflow that has stopped writing is reported as stale');
  else { console.log('FAIL a stale recorded entry was not reported, so the list could only grow'); fails++; }
  if (run(d, join(d, 'no-such.json')).rc === 1) console.log('ok   a missing exception file fails rather than passing on nothing');
  else { console.log('FAIL a missing exception file passed'); fails++; }
  console.log(fails ? 'self-test FAILED: ' + fails + ' case(s)' : 'self-test passed: unlisted fails, recorded passes, stale is reported, and a missing list fails');
  process.exit(fails ? 1 : 0);
}

const { rc, out } = run(DIR, EXC);
for (const line of out) console.log(line);
process.exit(rc);
