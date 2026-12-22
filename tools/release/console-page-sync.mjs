#!/usr/bin/env node
/* The desk's console page is a generated copy, and nothing was checking it.
 *
 * The console's HTML lives in a template literal inside ident-console/src, joined by ident-console/build.mjs
 * into dist/worker.mjs. The desk app serves a second copy of that page from
 * sentrix-desk-src/src/ui/console.html, and on 14 December nothing compared the two: the desk copy was
 * 400443 bytes while the console built 403920, so 2.2.44 shipped an installer whose opening screen was the
 * old login form. The page had been changed, the copy had not, and no gate asked.
 *
 * This is that gate. It resolves the page the bundle builds - the same bytes the worker would send, using
 * the same literal reader and escape resolver as console-page-digest.mjs, so the two tools cannot disagree
 * about what the page is - and compares it with the committed copy.
 *
 * Usage:
 *   node tools/release/console-page-sync.mjs --check          compare (default), exit 1 on a difference
 *   node tools/release/console-page-sync.mjs --write          write the page the bundle builds
 *   node tools/release/console-page-sync.mjs --self-test      its own cases
 * Exit: 0 the copy is the page the bundle builds, 1 it is not, 3 the page could not be read.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { literalOf, resolve } from './console-page-digest.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function pageBytesOf(bundlePath) {
  let source;
  try { source = fs.readFileSync(bundlePath, 'utf8'); }
  catch (e) { return { ok: false, why: `${bundlePath} could not be read (${e.message})` }; }
  const lit = literalOf(source);
  if (!lit.ok) return { ok: false, why: lit.why };
  return { ok: true, bytes: Buffer.from(resolve(lit.literal), 'utf8') };
}

function selfTest() {
  let bad = 0;
  const say = (ok, label) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
  const dir = fs.mkdtempSync('/tmp/console-sync-');
  const bundle = `${dir}/worker.mjs`;
  const copy = `${dir}/console.html`;
  fs.writeFileSync(bundle, 'x\nvar console_default = `a\\u0628b`;\nmore');
  const page = pageBytesOf(bundle);
  say(page.ok && page.bytes.length === 4, 'the page is the resolved literal, as UTF-8 bytes');
  fs.writeFileSync(copy, page.bytes);
  say(sha(fs.readFileSync(copy)) === sha(page.bytes), 'an identical copy compares equal');
  fs.writeFileSync(copy, 'stale');
  say(sha(fs.readFileSync(copy)) !== sha(page.bytes), 'a stale copy compares different');
  fs.writeFileSync(bundle, 'no literal here');
  const none = pageBytesOf(bundle);
  say(none.ok === false, 'a bundle with no literal is a refusal, not an empty page');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad === 0 ? 'SELFTEST PASS (4 cases)' : `SELFTEST FAIL (${bad} of 4)`);
  return bad === 0 ? 0 : 1;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const bundle = opt('--bundle', 'ident-console/dist/worker.mjs');
const target = opt('--target', 'sentrix-desk-src/src/ui/console.html');

const page = pageBytesOf(bundle);
if (!page.ok) { console.log(`COULD-NOT-MEASURE: ${page.why}`); process.exit(3); }
const want = sha(page.bytes);

if (argv.includes('--write')) {
  fs.writeFileSync(target, page.bytes);
  console.log(`wrote ${target} from ${bundle}: ${page.bytes.length} bytes, sha256 ${want}`);
  process.exit(0);
}

let have = null;
try { have = fs.readFileSync(target); }
catch (e) { console.log(`FAIL: ${target} is missing (${e.message}), and the desk app serves that file. Run: node tools/release/console-page-sync.mjs --write`); process.exit(1); }
const got = sha(have);
if (got === want) {
  console.log(`PASS: ${target} is the page the console builds (${page.bytes.length} bytes, sha256 ${want})`);
  process.exit(0);
}
console.log(`FAIL: ${target} is not the page the console builds.`);
console.log(`  file on disk : ${have.length} bytes, sha256 ${got}`);
console.log(`  console builds: ${page.bytes.length} bytes, sha256 ${want}  (from ${bundle})`);
console.log(`  the desk app serves this file, so a build now would ship the older page. Fix: node tools/release/console-page-sync.mjs --write, then rebuild the console and commit both.`);
process.exit(1);
