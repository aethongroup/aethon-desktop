#!/usr/bin/env node
/* A hash is only worth something if the bytes it names are the bytes that were checked out.
 *
 * On 2026-12-24 a Windows desktop leg refused to build: the vendored classroom page hashed to 3b0b4200 in the
 * checkout and 94bc030c in the tree. The bytes in git were right; the checkout rewrote its line endings. The
 * hash check in the build caught it on the first run - but nothing in the repository would have caught it
 * before a cut, and five other hash-guarded files were in the same position.
 *
 * This check closes that: every tracked file whose bytes a build hashes must be marked so git checks it out
 * byte for byte (`-text` in .gitattributes).
 *
 * HOW IT FINDS THE GUARDED FILES, AND WHAT IT CANNOT SEE. Two sources, both read from the tree:
 *   1. a `<file>.sha256` sidecar whose target is tracked;
 *   2. a tracked path that appears on a line containing "sha256" in a tracked script or workflow.
 * That is a heuristic, not a proof. A file hashed through a variable, a glob, a list built at runtime, or by a
 * program this check cannot read is NOT found here, and passing this check does not mean every hash-guarded
 * file is covered - only that the ones it can see are. It never says "all".
 *
 *   node tools/ci/hash-guarded-files-are-binary.mjs [--root DIR]
 *   node tools/ci/hash-guarded-files-are-binary.mjs --self-test
 *
 * exit 0 every guarded file it can see is covered; 1 a guarded file is not; 3 it could not measure.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EXT = /\.(html|js|mjs|cjs|css|json|txt|svg|png|apk|exe|dmg|deb|zip|appimage|wasm)$/i;

function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
function tracked(root) { return git(root, ['ls-files']).split('\n').filter(Boolean); }

function coveredBy(file, line) {
  const parts = line.trim().split(/\s+/);
  const pattern = parts[0];
  if (!pattern || pattern.startsWith('#')) return false;
  if (!parts.includes('-text') && !parts.includes('binary')) return false;
  const pat = pattern.replace(/^\/+/, '');
  const rx = new RegExp('^' + pat
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*') + '$');
  return rx.test(file);
}

/* THE ONE EXTRACTION, SHARED. A line that pins a hash names a file; which file is the whole heuristic, and it
   lived inline here until a second check needed the same answer. Two copies of a heuristic is two answers to
   one question, so the loop is a function and both checks call it. */
