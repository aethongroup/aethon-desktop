#!/usr/bin/env node
/* FERRY's version, derived from the product itself.
 *
 * Not tools/release/stamp-build.mjs. That one stamps a page in a web directory (--src, --out, --product)
 * for products served from a site, and has no --verify. This one owns FERRY's id: no flag writes VERSION
 * and stamps the page, --print prints the id, --verify exits 1 when VERSION and the tree disagree. Two
 * files with the same name doing different jobs cost an hour on 2026-12-13 because a report about one was
 * read against the other.
 *
 * There is no hand-bumped number anywhere. The id is the first seven hex characters of a SHA-256
 * over every source file that ends up in a build - the page, both engines, the desktop shell, the
 * Android sources, the locale packs, the documents - taken with the build placeholder still in
 * place, so stamping the page does not change the id it stamps.
 *
 *   node tools/stamp-build.mjs            write VERSION and stamp the page
 *   node tools/stamp-build.mjs --print    print the id and change nothing
 *   node tools/stamp-build.mjs --verify   exit 1 if VERSION disagrees with the tree
 *
 * Two builds with the same id are the same build. A file edited without re-stamping is caught by
 * --verify, which is what the release step runs before it names anything.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PLACEHOLDER = '__BUILD__';

const SKIP_DIRS = new Set(['node_modules', '.git', 'out', 'build', 'dist', 'tests', '.gradle']);
const SKIP_FILES = new Set(['VERSION', '.DS_Store', 'i18n-report.json', 'package-lock.json']);

/* A build id is derived from the files git tracks, so a file that exists on disk but is not yet
 * added is invisible to the hash: stamp, then add, and the id describes a tree that is not the one
 * being committed. That happened on 2026-12-14 - v22fd09f was stamped before page-picker-check.mjs
 * was added and the committed tree hashed to v5bb0842 - so the build says so instead of leaving the
 * next person to discover it from a failed --verify. */
function warnUntracked() {
  const r = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
  const out = String(r.stdout || '').split('\n').filter(x => x && x.indexOf('ferry/') === 0);
  if (out.length) {
    console.log('note: ' + out.length + ' file(s) under ferry/ are not tracked yet, so this id does not cover them: ' + out.slice(0, 5).join(', '));
    console.log('note: add them and stamp again before committing, or the committed tree will not verify');
  }
}

function walk(dir, acc) {
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.') && name !== '.well-known') continue;
    const abs = path.join(dir, name);
    const st = fs.lstatSync(abs);
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(name)) continue;
      walk(abs, acc);
    } else if (st.isFile()) {
      if (SKIP_FILES.has(name)) continue;
      if (/\.(apk|jks|keystore|part|png|jpg|webp|mp4|zip|bundle)$/i.test(name)) continue;
      acc.push(path.relative(ROOT, abs).split(path.sep).join('/'));
    }
  }
  return acc;
}

/* The id is taken with the build placeholder in the page, which is what makes it stable across stampings:
 * the stamped page carries the id, so hashing the stamped page would hash the id itself and no tree could
 * ever verify. `overrides` lets a caller hash a file's placeholder form without writing it to disk - the
 * writer does it by rewriting the files, and --verify used to hash whatever was on disk and could never
 * pass, on any tree, including one nobody had touched. A self-check that always fails is a check nobody
 * runs. */
/* The file list comes from git, not from the filesystem. A hash of "whatever is on disk" is not a fact about
 * the build: on 2026-12-13 three different ids were produced for one commit - one locally with build outputs
 * lying in ferry/android, one on a CI runner, one for the committed tree extracted by git archive - and the
 * guard that now runs --verify refused the build with "VERSION says v7bc421d and the tree hashes to v96fad7b".
 * The guard was right and the tool was wrong. Tracked files only, so an untracked output directory cannot
 * change the id of a build it is not part of. */
function trackedFiles() {
  // A tree with no git history cannot produce FERRY's id, and that is a refusal rather than a fallback: a
  // hash of "whatever files are here" is what produced three ids for one commit tonight. The build always
  // runs in a checkout, so this only ever refuses a source tarball, and it says so in one sentence.
  const r = spawnSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    throw new Error('git ls-files failed in ' + ROOT + ', so the build id cannot be derived from the committed tree: ' + String(r.stderr || '').slice(0, 200));
  }
  return String(r.stdout.toString('utf8')).split('\0').filter(Boolean).filter((rel) => {
    const name = rel.split('/').pop();
    if (SKIP_FILES.has(name)) return false;
    if (SKIP_DIRS.has(rel.split('/')[0])) return false;
    if (/\.(apk|jks|keystore|part|png|jpg|webp|mp4|zip|bundle)$/i.test(name)) return false;
    return true;
  }).sort();
}

export function computeId(overrides = {}) {
  const files = trackedFiles();
  const h = crypto.createHash('sha256');
  for (const rel of files) {
    const buf = rel in overrides ? Buffer.from(overrides[rel], 'utf8') : fs.readFileSync(path.join(ROOT, rel));
    h.update(rel);
    h.update('\0');
    h.update(String(buf.length));
    h.update('\0');
    h.update(buf);
    h.update('\0');
  }
  return 'v' + h.digest('hex').slice(0, 7);
}

const targets = [
  'page/index.html',
  'android/assets/index.html'
];

function stamp(id, write) {
  for (const rel of targets) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    let src = fs.readFileSync(abs, 'utf8');
    const re = /<meta name="build" content="[^"]*">/;
    if (!re.test(src)) continue;
    const next = src.replace(re, '<meta name="build" content="' + id + '">');
    if (write && next !== src) fs.writeFileSync(abs, next);
  }
}

const id = computeId();

if (process.argv.includes('--print')) {
  console.log(id);
} else if (process.argv.includes('--verify')) {
  const cur = fs.existsSync(path.join(ROOT, 'VERSION')) ? fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim() : '';
  // The same id the writer would compute, from the tree as it stands with the build meta blanked in memory.
  const overrides = {};
  for (const rel of targets) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    overrides[rel] = fs.readFileSync(abs, 'utf8').replace(/<meta name="build" content="[^"]*">/, '<meta name="build" content="' + PLACEHOLDER + '">');
  }
  const want = computeId(overrides);
  warnUntracked();
  if (cur !== want) { console.log('FAIL: VERSION says ' + (cur || 'nothing') + ' and the tree hashes to ' + want); process.exit(1); }
  const page = fs.readFileSync(path.join(ROOT, 'page/index.html'), 'utf8');
  const m = /<meta name="build" content="([^"]*)">/.exec(page);
  if (!m || m[1] !== want) { console.log('FAIL: the page carries ' + (m ? m[1] : 'no build') + ' and the tree hashes to ' + want); process.exit(1); }
  console.log('ok: ' + want + ' matches VERSION and the page');
} else {
  // blank the placeholder back out before hashing so the id is stable across stampings
  for (const rel of targets) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const src = fs.readFileSync(abs, 'utf8');
    const blank = src.replace(/<meta name="build" content="[^"]*">/, '<meta name="build" content="' + PLACEHOLDER + '">');
    if (blank !== src) fs.writeFileSync(abs, blank);
  }
  const stable = computeId();
  fs.writeFileSync(path.join(ROOT, 'VERSION'), stable + '\n');
  stamp(stable, true);
  console.log('stamped ' + stable);
}
