#!/usr/bin/env node
// A commit that moves a product's version must carry that product's regenerated output.
//
// Why: moving a version is the one change the build's dirty-tree guard refuses by design, so the
// correct move - bump, rebuild, commit both - needs an explicit allowance (CORTEX_ALLOW_DIRTY=1).
// An allowance is only safe if leaving the output behind is impossible, and this is the rule that
// makes it impossible. On 2026-12-19 five site trees moved their bytes and none carried its build,
// and eight workflows went red because nothing checked this before the push.
//
// The map is a file, not a guess: a product whose output directory cannot be derived mechanically
// is not in it, and a product not in it is not judged here. Adding a product is adding a line.
//
// Judged per commit, not per range. A range-level check asks "did anything under the output directory
// change anywhere in this push", and a build that landed earlier in the same push then licenses every
// version move after it. Measured 2026-12-22 on 0dde373f3: over its own commit the rule refused it
// ("cortex/site-src/package.json: 5.162.21 -> 5.162.22, and nothing under cortex/site-src/public/
// changed with it"), and over e0b19e25d^..0dde373f3 - a range that also carries the build commit
// e0b19e25d - it printed "ok - 2 moved version(s), each carrying its output" and exited 0. One build
// anywhere in a push is not what this rule's name says, so each commit is now judged on its own diff.
//
//   node tools/ci/version-owes-build.mjs --range origin/main..HEAD
//   node tools/ci/version-owes-build.mjs --self-test
//
// Exit 0 when every moved version carried its output, 1 when one did not (named), 3 when git or the
// map could not answer - a check that cannot look must not borrow the words of one that did.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const MAP_FILE = new URL('./version-owes-build.json', import.meta.url).pathname;

