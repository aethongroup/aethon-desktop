#!/usr/bin/env node
/* Every file a desktop shell loads must be a file electron-builder is told to put in the package.
 *
 * WHY. On 2026-12-24 the site lane's watch reported that cortex/desk-src requires update-check.cjs from
 * updater.cjs and prism/desk-src requires it from main.js, and that neither listed it in build.files. A
 * packed app that cannot find a module it requires is a broken installer that installs cleanly and dies on
 * launch - the same shape as CORTEX 5.87.3, which shipped for Windows and Linux and died on
 * "Cannot find module './updatelog.cjs'".
 *
 * The existing checks answer two other questions. tools/release/check-packaged-requires.mjs walks an
 * UNPACKED ARTIFACT, which is the strongest evidence and the latest moment to find out; tools/release/
 * desk-requires-resolve.mjs asks whether a require resolves in the SOURCE TREE. Neither asks whether the
 * file that resolves in the tree is a file the packer was told to include, which is the gap this closes,
 * and it can be asked before anything is built.
 *
 *   node tools/release/desk-build-files-carry.mjs                    # every desktop shell in this repo
 *   node tools/release/desk-build-files-carry.mjs --app cortex/desk-src
 *   node tools/release/desk-build-files-carry.mjs --json
 *
 * EXIT. 0 every relative require from main.js is covered by build.files; 1 something is not, named with the
 * file that asks for it; 3 nothing was measured (no app dir, no build.files, no main.js) - a walk that
 * followed nothing is not a pass.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : ''; };
const has = (n) => args.includes('--' + n);
const ROOT = path.resolve(opt('root') || '.');
const ONLY = opt('app');
const JSON_OUT = has('json');

/* The globs electron-builder's build.files uses in this fleet are simple: a literal name, `dir/**\/*`, and
   `*.ext`. A full minimatch is a dependency this repo does not carry, and inventing a richer matcher than
   the declarations use would let the check disagree with the packer in the other direction. */
function covers(pattern, rel) {
  const p = pattern.replace(/^\.\//, '');
  if (p === rel) return true;
  const re = '^' + p
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\//g, '(?:.*/)?')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*') + '$';
  return new RegExp(re).test(rel);
}

function relativeRequires(file) {
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const out = [];
  const re = /require\(\s*['"](\.[^'"]*)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

function resolveRequire(from, spec) {
  const base = path.resolve(path.dirname(from), spec);
  const tries = [base, base + '.js', base + '.cjs', base + '.mjs', path.join(base, 'index.js')];
  for (const t of tries) if (fs.existsSync(t) && fs.statSync(t).isFile()) return t;
  return '';
}

function isShell(dir) {
  const pkg = path.join(dir, 'package.json');
  if (!fs.existsSync(pkg) || !fs.existsSync(path.join(dir, 'main.js'))) return false;
  try {
    const j = JSON.parse(fs.readFileSync(pkg, 'utf8'));
    return Boolean(j.build && Array.isArray(j.build.files));
  } catch { return false; }
}

function apps() {
  if (ONLY) return [path.resolve(ROOT, ONLY)];
  // The root itself may be the shell (that is how --root is used from a temp dir and by --selftest).
  const found = isShell(ROOT) ? [ROOT] : [];
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory() || e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (isShell(p)) found.push(p);
      walk(p, depth + 1);
    }
  };
  walk(ROOT, 0);
  return found;
}

/* SELF-TEST. A check that has only ever been run on a clean tree has not shown that it fails - the whole point
   is the failing direction, and a rule is only real when a fixture makes it fail in both directions. Each case
   builds a small shell in a temp dir and runs this file as a child process, so what is tested is the tool the
   lane calls, not a copy of its logic. */
if (has('selftest')) {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'carry-'));
  const mk = (name, declared, mainSrc) => {
    const d = path.join(tmp, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'main.js'), mainSrc || "require('./needed.cjs');\n");
    fs.writeFileSync(path.join(d, 'needed.cjs'), "require('./deep.cjs');\n");
    fs.writeFileSync(path.join(d, 'deep.cjs'), "module.exports = 1;\n");
    fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name, main: 'main.js', build: { files: declared } }, null, 1));
    return d;
  };
  const runOn = (dir) => {
    const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--root', dir], { encoding: 'utf8' });
    return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };
  let bad = 0;
  const want = (cond, name, detail) => { if (!cond) { console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); bad++; } else console.log('ok   ' + name); };

  const covered = mk('covered', ['main.js', '*.cjs']);
  let r = runOn(covered);
  want(r.status === 0 && /^ok\s+\S*covered/m.test(r.out), 'a shell whose declarations cover every require passes', 'status ' + r.status + ' out ' + JSON.stringify(r.out.slice(0,200)));

  const uncovered = mk('uncovered', ['main.js']);
  r = runOn(uncovered);
  want(r.status === 1 && /UNCOVERED \S*uncovered: needed\.cjs/.test(r.out), 'a required file no declaration covers is named with the file that asks for it');
  want(/UNCOVERED \S*uncovered: deep\.cjs/.test(r.out), 'the walk follows a require of a required file, not just main.js');

  const broken = mk('broken', ['main.js', '*.cjs'], "require('./nowhere.cjs');\n");
  r = runOn(broken);
  want(r.status === 1 && /MISSING  \S*broken: \.\/nowhere\.cjs/.test(r.out), 'a require that resolves nowhere is named too');

  const nodecl = mk('nodecl', []);
  r = runOn(nodecl);
  want(r.status === 3 && /COULD-NOT-RUN \S*nodecl/.test(r.out), 'a shell that declares nothing is could-not-run, not a pass');

  const empty = path.join(tmp, 'nothing');
  fs.mkdirSync(empty);
  r = runOn(empty);
  want(r.status === 3 && /COULD-NOT-RUN: no desktop shell/.test(r.out), 'a directory with no shell is could-not-run');

  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
}

