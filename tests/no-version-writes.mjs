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

const DIR = '.github/workflows';
const EXC = 'tests/version-write-exceptions.json';

const WRITES = [
  [/j\.version\s*=(?!=)/, 'assigns package.json version'],
  [/\.version\s*=\s*['"][^'"]*['"]/, 'assigns a version string'],
  [/npm version\s+\S/, 'runs npm version'],
  [/-c\.mac\.bundleVersion=/, 'overrides the mac bundle version'],
  [/sed -i[^\n]*['"]version['"]/, 'sed-edits a version field'],
];

if (!existsSync(EXC)) {
  console.log('FAIL: ' + EXC + ' is missing, so this test would pass by having nothing to compare against');
  process.exit(1);
}
const recorded = JSON.parse(readFileSync(EXC, 'utf8'));
const exceptions = new Set(recorded.files || []);
const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f));

const grew = [];
const still = [];
for (const f of files) {
  const text = readFileSync(join(DIR, f), 'utf8');
  const hit = WRITES.find(([re]) => re.test(text));
  if (!hit) continue;
  if (exceptions.has(f)) still.push(f);
  else grew.push(f + ' (' + hit[1] + ')');
}
const stale = [...exceptions].filter((f) => !files.includes(f) || !WRITES.some(([re]) => re.test(readFileSync(join(DIR, f), 'utf8'))));

console.log('workflows on disk: ' + files.length);
console.log('recorded as still writing a version on ' + recorded.recorded_at + ': ' + exceptions.size);
console.log('still writing: ' + still.length + ', no longer writing: ' + stale.length);

if (grew.length) {
  console.log('FAIL: ' + grew.length + ' workflow(s) write a version over the package and are not recorded:');
  for (const g of grew) console.log('  ' + g);
  console.log('A workflow must read the payload version and assert it, not write it. See the comment at the top of this file.');
  process.exit(1);
}
if (stale.length) console.log('note: ' + stale.length + ' recorded workflow(s) no longer write a version (' + stale.slice(0, 6).join(', ') + (stale.length > 6 ? ', ...' : '') + '); the list can shrink.');
console.log('PASS: no workflow outside the recorded list writes a version over the package it builds');
