#!/usr/bin/env node
/* A served tree may hold a file that is neither tracked nor ignored, and nothing said so.
 *
 * Measured 2026-12-14: cortex/site-src/public held 104 generated i18n/<code>.js packs. The page loads them as
 * script tags, so they ship; they are generated, so they are not tracked; and nothing ignored them, so they sat
 * in the tree as undeclared files. Three facts that cannot all stand at once: the build id hashes the tracked
 * bytes, so a pack was outside the id; the deploy check refuses a build that writes files the commit does not
 * carry, so the deploy would have refused this tree; and a person running `git status` saw a hundred files
 * nobody had explained.
 *
 * The rule this enforces is the general form of that finding: every file in a served tree is either tracked (it
 * is its own source, and the id hashes it) or ignored (it is generated, and it is covered through the source it
 * is generated from). A file that is neither is undeclared, and it is named here rather than discovered later.
 *
 * Usage: node tools/ci/lint-served-tree-declarations.mjs [--root DIR] [--self-test]
 * Exit: 0 every served file is declared, 1 one is not, 3 nothing could be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const here = path.dirname(fileURLToPath(import.meta.url));
const argRoot = process.argv.indexOf('--root');

const git = (root, args, input) => {
  try {
    return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    return null;
  }
};

/* Every file under one served directory, relative to it. */
function walk(dir) {
  const out = [];
  const rec = (cur) => {
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) rec(p);
      else out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  };
  rec(dir);
  return out.sort();
}

/* The undeclared files under one served directory: neither tracked nor ignored. Returns null when the directory
   is not inside a git work tree, because then "tracked" cannot be answered and a guess is not a measurement. */
export function undeclared(dir) {
  const topRaw = git(dir, ['rev-parse', '--show-toplevel']);
  if (topRaw === null) return null;
  const top = topRaw.trim();
  const rel = path.relative(top, path.resolve(dir)).split(path.sep).join('/');
  const files = walk(dir);
  const tracked = new Set((git(top, ['ls-files', '-z', '--', rel]) || '').split('\0').filter(Boolean)
    .map((p) => path.relative(rel, p).split(path.sep).join('/')));
  const out = [];
  for (const f of files) {
    if (tracked.has(f)) continue;
    const ignored = git(top, ['check-ignore', '-q', '--', rel + '/' + f]);
    if (ignored !== null) continue;
    out.push(f);
  }
  return out;
}

function servedDirs(root) {
  let products;
  try {
    products = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'release', 'products.json'), 'utf8'));
  } catch {
    return null;
  }
  const out = [];
  for (const [name, body] of Object.entries(products)) {
    if (!body || typeof body !== 'object' || !body.web) continue;
    const spec = (body.web.build || {});
    for (const d of spec.served || body.web.served || []) out.push([name, d]);
  }
  return out;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const os = await import('node:os');
  const { spawnSync } = await import('node:child_process');
  const cases = [];
  const st_ok = (name, pass, detail) => {
    cases.push(pass);
    console.log((pass ? 'ok   ' : 'not ok ') + name + (detail ? ' - ' + detail : ''));
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'served-'));
  try {
    fs.mkdirSync(path.join(dir, 'site', 'i18n'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.gitignore'), 'site/i18n/*.js\n');
    fs.writeFileSync(path.join(dir, 'site', 'index.html'), '<!doctype html>\n');
    fs.writeFileSync(path.join(dir, 'site', 'i18n', 'af.json'), '{"a":"b"}\n');
    fs.writeFileSync(path.join(dir, 'site', 'i18n', 'af.js'), 'window.__I18NPACK={};\n');
    fs.writeFileSync(path.join(dir, 'site', 'stray.bin'), 'nobody declared me\n');
    for (const a of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x']]) {
      spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
    }
    fs.writeFileSync(path.join(dir, 'site', 'stray2.bin'), 'nor me\n');
    const got = undeclared(path.join(dir, 'site'));
    st_ok('a file that is neither tracked nor ignored is named', Array.isArray(got) && got.length === 1 && got[0] === 'stray2.bin', JSON.stringify(got));
    st_ok('a tracked file is not a finding', Array.isArray(got) && !got.includes('index.html'), '');
    st_ok('an ignored file is not a finding', Array.isArray(got) && !got.includes('i18n/af.js'), '');
    const outside = undeclared(os.tmpdir());
    st_ok('a directory outside a git work tree cannot be measured', outside === null, String(outside));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const failed = cases.filter((c) => !c).length;
  console.log('self-test: ' + (cases.length - failed) + ' of ' + cases.length + ' case(s) passed');
  process.exit(failed ? 1 : 0);
}

const root = argRoot > -1 ? path.resolve(process.argv[argRoot + 1]) : path.resolve(here, '..', '..');
const dirs = servedDirs(root);
if (!dirs) {
  console.log('CANNOT MEASURE: no tools/release/products.json under ' + root + ', so there is no list of served trees');
  process.exit(3);
}
let measured = 0;
const findings = [];
for (const [name, d] of dirs) {
  const full = path.join(root, d);
  if (!fs.existsSync(full)) continue;
  const got = undeclared(full);
  if (got === null) {
    console.log('CANNOT MEASURE: ' + d + ' is not in a git work tree, so which of its files are tracked cannot be answered');
    continue;
  }
  measured++;
  for (const f of got) findings.push([name, d, f]);
}
if (!measured) {
  console.log('CANNOT MEASURE: none of the served trees in products.json is in this checkout');
  process.exit(3);
}
for (const [name, d, f] of findings) {
  console.log('FAIL: ' + d + '/' + f + ' is in ' + name + "'s served tree and is neither tracked nor ignored, so it ships with nothing behind it: track it if it is its own source, or ignore it beside the tree if it is generated from one");
}
console.log(findings.length
  ? 'FAIL: ' + findings.length + ' undeclared file(s) in ' + measured + ' served tree(s)'
  : 'every file in ' + measured + ' served tree(s) is tracked or ignored');
process.exit(findings.length ? 1 : 0);