const list = apps();
if (!list.length) {
  console.log('COULD-NOT-RUN: no desktop shell with build.files and a main.js was found under ' + ROOT);
  process.exit(3);
}

const findings = [];
const report = [];
for (const dir of list) {
  const pkgPath = path.join(dir, 'package.json');
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')); } catch { report.push({ app: dir, couldNotRun: 'package.json does not parse' }); continue; }
  const files = (pkg.build && pkg.build.files) || [];
  if (!files.length) { report.push({ app: dir, couldNotRun: 'build.files is empty, so nothing is declared' }); continue; }
  const main = path.join(dir, 'main.js');
  if (!fs.existsSync(main)) { report.push({ app: dir, couldNotRun: 'no main.js' }); continue; }

  const seen = new Set();
  const queue = [main];
  const reached = new Map();   // absolute file -> the file that asked for it
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const spec of relativeRequires(f)) {
      const r = resolveRequire(f, spec);
      if (!r) { findings.push({ app: dir, missing: spec, askedBy: path.relative(dir, f), why: 'does not resolve in the source tree either' }); continue; }
      if (!reached.has(r)) reached.set(r, path.relative(dir, f));
      if (!seen.has(r)) queue.push(r);
    }
  }
  const uncovered = [];
  for (const [abs, askedBy] of reached) {
    const rel = path.relative(dir, abs).split(path.sep).join('/');
    if (!files.some((p) => covers(p, rel))) uncovered.push({ file: rel, askedBy });
  }
  for (const u of uncovered) findings.push({ app: dir, uncovered: u.file, askedBy: u.askedBy, why: 'no entry in build.files covers it' });
  report.push({ app: path.relative(ROOT, dir) || dir, walked: seen.size, requires: reached.size, declared: files.length, uncovered: uncovered.length });
}

if (JSON_OUT) {
  console.log(JSON.stringify({ apps: report, findings }, null, 1));
} else {
  for (const r of report) {
    if (r.couldNotRun) { console.log('COULD-NOT-RUN ' + r.app + ': ' + r.couldNotRun); continue; }
    console.log((r.uncovered ? 'FAIL ' : 'ok   ') + r.app + ': walked ' + r.walked + ' file(s), resolved ' + r.requires + ' require(s) against ' + r.declared + ' declaration(s)');
  }
  for (const f of findings) {
    if (f.missing) console.log('  MISSING  ' + f.app + ': ' + f.missing + ' (asked for by ' + f.askedBy + ') ' + f.why);
    if (f.uncovered) console.log('  UNCOVERED ' + f.app + ': ' + f.uncovered + ' (asked for by ' + f.askedBy + ') ' + f.why);
  }
}
const unmeasured = report.filter((r) => r.couldNotRun).length;
if (findings.length) process.exit(1);
if (unmeasured === report.length) process.exit(3);
process.exit(0);