export function pathsNamedOnLine(line, trackedSet) {
  const out = [];
  for (const m of line.matchAll(/[\w./@-]+/g)) {
    const cand = m[0].replace(/^\.\//, '');
    if (EXT.test(cand) && trackedSet.has(cand)) out.push(cand);
  }
  return out;
}

export function guardedFiles(root) {
  const files = tracked(root);
  const set = new Set(files);
  const guarded = new Map();
  for (const f of files) {
    if (f.endsWith('.sha256')) {
      const target = f.slice(0, -7);
      if (set.has(target)) guarded.set(target, 'a .sha256 sidecar names it: ' + f);
    }
  }
  for (const f of files) {
    if (!/\.(sh|bash|py|mjs|cjs|js|ya?ml)$/i.test(f)) continue;
    let text = '';
    try { text = fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { continue; }
    if (!/sha256/i.test(text)) continue;
    for (const line of text.split('\n')) {
      if (!/sha256/i.test(line)) continue;
      for (const cand of pathsNamedOnLine(line, set)) {
        if (cand !== f && !guarded.has(cand)) guarded.set(cand, 'a sha256 line in ' + f + ' names it');
      }
    }
  }
  return guarded;
}

export function check(root) {
  const attrsPath = path.join(root, '.gitattributes');
  /* THE COVERAGE LIST IS READ, OR THE RUN STOPS. An absent .gitattributes is not "nothing is marked": it would
     call every hash-guarded file unguarded, a red that names the wrong thing, and its mirror shape - a default
     that reads as coverage - is the defect this check exists to catch. The CLI turns this throw into
     COULD-NOT-RUN with exit 3, so a run that could not read the list never reports on coverage. */
  if (!fs.existsSync(attrsPath)) {
    throw new Error(`the coverage list was not read: ${attrsPath} does not exist, so every hash-guarded file would be called unguarded`);
  }
  const attrs = fs.readFileSync(attrsPath, 'utf8').split('\n');
  const guarded = guardedFiles(root);
  const uncovered = [];
  for (const [file, why] of guarded) {
    if (!attrs.some((line) => coveredBy(file, line))) uncovered.push({ file, why });
  }
  return { guarded: [...guarded.keys()], uncovered };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hgb-'));
  const run = (args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  run(['init', '-q']);
  run(['config', 'user.email', 'test@example.invalid']);
  run(['config', 'user.name', 'test']);
  fs.writeFileSync(path.join(dir, 'page.html'), '<!doctype html>\n<title>x</title>\n');
  fs.writeFileSync(path.join(dir, 'page.html.sha256'), '0'.repeat(64) + '\n');
  fs.writeFileSync(path.join(dir, '.gitattributes'), '# nothing marked yet\n');
  run(['add', '-A']);
  let pass = 0, fail = 0;
  const ok = (w) => { pass++; console.log('PASS: ' + w); };
  const no = (w) => { fail++; console.log('FAIL: ' + w); };

  let r = check(dir);
  if (r.uncovered.length === 1 && r.uncovered[0].file === 'page.html') ok('a hash-guarded page with no -text entry is refused');
  else no('the planted case was not refused: ' + JSON.stringify(r));

  fs.writeFileSync(path.join(dir, '.gitattributes'), 'page.html -text\n');
  r = check(dir);
  if (r.uncovered.length === 0 && r.guarded.length === 1) ok('the same page passes once it is marked -text');
  else no('the covered case did not pass: ' + JSON.stringify(r));

  fs.writeFileSync(path.join(dir, 'build.sh'), 'sha256sum page.html\n');
  run(['add', '-A']);
  fs.writeFileSync(path.join(dir, '.gitattributes'), '# cleared again\n');
  r = check(dir);
  if (r.uncovered.some((u) => u.file === 'page.html')) ok('a page named on a sha256 line in a script is guarded too');
  else no('the script-named page was not found: ' + JSON.stringify(r));

  /* The coverage list is read or the run stops: an absent .gitattributes must not read as "nothing is marked". */
  fs.renameSync(path.join(dir, '.gitattributes'), path.join(dir, 'attrs.moved'));
  let threw = '';
  try { check(dir); } catch (e) { threw = String((e && e.message) || e); }
  if (threw.includes('.gitattributes')) ok('an absent .gitattributes stops the run and names the file it could not read');
  else no('an absent .gitattributes did not stop the run: ' + (threw || 'no error was raised'));
  fs.renameSync(path.join(dir, 'attrs.moved'), path.join(dir, '.gitattributes'));

  console.log(`\n${pass} passed, ${fail} failed`);
  return fail ? 1 : 0;
}

/* THE CLI RUNS ONLY WHEN THIS FILE IS THE PROGRAM. A module that runs its command line on import cannot be
   imported: tools/ci/pin-needs-text-in-same-commit.mjs reuses pathsNamedOnLine, and the first version of that
   import ran THIS file's self-test and exited 0 before the other check had read a single line of its diff. */
const ENTRY = process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href;
if (!ENTRY) {
  // imported: nothing to do, the exports above are the whole interface
} else if (process.argv.includes('--self-test')) process.exit(selfTest());
else if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node tools/ci/hash-guarded-files-are-binary.mjs [--root DIR] [--self-test]\n\n'
    + 'Refuses when a tracked file whose bytes a build hashes is not marked -text in .gitattributes.\n'
    + 'It finds guarded files from .sha256 sidecars and from tracked paths named on a sha256 line in a\n'
    + 'tracked script or workflow. That is a heuristic: a hash computed over a variable, a glob or a list\n'
    + 'built at runtime is invisible to it, so a pass means "every file it can see", never "every file".');
  process.exit(0);
} else {
const rootArg = process.argv.indexOf('--root');
const root = rootArg > -1 ? path.resolve(process.argv[rootArg + 1]) : process.cwd();
let result;
try {
  result = check(root);
} catch (e) {
  console.log('COULD-NOT-RUN: ' + (e && e.message ? e.message : e) + ' - so nothing about coverage was measured');
  process.exit(3);
}
console.log(`${result.guarded.length} hash-guarded file(s) found by the heuristic in ${root}`);
for (const u of result.uncovered) console.log('  UNGUARDED  ' + u.file + '  (' + u.why + ')');
if (result.uncovered.length) {
  console.log(`\nFAIL: ${result.uncovered.length} hash-guarded file(s) are not marked -text, so a checkout on another platform can rewrite the bytes their hash names`);
  console.log('THE RULE: a workflow or script that pins a sha256 of a file is the moment that file becomes hash-guarded, so the change that adds the pin adds its -text line in the same commit - the file named above is the one that change forgot.');
  process.exit(1);
}
console.log('PASS: every hash-guarded file this check can see is marked -text');
process.exit(0);
}
