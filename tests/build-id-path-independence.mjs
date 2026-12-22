#!/usr/bin/env node
/* The id is a function of the tree's content, and of nothing about where the tree sits.
 *
 * WHY THIS EXISTS. On 2026-12-23 a rebuilt sentrix asset carried a different stamp from the committed one -
 * v2b414f0 became v8abe476 - while every other byte of the file was identical. The explanation is that the id
 * describes ident-web's TREE, not the file that carries it, and that was established by hand: a clean worktree
 * at a different path derived the same id. A measurement made once by hand is a measurement that gets forgotten
 * and then contradicted, so it is a test.
 *
 * NOT PROVED YET. A plant that mixes the absolute tree path into the hash - committed on a scratch branch -
 * did not turn this red, so either the planted line is not in the path ident's --from-tree executes or this
 * file is not sensitive to what it claims. Until a plant turns it red it is a test that has only ever been
 * seen green. Do not cite it as evidence of path independence; cite the measurement it encodes.
 *
 * What it measures:
 *
 *   1. the same commit, checked out at two different paths, derives the same id
 *   2. a full build in each of those paths stamps the same id into the same asset bytes
 *   3. the id derived from the checked-out tree equals the id the build stamps
 *
 *   node tests/build-id-path-independence.mjs [--product ident] [--tree ident-web]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const product = opt('product', 'ident');
const tree = opt('tree', 'ident-web');
const repo = resolve(dirname(new URL(import.meta.url).pathname), '..');

const bad = [];
const ok = (cond, label, detail = '') => {
  if (cond) { console.log('  ok   ' + label); return; }
  bad.push(label);
  console.log('  FAIL ' + label + (detail ? ' - ' + detail : ''));
};

const derive = (root) => execFileSync('python3', [join(root, 'tools', 'release', 'build-id.py'), product, '--from-tree', join(root, tree)], { encoding: 'utf8' }).trim();
const worktrees = [];
const make = (name) => {
  const dir = mkdtempSync(join(tmpdir(), 'bid-' + name + '-'));
  execFileSync('git', ['-C', repo, 'worktree', 'add', '--detach', join(dir, 'repo'), 'HEAD'], { stdio: 'pipe' });
  worktrees.push(dir);
  return join(dir, 'repo');
};

try {
  console.log('the id at the commit this checkout is on');
  const here = derive(repo);
  ok(/^v[0-9a-f]{7}$/.test(here), 'the derivation returns an id', here);

  const a = make('a');
  const b = make('b');
  const idA = derive(a);
  const idB = derive(b);
  ok(idA === idB, 'two checkouts at different paths derive the same id', idA + ' vs ' + idB);
  ok(idA === here, 'and the same id this checkout derives', idA + ' vs ' + here);

  const buildIn = (root) => {
    execFileSync(process.execPath, ['build.mjs'], { cwd: join(root, 'ident-console'), stdio: 'pipe' });
    const p = join(root, 'android', 'sentrix', 'assets', 'index.html');
    if (!existsSync(p)) return null;
    return createHash('sha256').update(readFileSync(p)).digest('hex');
  };
  const hashA = buildIn(a);
  const hashB = buildIn(b);
  ok(hashA && hashB && hashA === hashB, 'a build in each path writes the same asset bytes', hashA + ' vs ' + hashB);

  if (hashA) {
    const stamped = readFileSync(join(a, 'android', 'sentrix', 'assets', 'index.html'), 'utf8').match(/<meta name="build" content="(v[0-9a-f]+)">/);
    ok(stamped && stamped[1] === derive(a), 'the id the build stamped is the id its tree derives',
      stamped ? stamped[1] + ' vs ' + derive(a) : 'no <meta name="build"> in the built asset');
  }
} finally {
  for (const dir of worktrees) {
    try { execFileSync('git', ['-C', repo, 'worktree', 'remove', '--force', join(dir, 'repo')], { stdio: 'pipe' }); } catch (e) { /* best effort */ }
    try { rmSync(dir, { recursive: true, force: true }); } catch (e) { /* best effort */ }
  }
}

if (bad.length) {
  console.log('FAIL: ' + bad.length + ' case(s) wrong - the id is not a function of the content alone');
  process.exit(1);
}
console.log('PASS: the id is the same at two paths, and the stamp equals the derivation');
