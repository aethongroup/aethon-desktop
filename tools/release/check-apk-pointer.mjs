#!/usr/bin/env node
/* THE POINTER MUST NAME ONE VERSION, IN BOTH PLACES THAT NAME IT.
 *
 * alhayat-room/app/apk.json is the document a phone reads to decide whether to update and what to download. It names
 * the version twice - versionName/versionCode, and the apk URL - and carries the sha256 of the file that URL points at.
 *
 * Measured 2026-12-25 on commit 263060b4d ("cut 1.5.182: the pointer names the version this cut builds"): the cut moved
 * versionName to 1.5.183 and versionCode to 10683 and left the apk URL on .../alhayat-room-android-v1.5.182/
 * AlHayat-Room-1.5.182.apk, with the 1.5.183 sha256 beside it. For as long as that took to deploy and be fixed the site
 * told every phone "1.5.183 is available", handed it the 1.5.182 file, and gave it the wrong hash - an update that is
 * offered and cannot install. The parity check caught it after the fact (run 51731000040); this catches it in the tree,
 * before it can ship.
 *
 * Two assertions, because they fail differently:
 *   1. the version in the apk URL is the version in versionName - no network, always measurable.
 *   2. the sha256 beside it is the file at that URL - needs the release's own <apk>.sha256 asset, so with no network
 *      this is COULD-NOT-RUN (exit 3), never a pass.
 *
 * usage: node tools/release/check-apk-pointer.mjs [--dir DIR] [--version-only] [--self-test]
 *   --version-only  assertion 1 only, which needs no network - the mode the fixture drives
 * exit: 0 both hold | 1 one does not | 3 could not measure
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

export function pointers(dir) {
  const out = [];
  for (const rel of ['alhayat-room/app/apk.json']) {
    const p = join(dir, rel);
    if (existsSync(p)) out.push({ rel, doc: JSON.parse(readFileSync(p, 'utf8')) });
  }
  return out;
}

/* The version the URL names: the last path segment before the file name is the release tag, and the file name carries
   the version too. Both are read, and both must equal versionName, because a document that agrees with itself in one
   place and not the other is the same defect with a longer fuse. */
export function versionInUrl(url) {
  const m = /\/releases\/download\/([^/]+)\/([^/]+)$/.exec(url || '');
  if (!m) return { tag: null, file: null, version: null };
  const tag = m[1], file = m[2];
  const v = /-v(\d+\.\d+\.\d+)$/.exec(tag);
  return { tag, file, version: v ? v[1] : null };
}

export function checkPointer({ rel, doc }) {
  const problems = [];
  const { tag, file, version } = versionInUrl(doc.apk);
  if (!version) {
    problems.push(`${rel}: the apk URL names no release version, so the version it offers cannot be read: ${doc.apk}`);
    return problems;
  }
  if (version !== doc.versionName) {
    problems.push(`${rel}: versionName is ${doc.versionName} and the apk URL is ${tag} (${file}), so this document offers ${doc.versionName} and delivers ${version}`);
  }
  if (file && !file.includes(doc.versionName)) {
    problems.push(`${rel}: the apk file name ${file} does not carry versionName ${doc.versionName}`);
  }
  return problems;
}

async function shaOf(url) {
  const res = await fetch(`${url}.sha256`, { redirect: 'follow' });
  if (!res.ok) return { code: res.status };
  const text = (await res.text()).trim();
  const m = /^([0-9a-f]{64})\b/i.exec(text);
  return m ? { sha: m[1].toLowerCase() } : { code: 'no-digest' };
}

async function main(argv) {
  const dirAt = argv.indexOf('--dir');
  const dir = dirAt >= 0 ? argv[dirAt + 1] : '.';
  const versionOnly = argv.includes('--version-only');
  const found = pointers(dir);
  if (!found.length) {
    console.log('COULD-NOT-RUN: no apk.json in this tree, so there was no pointer to read');
    return 3;
  }
  let bad = 0, cannot = 0;
  for (const p of found) {
    const problems = checkPointer(p);
    if (problems.length) { bad += problems.length; for (const x of problems) console.log(`FAIL: ${x}`); }
    else console.log(`ok: ${p.rel} offers ${p.doc.versionName} and its apk URL names ${p.doc.versionName}`);
    if (versionOnly) continue;
    if (!p.doc.apk || !p.doc.sha256) { console.log(`COULD-NOT-RUN: ${p.rel} carries no apk URL or no sha256, so the file at the URL was not measured`); cannot++; continue; }
    const got = await shaOf(p.doc.apk);
    if (got.code) { console.log(`COULD-NOT-RUN: ${p.rel}: the release's own digest could not be read (${got.code}), so the sha256 beside the URL was NOT measured`); cannot++; continue; }
    if (got.sha !== String(p.doc.sha256).toLowerCase()) { bad++; console.log(`FAIL: ${p.rel}: the sha256 beside the URL is ${p.doc.sha256} and the file at that URL is ${got.sha}`); }
    else console.log(`ok: ${p.rel}: the sha256 beside the URL is the file at that URL`);
  }
  if (bad) { console.log(`the pointer does not name one version in both places`); return 1; }
  if (cannot) { console.log(`COULD-NOT-RUN: ${cannot} pointer(s) were not fully measured; nothing here says they are wrong`); return 3; }
  return 0;
}

if (IS_PROGRAM) {
  if (process.argv.includes('--self-test')) {
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('node', ['tests/check-apk-pointer-cases.mjs'], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  process.exit(await main(process.argv.slice(2)));
}
