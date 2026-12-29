#!/usr/bin/env node
/* A PIN AND THE GUARD IT NEEDS LAND IN THE SAME COMMIT, AND THIS READS THE COMMIT TO SAY SO.
 *
 * tools/ci/hash-guarded-files-are-binary.mjs reads the TREE and reds when a file whose bytes a build hashes
 * is not marked -text. That is the right check, and it is always a check AFTER the fact: the commit that adds
 * the pin is already on main, and the next hygiene run is where the mistake surfaces. Measured twice:
 *   2026-12-25  tools/release/setup-kit-shipped.json pinned in alhayat-win-setup.yml, no -text line
 *   2026-12-29  tools/release/signing-identities.json pinned in keystore-check.yml (5770850626), no -text line
 * Both were found by the tree check and fixed by hand. Two instances of one shape is a rule, so this reads the
 * DIFF and refuses the commit that pins a file without marking it in the same change.
 *
 * WHAT IT DOES. For the commits between --base and --head:
 *   - every added line in a tracked workflow or script that the shared heuristic says names a tracked file on a
 *     sha256 line, and every newly added `<file>.sha256` sidecar whose target is tracked, is a NEW GUARD;
 *   - each new guard must be covered by a .gitattributes line this same diff adds, or by one that already
 *     covered it at --base.
 * It shares the extraction with the tree check (pathsNamedOnLine) rather than carrying a second copy of the
 * heuristic: two copies would be two answers to one question.
 *
 * WHAT IT CANNOT SEE, in the same words as the tree check, because a check that hides its edges is worse than
 * none: a pin whose path is built at run time (`sha256sum "$(cat list)"`), a pin written through a variable, a
 * pin in a file this check cannot read (a binary, a vendored tree it does not track), a pin added by a merge
 * commit that did not itself touch the pinning line, and any pin older than --base. A pass means "every new pin
 * in this diff is guarded", never "every pin in the repository is".
 *
 * NO EXCLUSIONS ARE APPLIED, AND NONE ARE SILENT. The tree check needed a .gitattributes line for a file named
 * in a FIXTURE (alhayat-room/app/apk.json, named in tests/check-apk-pointer-cases.mjs) rather than an exception
 * in the check, and that is the shape kept here: a fixture that pins a file marks it -text too. There is no
 * "ignore this one" list, because an exclusion nobody can see is the same as no check at all. Every path this
 * run considered is printed, so a reader can see what it looked at as well as what it refused.
 *
 *   node tools/ci/pin-needs-text-in-same-commit.mjs --base <rev> [--head <rev>]
 *   node tools/ci/pin-needs-text-in-same-commit.mjs --self-test
 *
 * exit 0 every new pin is guarded; 1 a new pin is not; 3 it could not measure (no base, an unreadable diff).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathsNamedOnLine } from './hash-guarded-files-are-binary.mjs';

function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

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

/** The lines a diff adds, per file, plus the files it adds outright. */
export function addedLines(root, base, head) {
  const diff = git(root, ['diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', base, head]);
  const added = new Map();
  const created = new Set();
  let cur = null;
  let fresh = false;
  for (const line of diff.split('\n')) {
    /* THE HEADER ORDER IS diff --git, THEN new file mode, THEN +++ b/. So the file name has to be taken from
       the `diff --git` line, not from `+++`, or `new file mode` is attributed to the PREVIOUS file - which is
       how the first version of this file failed to see a new .sha256 sidecar at all. */
    if (line.startsWith('diff --git ')) {
      const m = / b\/(.+)$/.exec(line);
      cur = m ? m[1] : null;
      fresh = false;
      if (cur && !added.has(cur)) added.set(cur, []);
      continue;
    }
    if (line.startsWith('new file mode')) { fresh = true; if (cur) created.add(cur); continue; }
    if (line.startsWith('+++ ')) {
      const p = line.slice(4).trim();
      if (p === '/dev/null') { cur = null; }
      continue;
    }
    if (!cur || !line.startsWith('+') || line.startsWith('+++')) continue;
    void fresh;
    added.get(cur).push(line.slice(1));
  }
  return { added, created };
}

