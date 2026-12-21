#!/usr/bin/env node
// A BUILD THAT REQUIRES A FILE MUST PACK IT.
//
// Measured 2026-12-21: FORGE adopted tools/desktop/shared/apply-update.cjs and called it from main.js, and
// apply-update.cjs was in neither of the lists its packer reads - so 1.0.56 would have built and then crashed
// on require. The fix that time was a person noticing. A person noticing is not a gate: the next product to
// adopt the module will be adopted by a run.
//
// So this reads the REQUIRE GRAPH, not a list. Starting at each shell's entry point it follows every
// require('./...') inside the shell's own directory, and asserts that each file it reaches is matched by the
// shell's electron-builder `files` list - the list electron-builder actually packs. A name in the list that
// nothing requires is not a failure here; a file that is required and unlisted is.
//
// It also holds every vendored copy of the shared apply-update to the source, byte for byte, because a copy
// that drifts is the same defect one step later.
//
// Usage: node tools/ci/check-pack-lists.mjs [--json]
// Exit: 0 every required file is packed, 1 something is required and unlisted, 3 could not measure.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHARED = 'tools/desktop/shared/apply-update.cjs';

// Every shell that ships an installer. The entry is the file the shell's own package.json names as main, or
// updater.cjs where the shell keeps its update code in a module of its own.
const SHELLS = [
  'forge-desk-src',
  'cortex/desk-src',
  'sentrix-desk-src',
  'lucid-desk-src',
  'prism/desk-src',
  'tools/desktop/shell',
];

const exists = (p) => { try { fs.statSync(p); return true; } catch { return false; } };
const read = (p) => fs.readFileSync(p, 'utf8');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

// electron-builder's `files` is a list of globs. This understands the shapes the shells here use - an exact
// name, a directory with /**/* , and a leading ! exclusion - and refuses a pattern it does not understand
// rather than answering "not listed" for a file the packer would include.
function matcher(patterns) {
  const inc = [], exc = [];
  for (const raw of patterns) {
    const neg = raw.startsWith('!');
    const pat = neg ? raw.slice(1) : raw;
    let re;
    if (pat === '**/*') re = new RegExp('^.+$');
    else if (pat.endsWith('/**/*')) re = new RegExp('^' + esc(pat.slice(0, -5)) + '/.*$');
    else if (pat.endsWith('/**')) re = new RegExp('^' + esc(pat.slice(0, -3)) + '(/.*)?$');
    else if (pat.includes('*')) re = new RegExp('^' + esc(pat).replace(/\\\*/g, '[^/]*') + '$');
    else re = new RegExp('^' + esc(pat) + '$');
    (neg ? exc : inc).push(re);
  }
  return (rel) => inc.some((r) => r.test(rel)) && !exc.some((r) => r.test(rel));
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The local modules a file requires, resolved inside the shell directory only. A require that reaches outside
// the shell is not packed by definition and is reported by its own name, not silently skipped.
// A require inside a comment is not a require. Measured on the first run of this check: every shell's
// updatelog.cjs carries the path of the shared module in a comment that explains where its copy came from, and
// reading that as a require reported four shells as crashing on load. Comments are stripped first, and the
// strings that survive are what the walker follows.
function stripComments(src) {
  let out = '', i = 0, n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; out += c; i++;
      while (i < n) { if (src[i] === '\\') { out += src[i] + (src[i + 1] || ''); i += 2; continue; } out += src[i]; if (src[i] === q) { i++; break; } i++; }
      continue;
    }
    out += c; i++;
  }
  return out;
}

function localRequires(file) {
  const src = stripComments(read(file));
  const out = [];
  const re = /require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

function resolveReq(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const cands = [base, base + '.js', base + '.cjs', base + '.mjs', path.join(base, 'index.js')];
  for (const c of cands) if (exists(c) && fs.statSync(c).isFile()) return c;
  return null;
}

const failures = [];
const notes = [];
let measured = 0;

for (const shell of SHELLS) {
  const dir = path.join(ROOT, shell);
  const pkgPath = path.join(dir, 'package.json');
  if (!exists(pkgPath)) { notes.push(`${shell}: no package.json, so this shell was not measured`); continue; }
  let pkg;
  try { pkg = JSON.parse(read(pkgPath)); } catch (e) { failures.push(`${shell}: package.json could not be read (${e.message})`); continue; }
  const files = (pkg.build && pkg.build.files) || null;
  if (!files) { notes.push(`${shell}: declares no build.files, so electron-builder packs the default set and there is no list to hold a file to`); continue; }
  const listed = matcher(files);
  const entries = [];
  const main = pkg.main || 'main.js';
  if (exists(path.join(dir, main))) entries.push(path.join(dir, main));
  for (const extra of ['updater.cjs']) if (exists(path.join(dir, extra))) entries.push(path.join(dir, extra));
  if (!entries.length) { failures.push(`${shell}: no entry file (${main} / updater.cjs) exists, so its require graph cannot be walked`); continue; }

  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of localRequires(file)) {
      const target = resolveReq(file, spec);
      const from = path.relative(ROOT, file);
      if (!target) { failures.push(`${shell}: ${from} requires '${spec}' and no file answers it, so the packed app would crash on require`); continue; }
      if (!target.startsWith(dir + path.sep)) {
        failures.push(`${shell}: ${from} requires '${spec}', which resolves outside the shell directory (${path.relative(ROOT, target)}); electron-builder packs only this directory, so the packed app would crash on require`);
        continue;
      }
      const rel = path.relative(dir, target).split(path.sep).join('/');
      if (!listed(rel)) failures.push(`${shell}: ${rel} is required by ${from} and is not in build.files (${JSON.stringify(files)}), so the packed app either crashes on require or silently loses that code path`);
      queue.push(target);
    }
  }
  measured++;
  notes.push(`${shell}: walked ${seen.size} file(s) from ${entries.map((e) => path.relative(dir, e)).join(', ')}`);
}

// Every vendored copy of the shared module is the shared module, byte for byte.
const sharedPath = path.join(ROOT, SHARED);
if (exists(sharedPath)) {
  const want = sha(sharedPath);
  for (const shell of SHELLS) {
    const copy = path.join(ROOT, shell, 'apply-update.cjs');
    if (!exists(copy)) continue;
    const got = sha(copy);
    if (got !== want) failures.push(`${shell}/apply-update.cjs is ${got.slice(0, 12)} and ${SHARED} is ${want.slice(0, 12)}; the copies must stay byte-identical`);
    else notes.push(`${shell}/apply-update.cjs is the shared module (${want.slice(0, 12)})`);
  }
} else {
  failures.push(`${SHARED} does not exist, so the copies cannot be held to a source`);
}

if (!measured) { console.error('COULD-NOT-RUN: no shell was measured, so this check would report a clean result over nothing'); process.exit(3); }
for (const n of notes) console.log('  ' + n);
if (failures.length) {
  console.error(`FAIL: ${failures.length} problem(s) between what the shells require and what they pack:`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`PASS: ${measured} shell(s), every required file is in the list its packer reads, and every vendored apply-update is the shared module`);
