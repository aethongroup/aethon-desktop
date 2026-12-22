#!/usr/bin/env node
/* Did the push actually change the files I meant to change?
 *
 * The case this exists for, 11 December 2026: `tools/ci` sits outside one lane's sparse-checkout, so
 * `git add tools/ci/check-reporter-needs.mjs` matched nothing, the commit was created without the file,
 * the push succeeded, and the report said "pushed". The file existed on one machine and in no branch. A
 * green push is not evidence that a file changed, and every lane reports "pushed" the same way.
 *
 * So: after a push, name the paths you intended to change. For each one this checks that it exists in the
 * commit you pushed and that it differs from that commit's parent. It catches, in one line:
 *   * a path excluded by sparse-checkout, where `git add` silently matches nothing
 *   * a mistyped path
 *   * a path ignored by .gitignore, which also stages nothing
 *   * a "commit" that only re-recorded the same bytes
 *
 * Usage:
 *   node tools/ci/check-push-landed.mjs <path> [<path> ...]
 *   node tools/ci/check-push-landed.mjs --commit <sha> <path> [...]      (default: HEAD)
 *   node tools/ci/check-push-landed.mjs --expect-unchanged <path>        (a path you did NOT mean to change)
 *
 * exit 0  every named path is in the commit and differs from its parent
 * exit 1  a verdict: these paths did not land, named one per line
 * exit 3  could not check: not a git work tree, no such commit, or no parent to compare against
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  return i === -1 ? null : argv[i + 1];
};
const commit = flag('--commit') || 'HEAD';
const paths = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--commit' && argv[i - 1] !== '--expect-unchanged');
const unchanged = [];
{
  let i = 0;
  while (i < argv.length) {
    if (argv[i] === '--expect-unchanged' && argv[i + 1]) { unchanged.push(argv[i + 1]); i += 2; continue; }
    if (argv[i] === '--commit') { i += 2; continue; }
    i++;
  }
}

/* Four cases in a throwaway repository, run through this same file as a subprocess, so the self-test proves the
   program and not a copy of its logic. A guard whose only known behaviour is "quiet on a good push" has not
   been shown able to fail, and this one exists precisely to notice that something else went quiet. */
function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'push-landed-'));
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  const self = process.argv[1];
  let bad = 0;
  const ok = (cond, msg) => { console.log((cond ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + msg); if (!cond) bad++; };
  try {
    git(['init', '-q']);
    git(['config', 'user.email', 'self-test@example.com']);
    git(['config', 'user.name', 'self-test']);
    writeFileSync(join(dir, 'changed.txt'), 'one\n');
    writeFileSync(join(dir, 'root.txt'), 'root\n');
    git(['add', 'changed.txt', 'root.txt']);
    git(['commit', '-q', '-m', 'parent']);
    writeFileSync(join(dir, 'changed.txt'), 'two\n');
    git(['add', 'changed.txt']);
    git(['commit', '-q', '-m', 'change']);
    const run = (args) => spawnSync(process.execPath, [self, ...args], { cwd: dir, encoding: 'utf8' });

    const c1 = run(['changed.txt']);
    ok(c1.status === 0 && /push landed/.test(c1.stdout), 'a path in the commit that differs from its parent exits 0');

    const c2 = run(['never-added.txt']);
    ok(c2.status === 1 && /not in .* at all/.test(c2.stdout) && /skip-worktree/.test(c2.stdout),
      'a path the add never staged exits 1, says it is not in the commit, and names skip-worktree as the likely cause');

    // root.txt was added in the parent commit and untouched since, so at HEAD it is present and identical
    // to HEAD~1: the re-recorded-push case. (changed.txt at HEAD~1 was its own addition, so it differs there.)
    const c3 = run(['root.txt']);
    ok(c3.status === 1 && /identical to the parent/.test(c3.stdout),
      'a path present but unchanged from its parent exits 1, as a re-recorded push');

    const root = spawnSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim().split('\n').pop();
    const c4 = run(['--commit', root, 'root.txt']);
    ok(c4.status === 3 && /COULD-NOT-RUN/.test(c4.stdout),
      'a commit with no parent exits 3, because "did it change" has nothing to compare against');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (bad) { console.log(`self-test: ${bad} case(s) failed`); process.exit(1); }
  console.log('self-test: 4 cases, exit 0, 1 and 3 all reachable');
  process.exit(0);
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) selfTest();

if (!paths.length && !unchanged.length) {
  console.error('usage: check-push-landed.mjs [--commit <sha>] <path> [<path> ...] [--expect-unchanged <path> ...]');
  process.exit(2);
}

const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

let sha;
try {
  sha = git(['rev-parse', commit]).trim();
} catch (e) {
  console.log(`COULD-NOT-RUN: ${commit} is not a commit in this work tree (${String(e.stderr || e.message).trim().split('\n')[0]})`);
  process.exit(3);
}
let parent;
try {
  parent = git(['rev-parse', `${sha}^`]).trim();
} catch (e) {
  console.log(`COULD-NOT-RUN: ${sha.slice(0, 9)} has no parent, so "did it change" has nothing to compare against`);
  process.exit(3);
}

const short = `${sha.slice(0, 9)} (parent ${parent.slice(0, 9)})`;
let failed = 0;

for (const p of paths) {
  // exists in the commit at all?
  let exists = true;
  try {
    git(['cat-file', '-e', `${sha}:${p}`]);
  } catch (e) {
    exists = false;
  }
  if (!exists) {
    console.log(`FAIL: ${p} is not in ${short} at all - the add matched nothing. Most often that is skip-worktree: a path
      outside a sparse cone is marked SKIP_WORKTREE, git ignores the working-tree change, and "git add --sparse" alone
      does not clear it - run "git update-index --no-skip-worktree ${p}" first. Otherwise it is a wrong path or a
      .gitignore.`);
    failed++;
    continue;
  }
  // differs from the parent?
  let differs = false;
  try {
    git(['diff', '--quiet', parent, sha, '--', p]);
    differs = false;
  } catch (e) {
    // `git diff --quiet` exits 1 when there is a difference, and that is the answer we want
    if (e.status === 1) differs = true;
    else {
      console.log(`COULD-NOT-RUN: ${p} could not be diffed against the parent (${String(e.stderr || e.message).trim().split('\n')[0]})`);
      process.exit(3);
    }
  }
  if (!differs) {
    console.log(`FAIL: ${p} is in ${short} but identical to the parent, so the commit did not change it - a push that re-recorded the same bytes is not a change`);
    failed++;
    continue;
  }
  console.log(`PASS ${p}: in ${short} and different from the parent`);
}

for (const p of unchanged) {
  let differs = false;
  try {
    git(['diff', '--quiet', parent, sha, '--', p]);
  } catch (e) {
    if (e.status === 1) differs = true;
    else {
      console.log(`COULD-NOT-RUN: ${p} could not be diffed against the parent`);
      process.exit(3);
    }
  }
  if (differs) {
    console.log(`FAIL: ${p} changed in ${short} and you said it should not have`);
    failed++;
  } else {
    console.log(`PASS ${p}: unchanged, as intended`);
  }
}

if (failed) {
  console.log(`push not landed: ${failed} path(s) above. The push may have succeeded; the change did not.`);
  process.exit(1);
}
console.log(`push landed: ${paths.length} path(s) changed in ${short}${unchanged.length ? `, ${unchanged.length} unchanged as intended` : ''}`);
