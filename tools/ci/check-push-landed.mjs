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
import { execFileSync } from 'node:child_process';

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
    console.log(`FAIL: ${p} is not in ${short} at all - the add matched nothing (sparse-checkout, a wrong path, or .gitignore)`);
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
