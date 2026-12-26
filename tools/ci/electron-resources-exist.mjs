#!/usr/bin/env node
/* EVERY PATH A PACKAGE NAMES IS EITHER IN THE TREE, OR COPIED THERE BY A BUILD THAT SAYS IT LANDED.
 *
 * electron-builder does not fail on a missing extraResources source. It warns, packages without it, and the build
 * stays green: REDLINE's package.json mapped native/fpscap/redline-fpscap.exe into resources/native/, the file was
 * never built, and the frame limiter shipped answering "missing" on every install. LUCID hit the same edge from the
 * other side - run 48662044820 built a dmg with "file source doesn't exist from=.../work/agent" and no agent in it,
 * which is a shell that cannot operate the machine.
 *
 * Two things this gate can be pointed at:
 *
 *   --dir <package dir>   the directory about to be packaged. Every named path must exist there. This is the mode
 *                         with teeth, because at that moment absence is the defect and nothing excuses it.
 *   --tree <root>         a checkout. A path that is not in the checkout is only allowed when a recorded producer
 *                         exists AND still verifies: the file it names must contain the copy and the assertion that
 *                         the copy landed. If a lane drops the copy, this goes red on the citation, not on a debt.
 *
 * A glob is not guessed at: a path containing * ? [ is counted and skipped, because a gate that pretends to check
 * a pattern is worse than one that says which paths it read.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};

const DIR = opt('dir', '');
/* Which keys a caller can vouch for. The tree reads all three. A lane packaging a payload can only vouch for
   extraResources and extraFiles: the payload carries the files its own manifest lists, and a `files` entry the
   payload does not carry is a different question, answered by the payload guards beside this call. */
const KEYS = opt('keys', 'extraResources,extraFiles,files').split(',').map((k) => k.trim()).filter(Boolean);
const TREE = opt('tree', '');
const PRODUCERS = opt('producers', '');

if (!DIR && !TREE) {
  console.error('FAIL: give --dir <package dir> or --tree <root>; this gate measured nothing');
  process.exit(3);
}

const SKIP_DIR = /(^|\/)(node_modules|\.git|dist)(\/|$)|(^|\/)test\/fixtures(\/|$)/;
const GLOB = /[*?[]/;

function walk(dir, out, root) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    const rel = path.relative(root, p).split(path.sep).join('/');
    if (e.isDirectory()) { if (!SKIP_DIR.test(rel)) walk(p, out, root); }
    else if (e.name === 'package.json') out.push(p);
  }
}

function namedPaths(pkgFile) {
  let d;
  try { d = JSON.parse(fs.readFileSync(pkgFile, 'utf8')); } catch { return null; }
  const b = d.build;
  if (!b || typeof b !== 'object') return null;
  const out = [];
  for (const key of KEYS) {
    for (const entry of (b[key] || [])) {
      const src = typeof entry === 'string' ? entry : entry && entry.from;
      if (src) out.push({ key, src });
    }
  }
  return out;
}

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };

let configs = 0, checked = 0, globs = 0, produced = 0;
const findings = [];
const root = path.resolve(TREE);
const producerFile = PRODUCERS || path.join(root, 'tools/ci/packaged-path-producers.json');
const producers = exists(producerFile) ? JSON.parse(fs.readFileSync(producerFile, 'utf8')) : { produced: [] };

/* A producer is trusted only while it still does what the record says: the file exists, it carries the copy, and
   it carries the assertion that the copy landed. A record without a live citation is the stale config this gate
   exists to catch, so it fails the same way a missing path does. */
function verifyProducer(pkgRel, key, from) {
  const rec = (producers.produced || []).find((r) => r.package === pkgRel && r.key === key && r.from === from);
  if (!rec) return { ok: false, why: 'no producer is recorded for it' };
  if (!rec.producers || !rec.producers.length) return { ok: false, why: 'its record names no producing step' };
  for (const p of rec.producers) {
    if (!exists(p.file)) return { ok: false, why: `its producer ${p.file} is gone` };
    const text = fs.readFileSync(p.file, 'utf8');
    if (!text.includes(p.copy)) return { ok: false, why: `${p.file} no longer copies it ("${p.copy}" is not there)` };
    if (!text.includes(p.assert)) return { ok: false, why: `${p.file} copies it but no longer asserts it landed ("${p.assert}" is not there)` };
  }
  return { ok: true, why: `copied by ${rec.producers.map((p) => p.file).join(', ')} and asserted there` };
}

if (DIR) {
  const pkgFile = path.join(DIR, 'package.json');
  if (!exists(pkgFile)) {
    console.error(`FAIL: ${pkgFile} is not there, so this gate measured nothing`);
    process.exit(3);
  }
  const named = namedPaths(pkgFile);
  if (!named) {
    console.error(`FAIL: ${pkgFile} carries no electron-builder "build" section, so this gate measured nothing`);
    process.exit(3);
  }
  configs = 1;
  for (const { key, src } of named) {
    if (GLOB.test(src)) { globs += 1; continue; }
    checked += 1;
    if (!exists(path.resolve(DIR, src))) findings.push(`${pkgFile} names ${key} "${src}", and it is not in ${DIR}`);
  }
  if (findings.length) {
    for (const f of findings) console.error('FAIL: ' + f);
    console.error(`FAIL: ${findings.length} path(s) this package names are not in the directory about to be ` +
      `packaged. electron-builder warns and packages without them, so the build stays green and the product ships ` +
      `without the thing.`);
    process.exit(1);
  }
  console.log(`packaged resources: ${checked} named path(s) exist in ${DIR}, ${globs} glob(s) not checked`);
  process.exit(0);
}

const pkgFiles = [];
walk(root, pkgFiles, root);

for (const pkgFile of pkgFiles) {
  const named = namedPaths(pkgFile);
  if (!named) continue;
  configs += 1;
  const dir = path.dirname(pkgFile);
  const pkgRel = path.relative(root, pkgFile).split(path.sep).join('/');
  for (const { key, src } of named) {
    if (GLOB.test(src)) { globs += 1; continue; }
    checked += 1;
    const full = path.resolve(dir, src);
    if (exists(full)) continue;
    const v = verifyProducer(pkgRel, key, src);
    if (v.ok) { produced += 1; console.log(`copied at build time: ${pkgRel} ${key} "${src}" - ${v.why}`); }
    else findings.push(`${pkgRel} names ${key} "${src}", it is not in the tree, and ${v.why}`);
  }
}

if (!configs) {
  console.error(`FAIL: no package.json with an electron-builder "build" section was found under ${root}, so this ` +
    `gate measured nothing`);
  process.exit(3);
}

if (findings.length) {
  for (const f of findings) console.error('FAIL: ' + f);
  console.error(`FAIL: ${findings.length} packaged path(s) are neither in the tree nor produced by a build that ` +
    `says it landed. electron-builder skips a missing source without a word, so the package ships without it and ` +
    `the build stays green.`);
  process.exit(1);
}

console.log(`packaged resources: ${checked} named path(s) read, ${globs} glob(s) not checked, ${produced} copied ` +
  `at build time with a live citation, across ${configs} electron-builder config(s)`);
