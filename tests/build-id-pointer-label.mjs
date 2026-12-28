#!/usr/bin/env node
/* The room's web id names the page and its web label, not the number the app carries.
 *
 * alhayat-room/app/version.json is two documents in one file: the Android pointer (version, versionCode,
 * versionName, size, sha256, apk - written by the publish workflow) and the page's own label (webVersion).
 * The id derivation mixes a version into the tree hash, and until 2026-12-16 it read "version" - the app's.
 * So the 1.5.20 APK publish moved the pointer and the web tree's id moved with it: the tree derived
 * v9e0a206 while the site served vaa9248f under the same 1.5.20 label, web-bytes-guard.sh refused the
 * collision, and the feed sat on main while no phone was offered the release. The page's bytes had not moved.
 *
 * So this asks two things of the real tree, in a work tree, not a copy:
 *   1. move the pointer's own fields (version, versionCode, versionName, size, sha256, apk) -> id unchanged
 *   2. move the page's label (webVersion)                                              -> id moves
 * A derivation that fails (1) moves under a publish that changed nothing the page serves. One that fails
 * (2) has stopped naming the page at all, and the guard could not tell two pages apart.
 *
 *   node tests/build-id-pointer-label.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const here = dirname(new URL(import.meta.url).pathname);
const repo = join(here, '..');
const work = mkdtempSync(join(tmpdir(), 'room-pointer-'));
let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`);
};

const idOf = (tree) => execFileSync('python3', [join(repo, 'tools', 'release', 'build-id.py'), 'alhayat-room', '--from-tree', tree], { encoding: 'utf8' }).trim();

try {
  execFileSync('git', ['-C', repo, 'worktree', 'add', '--detach', join(work, 'repo'), 'HEAD'], { stdio: 'pipe' });
  const tree = join(work, 'repo', 'alhayat-room', 'app');
  const doc = join(tree, 'version.json');
  if (!existsSync(doc)) throw new Error(`the work tree has no ${doc}, so there is nothing to check`);

  const base = idOf(tree);
  const original = readFileSync(doc, 'utf8');
  const j = JSON.parse(original);
  check('the tree carries a web label to read', typeof j.webVersion === 'string' && j.webVersion.length > 0, JSON.stringify(j.webVersion));

  // 1. the pointer moves, the page's label does not
  const moved = { ...j, version: '9.9.9', versionCode: 99999, versionName: '9.9.9', size: 1234567, sha256: 'a'.repeat(64), apk: 'https://example.invalid/AlHayat-Room-9.9.9.apk' };
  writeFileSync(doc, JSON.stringify(moved, null, 2) + '\n');
  const afterPointer = idOf(tree);
  check('moving the Android pointer does not move the web id', afterPointer === base, `${base} -> ${afterPointer}`);

  // 2. the page's label moves
  writeFileSync(doc, JSON.stringify({ ...j, webVersion: '9.9.9' }, null, 2) + '\n');
  const afterLabel = idOf(tree);
  check('moving the page label moves the web id', afterLabel !== base, `${base} -> ${afterLabel}`);

  // 3. THE DERIVATION READS THE COPY IT WAS HANDED, NOT THE CHECKOUT. The room's declared version authority is
  // alhayat-room/app/version.json; read as a path in the repository it answered for a copy too, so a copy whose
  // label moved derived the checkout's id and the property above went blind (ece3a7360, measured 2026-12-29).
  // The copy now carries 9.9.9 and the checkout does not, so the two ids must differ.
  const fromCheckout = idOf(join(repo, 'alhayat-room', 'app'));
  check('a copy whose declared file differs from the checkout follows the copy', afterLabel !== fromCheckout, `copy ${afterLabel} vs checkout ${fromCheckout}`);

  writeFileSync(doc, original);
  const restored = idOf(tree);
  check('restoring the document restores the id', restored === base, `${restored}`);
} finally {
  try { execFileSync('git', ['-C', repo, 'worktree', 'remove', '--force', join(work, 'repo')], { stdio: 'pipe' }); } catch { /* the work tree may be gone */ }
  rmSync(work, { recursive: true, force: true });
}

if (failed) { console.log(`build-id pointer/label: ${failed} check(s) wrong`); process.exit(1); }
console.log('build-id pointer/label: the id follows the page label and ignores the app pointer');