function git(args, cwd) {
  return execFileSync('git', args, { encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function readVersion(root, file, rev) {
  const spec = rev ? `${rev}:${file}` : file;
  let raw;
  try { raw = rev ? git(['show', spec], root) : readFileSync(join(root, file), 'utf8'); }
  catch { return null; }
  try { return JSON.parse(raw).version || null; } catch { return null; }
}

function judge(root, range, map, { quiet = false } = {}) {
  let commits;
  try { commits = git(['rev-list', '--reverse', range], root).split('\n').filter(Boolean); }
  catch (e) {
    const why = String((e.stderr && String(e.stderr).trim()) || e.message || e).split('\n')[0];
    return { code: 3, message: `COULD-NOT-RUN: git could not list the commits in ${range} (${why}), so no version was judged` };
  }
  const problems = [];
  const judged = [];
  for (const commit of commits) {
    let changed;
    try { changed = git(['diff', '--name-only', `${commit}^..${commit}`], root).split('\n').filter(Boolean); }
    catch { continue; }  // a root commit has no parent, so there is no move in it to judge
    for (const [pkg, outs] of Object.entries(map)) {
      if (!changed.includes(pkg)) continue;
      const before = readVersion(root, pkg, `${commit}^`);
      const after = readVersion(root, pkg, commit);
      if (before == null || after == null) {
        return { code: 3, message: `COULD-NOT-RUN: ${pkg} could not be read in both ${commit}^ and ${commit}, so its version was not judged` };
      }
      if (before === after) continue;
      judged.push(`${commit.slice(0, 9)} ${pkg} ${before} -> ${after}`);
      const carried = changed.some((f) => outs.some((o) => f.startsWith(o)));
      if (!carried) problems.push({ commit, pkg, before, after, outs });
    }
  }
  if (problems.length) {
    const lines = problems.map((p) => `  ${p.commit.slice(0, 9)} ${p.pkg}: ${p.before} -> ${p.after}, and nothing under ${p.outs.join(' or ')} changed in that commit`);
    return { code: 1, message: `FAIL: a version moved and its build did not move with it. Rebuild and commit the output in the same commit as the version:\n${lines.join('\n')}` };
  }
  if (!quiet) {
    console.log(judged.length
      ? `version-owes-build: ok - ${judged.length} moved version(s), each carrying its output (${judged.join('; ')})`
      : 'version-owes-build: ok - no mapped version moved in this range');
  }
  return { code: 0 };
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) {
  const root = mkdtempSync(join(tmpdir(), 'vob-'));
  const run = (a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  run(['init', '-q']); run(['config', 'user.email', 't@t']); run(['config', 'user.name', 't']);
  const write = (f, body) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), body); };
  write('prod/package.json', '{"version":"1.0.0"}'); write('prod/out/index.html', 'a');
  run(['add', '-A']); run(['commit', '-qm', 'base']);
  const base = run(['rev-parse', 'HEAD']).trim();
  let failures = 0;
  const expect = (name, want, got) => { const ok = want === got; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}  ${name}: wanted ${want}, got ${got}`); };
  const map = { 'prod/package.json': ['prod/out/'] };
  // 1. version moved with its output: passes
  write('prod/package.json', '{"version":"1.0.1"}'); write('prod/out/index.html', 'b');
  run(['add', '-A']); run(['commit', '-qm', 'bump with build']);
  expect('version and output together', 0, judge(root, `${base}..HEAD`, map, { quiet: true }).code);
  // 2. version moved alone: refused
  const mid = run(['rev-parse', 'HEAD']).trim();
  write('prod/package.json', '{"version":"1.0.2"}');
  run(['add', '-A']); run(['commit', '-qm', 'bump alone']);
  const alone = judge(root, `${mid}..HEAD`, map, { quiet: true });
  expect('version alone', 1, alone.code);
  expect('and it names the product', true, /prod\/package\.json: 1\.0\.1 -> 1\.0\.2/.test(alone.message));
  // 3. output moved without a version change: passes, nothing to judge
  const mid2 = run(['rev-parse', 'HEAD']).trim();
  write('prod/out/index.html', 'c'); run(['add', '-A']); run(['commit', '-qm', 'output only']);
  expect('output alone', 0, judge(root, `${mid2}..HEAD`, map, { quiet: true }).code);
  // 3b. the case this was rewritten for: a build earlier in the range does not license a later bump.
  // Measured 2026-12-22 - e0b19e25d (the built tree) and 0dde373f3 (the bump alone) in one range printed
  // "ok - 2 moved version(s)" and exited 0, because the range check only asked whether ANY file under the
  // output directory changed anywhere in it.
  const mid3 = run(['rev-parse', 'HEAD']).trim();
  write('prod/package.json', '{"version":"1.0.3"}'); write('prod/out/index.html', 'd');
  run(['add', '-A']); run(['commit', '-qm', 'bump with build again']);
  write('prod/package.json', '{"version":"1.0.4"}');
  run(['add', '-A']); run(['commit', '-qm', 'bump alone, after a build in the same range']);
  const rangeCase = judge(root, `${mid3}..HEAD`, map, { quiet: true });
  expect('a build earlier in the range does not license a later bump', 1, rangeCase.code);
  expect('and it names the commit that moved alone', true, /1\.0\.3 -> 1\.0\.4, and nothing under prod\/out\/ changed in that commit/.test(rangeCase.message));

  // 4. a range git cannot read: could not run
  expect('unreadable range', 3, judge(root, 'nosuchref..HEAD', map, { quiet: true }).code);
  console.log(failures ? `SELF-TEST FAILED: ${failures}` : 'SELF-TEST OK: 7 checks, the rule reds on a version without its own build - including when an earlier commit in the same range carried one - and stays quiet otherwise');
  process.exit(failures ? 1 : 0);
}

let map;
try { map = JSON.parse(readFileSync(MAP_FILE, 'utf8')).products; }
catch (e) { console.log(`COULD-NOT-RUN: ${MAP_FILE} could not be read (${e.message}), so no version was judged`); process.exit(3); }

const at = argv.indexOf('--range');
const range = at === -1 ? 'origin/main..HEAD' : argv[at + 1];
if (!range) { console.log('COULD-NOT-RUN: --range was given no value'); process.exit(3); }
const r = judge(process.cwd(), range, map);
if (r.message) console.log(r.message);
process.exit(r.code);