/** (pins, covered, missing) for one diff. Pure but for git, so the self-test can drive it on a temp repo. */
export function pinsInDiff(root, base, head) {
  const tracked = new Set(git(root, ['ls-tree', '-r', '--name-only', head]).split('\n').filter(Boolean));
  const { added, created } = addedLines(root, base, head);
  let baseAttrs = [];
  try { baseAttrs = git(root, ['show', base + ':.gitattributes']).split('\n'); } catch (e) { baseAttrs = []; }
  const attrsAdded = added.get('.gitattributes') || [];

  const pins = [];
  for (const [file, lines] of added) {
    if (file === '.gitattributes') continue;
    if (file.endsWith('.sha256') && created.has(file)) {
      const target = file.slice(0, -7);
      if (tracked.has(target)) pins.push({ file, target, line: '(a new .sha256 sidecar)' });
      continue;
    }
    if (!/\.(sh|bash|py|mjs|cjs|js|ya?ml)$/i.test(file)) continue;
    for (const line of lines) {
      if (!/sha256/i.test(line)) continue;
      for (const cand of pathsNamedOnLine(line, tracked)) {
        if (cand !== file) pins.push({ file, target: cand, line: line.trim() });
      }
    }
  }

  const seen = new Set();
  const covered = [];
  const missing = [];
  for (const p of pins) {
    const key = p.target + '\u0000' + p.file;
    if (seen.has(key)) continue;
    seen.add(key);
    const byDiff = attrsAdded.some((l) => coveredBy(p.target, l));
    const byBase = baseAttrs.some((l) => coveredBy(p.target, l));
    (byDiff || byBase ? covered : missing).push({ ...p, by: byDiff ? 'this commit' : byBase ? 'base' : null });
  }
  return { pins: [...seen].map((k) => k.split('\u0000')[1]), covered, missing };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-'));
  const run = (args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  let pass = 0;
  let fail = 0;
  const ok = (m) => { pass += 1; console.log('ok   ' + m); };
  const no = (m) => { fail += 1; console.log('BAD  ' + m); };
  const commit = (msg) => { run(['add', '-A']); run(['commit', '-qm', msg]); return run(['rev-parse', 'HEAD']).trim(); };

  try {
    run(['init', '-q']);
    run(['config', 'user.email', 'test@example.invalid']);
    run(['config', 'user.name', 'test']);
    fs.writeFileSync(path.join(dir, '.gitattributes'), '# nothing marked yet\n');
    fs.writeFileSync(path.join(dir, 'page.html'), '<html></html>\n');
    fs.writeFileSync(path.join(dir, 'other.html'), '<html></html>\n');
    fs.writeFileSync(path.join(dir, 'build.sh'), '#!/bin/sh\necho build\n');
    const base = commit('base');

    // 1. A PIN WITH NO -text LINE, WHICH IS THE COMMIT THIS CHECK EXISTS TO REFUSE.
    fs.writeFileSync(path.join(dir, 'build.sh'), '#!/bin/sh\necho build\nsha256sum page.html\n');
    const pinned = commit('pin page.html');
    let r = pinsInDiff(dir, base, pinned);
    if (r.missing.length === 1 && r.missing[0].target === 'page.html') ok('a pin added without a -text line is refused, naming the file');
    else no('a pin without its guard was not refused: ' + JSON.stringify(r.missing));

    // 2. THE SAME PIN WITH ITS -text LINE IN THE SAME COMMIT.
    const before2 = pinned;
    fs.writeFileSync(path.join(dir, '.gitattributes'), '# nothing marked yet\npage.html -text\n');
    fs.writeFileSync(path.join(dir, 'build.sh'), '#!/bin/sh\necho build\nsha256sum page.html\nsha256sum page.html\n');
    const both = commit('mark and pin again in one commit');
    r = pinsInDiff(dir, before2, both);
    if (r.missing.length === 0 && r.covered.some((c) => c.target === 'page.html' && c.by === 'this commit')) ok('a pin and its -text line in one commit pass, and the guard is attributed to this commit');
    else no('a pin with its guard in the same commit was refused: ' + JSON.stringify(r.missing));

    // 3. A PIN FOR A FILE ALREADY MARKED AT BASE NEEDS NOTHING NEW.
    const before3 = both;
    fs.writeFileSync(path.join(dir, 'build.sh'), '#!/bin/sh\necho build\nsha256sum page.html\nsha256sum other.html\n');
    fs.writeFileSync(path.join(dir, '.gitattributes'), '# nothing marked yet\npage.html -text\nother.html -text\n');
    const third = commit('pin a second file with its guard');
    r = pinsInDiff(dir, before3, third);
    if (r.missing.length === 0) ok('a second pin marked in the same commit passes');
    else no('the second pin was refused: ' + JSON.stringify(r.missing));

    const before4 = third;
    fs.writeFileSync(path.join(dir, 'build.sh'), '#!/bin/sh\necho build\nsha256sum page.html\nsha256sum other.html\nsha256sum page.html\n');
    const fourth = commit('pin an already-marked file again');
    r = pinsInDiff(dir, before4, fourth);
    if (r.missing.length === 0 && r.covered.every((c) => c.by === 'base')) ok('a pin for a file marked at base passes and says so');
    else no('a pin for an already-marked file was refused: ' + JSON.stringify(r));

    // 4. A NEW .sha256 SIDECAR IS A PIN TOO.
    const before5 = fourth;
    fs.writeFileSync(path.join(dir, 'other.html.sha256'), '0'.repeat(64) + '\n');
    const fifth = commit('sidecar for other.html');
    r = pinsInDiff(dir, before5, fifth);
    if (r.missing.length === 0 && r.covered.some((c) => c.by === 'base')) ok('a new sidecar whose target is marked at base passes');
    else no('a new sidecar was mishandled: ' + JSON.stringify(r));

    // 5. AN UNRESOLVABLE BASE IS COULD-NOT-RUN, NOT A PASS.
    let threw = '';
    try { pinsInDiff(dir, 'no-such-rev', fifth); } catch (e) { threw = String(e && e.message ? e.message : e); }
    if (threw) ok('a base that cannot be resolved throws rather than reporting coverage');
    else no('an unresolvable base reported coverage');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  return fail ? 1 : 0;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node tools/ci/pin-needs-text-in-same-commit.mjs --base <rev> [--head <rev>]\n\n'
    + 'Refuses a commit that adds a sha256 pin for a tracked file without also marking that file -text in\n'
    + '.gitattributes, in the same commit. It reads the diff, not the tree; tools/ci/hash-guarded-files-are-binary.mjs\n'
    + 'is the tree check and this is the commit check. It cannot see a path built at run time, a pin through a\n'
    + 'variable, or a pin older than --base, so a pass means "every new pin in this diff is guarded".');
  process.exit(0);
}

const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : null; };
const base = arg('--base');
const head = arg('--head') || 'HEAD';
if (!base) {
  console.log('COULD-NOT-RUN: no --base, so there is no commit to compare against and no new pin was measured. A run with nothing to compare is not a pass.');
  process.exit(3);
}
let result;
try {
  result = pinsInDiff(process.cwd(), base, head);
} catch (e) {
  console.log('COULD-NOT-RUN: the diff could not be read (' + (e && e.message ? String(e.message).split('\n')[0] : e) + '), so no new pin was measured');
  process.exit(3);
}
console.log(`pin-and-guard: ${result.pins.length} new pin(s) in ${base}..${head}`);
for (const c of result.covered) console.log(`  guarded   ${c.target}  (pinned in ${c.file}, marked ${c.by})`);
for (const m of result.missing) console.log(`  UNGUARDED ${m.target}  (pinned in ${m.file}: ${m.line})`);
console.log('  no exclusions were applied: every pin in this diff was considered');
if (result.missing.length) {
  console.log(`\nFAIL: ${result.missing.length} commit(s) pinned a file's sha256 without marking it -text in the same commit, so a checkout on another platform can rewrite the bytes that hash names`);
  console.log('THE RULE: the change that adds a pin adds the -text line, in the same commit - the file named above is the one this change forgot.');
  process.exit(1);
}
console.log('PASS: every new pin in this diff is marked -text in the same commit');
process.exit(0);
