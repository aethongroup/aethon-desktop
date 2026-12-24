#!/usr/bin/env node
// The build record names the commit the artifacts were built from, and never the dispatch's.
//
// WHY. github.sha is the commit the workflow file came from - the caller's branch - and it is NOT the tree a
// leg built whenever source_ref names something else. On 2026-12-23 ferry-v0.1.20 was cut from the tagged
// commit 966c5d069 while the dispatch came from main, so the windows build.txt said "at commit f3909f3e" -
// main's tip - and the provenance check refused the release: a tag naming one tree and a record naming
// another. The writer was fixed (BUILT_SHA exported once per leg, each record written from it), and the
// fallback that survived the fix is the hole this holds shut: `${BUILT_SHA:-$GITHUB_SHA}` reads the right
// value today and writes the dispatch commit the first time the export is renamed, dropped, or moved below
// the writer. A record that can silently name the wrong commit is the same defect as one that always does.
//
// Three ways a release can describe a tree it did not build: a stale tool, a tag that freezes the tree, and
// this one - the caller's commit written into the record. This is the third.
//
// Run: node tools/desktop/proof/build-record-commit.test.mjs        (ROOT=<tree> to check another tree)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');
const workflow = path.join(root, '.github/workflows/desktop-release.yml');

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) {
    console.log('ok   ' + name);
  } else {
    failures += 1;
    console.log('FAIL ' + name + (detail ? '\n       ' + detail : ''));
  }
};

/* The record writers, as the file writes them: a build.txt line, a build-identity document, a latest.yml.
   Kept as a function so the same rule can be run over a sample that must be caught - a checker nobody has
   seen fail is a checker nobody knows works. */
const RECORD = /(built on %s at commit|build-identity-|\.build\.txt|latest\.yml)/;
export function writersUsingDispatchCommit(text) {
  const bad = [];
  text.split('\n').forEach((line, i) => {
    if (!RECORD.test(line)) return;
    if (line.trim().startsWith('#')) return;
    if (line.includes('GITHUB_SHA')) bad.push({ line: i + 1, text: line.trim() });
  });
  return bad;
}

const text = fs.readFileSync(workflow, 'utf8');
const lines = text.split('\n');

// 1. Every leg resolves its own HEAD and exports it, once per leg, under the name the writers read.
const resolve = lines.filter((l) => /^\s*SHA=\$\(git rev-parse HEAD\)\s*$/.test(l)).length;
ok('each leg resolves its own HEAD (3 legs)', resolve === 3, `found ${resolve} "SHA=$(git rev-parse HEAD)" line(s)`);
const exportLine = /^\s*echo "BUILT_SHA=\$SHA" >> "\$GITHUB_ENV"\s*$/;
const exports = lines.filter((l) => exportLine.test(l)).length;
ok('each leg exports BUILT_SHA from that HEAD (3 legs)', exports === 3, `found ${exports} export(s)`);

// 2. No build record is written from the dispatch's commit, in any form - including the `:-` fallback that
//    survives a missing export by writing the wrong commit instead of stopping.
const bad = writersUsingDispatchCommit(text);
ok('no build record is written from $GITHUB_SHA', bad.length === 0,
  bad.map((b) => `line ${b.line}: ${b.text}`).join('\n       '));

// 3. The same rule catches the shape it exists for, on a sample that is not this file.
const sample = [
  'printf \'# built on %s at commit %s\\n\' "$IMAGE" "$GITHUB_SHA" \\',
  '  > "$PRODUCT-$VERSION-windows.build.txt"',
  'echo ok',
].join('\n');
const caught = writersUsingDispatchCommit(sample);
ok('the rule catches a record written from $GITHUB_SHA (sample)', caught.length === 1,
  `caught ${caught.length} line(s) in the sample`);
const clean = 'printf \'# built on %s at commit %s\\n\' "$IMAGE" "${BUILT_SHA:?unset}" > x.build.txt';
ok('the rule leaves a record written from BUILT_SHA alone (sample)', writersUsingDispatchCommit(clean).length === 0);

if (failures) {
  console.log(`\nbuild-record-commit: ${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nbuild-record-commit: all checks passed');
