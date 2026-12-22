#!/usr/bin/env node
/* check-asset-shrink.mjs - a file that used to hold artwork and now holds a placeholder.
 *
 * WHY. On 2026-12-22 the ORION tree was found carrying 338-byte placeholders at 148 asset paths across four
 * faces, replaced in one bulk commit. Every check we had passed: the names were right, the files were
 * present, the deploy shipped them, and the counts balanced. A placeholder cannot fake its own size, and
 * that was the only thing that caught it - so size against the file's own history is what this checks.
 *
 * WHAT IT SAYS. For every tracked asset under --root: if the file is now under 2 KB and its own history in
 * this repository holds a blob over 20 KB for the same path, it is a placeholder where artwork used to be.
 * Named one by one, with both numbers, because "148 files" is a number nobody can act on and
 * "assets/face-mac/arc-l.svg 826625 -> 338" is a file somebody can open.
 *
 * A real redraw can be small. A declaration in tools/asset-shrink-declared.json (path, reason, date) is how
 * a person says so, and a declaration with no reason is refused: the point is that the shrink was looked at,
 * not that it was silenced.
 *
 *   node tools/check-asset-shrink.mjs --root lucid-web
 *   node tools/check-asset-shrink.mjs --root . --json
 *   node tools/check-asset-shrink.mjs --fixtures        # prove the check can fail
 *
 * EXIT. 0 nothing to report, 1 a placeholder found, 3 nothing was measured (no git, no tracked asset under
 * the root) - a check that walked nothing is not a pass.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';

const SMALL = 2048;        // under this now
const WAS_BIG = 20480;     // and over this at some point in its own history
const ASSET = /\.(png|jpe?g|gif|webp|avif|heic|ico|icns|svg|woff2?|ttf|otf|mp4|webm|mov|pdf)$/i;

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const ROOT = resolve(opt('root', '.'));
const DECLARED = resolve(opt('declared', join(dirname(new URL(import.meta.url).pathname), 'asset-shrink-declared.json')));
const JSON_OUT = has('json');

function git(args, cwd) {
  return execFileSync('git', args, { cwd, maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function fixtures() {
  const td = mkdtempSync(join(tmpdir(), 'shrink-'));
  const run = (a) => execFileSync('git', a, { cwd: td, stdio: 'ignore' });
  run(['init', '-q']); run(['config', 'user.email', 't@t']); run(['config', 'user.name', 't']);
  mkdirSync(join(td, 'assets'));
  const big = Buffer.alloc(30000, 1); const small = Buffer.alloc(338, 2);
  writeFileSync(join(td, 'assets', 'real.png'), big);
  writeFileSync(join(td, 'assets', 'redrawn.png'), big);
  run(['add', '-A']); run(['commit', '-qm', 'artwork']);
  writeFileSync(join(td, 'assets', 'real.png'), small);
  writeFileSync(join(td, 'assets', 'redrawn.png'), small);
  writeFileSync(join(td, 'assets', 'new-small.svg'), Buffer.alloc(200, 3));
  run(['add', '-A']); run(['commit', '-qm', 'replace']);
  writeFileSync(join(td, 'declared.json'), JSON.stringify([
    { path: 'assets/redrawn.png', reason: 'redrawn as a flat mark on purpose', date: '2026-12-22' },
    { path: 'assets/real.png', reason: '', date: '2026-12-22' },
  ]));
  const found = scan(td, join(td, 'declared.json'), td.split('/').pop());
  let ok = true;
  const check = (name, got, want) => {
    const pass = JSON.stringify(got) === JSON.stringify(want);
    if (!pass) { ok = false; console.log('FAIL ' + name + ': got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)); }
    else console.log('ok   ' + name);
  };
  check('a shrunk file is found', found.findings.map((f) => f.path).sort(), ['assets/real.png']);
  check('a declared shrink with a reason is exempt', found.declared, ['assets/redrawn.png']);
  check('a declaration with no reason is refused', found.badDeclarations.map((d) => d.path), ['assets/real.png']);
  check('a small file that was always small is clean', found.findings.concat(found.declared).some((f) => String(f).includes('new-small')), false);
  return ok ? 0 : 1;
}

function scan(root, declaredPath, rootLabel) {
  const declared = new Map();
  const badDeclarations = [];
  if (existsSync(declaredPath)) {
    let rows = [];
    try { rows = JSON.parse(readFileSync(declaredPath, 'utf8')); } catch (e) { throw new Error('cannot read ' + declaredPath + ': ' + e.message); }
    for (const r of rows) {
      if (!r.path) continue;
      // A declaration can name the tree it is about. Without that, one product's exemption would silence
      // the same relative path in another product's tree, which is how a shared file name hides a real one.
      if (r.root && rootLabel && r.root !== rootLabel) continue;
      if (!r.reason || !String(r.reason).trim()) { badDeclarations.push({ path: r.path, why: 'declared with no reason' }); continue; }
      declared.set(r.path, r);
    }
  }
  // A shallow clone has no history, so every file's "was" is its "now" and the check passes by construction.
  // That is the one failure this instrument must not have: it would report a tree full of placeholders as
  // clean. Measured 2026-12-22 - three repositories cloned with --depth 1 came back clean and meant nothing.
  try {
    if (git(['rev-parse', '--is-shallow-repository'], root).trim() === 'true') {
      return { root, findings: [], declared: [], badDeclarations, checked: 0,
               couldNotRun: 'the clone at ' + root + ' is shallow, so a file has no history to be compared '
                 + 'against and every placeholder would read as clean; clone with --filter=blob:none instead of --depth 1' };
    }
  } catch (e) { /* an older git has no --is-shallow-repository; the history check below still runs */ }
  let files;
  try {
    files = git(['ls-files', '-z'], root).split('\0').filter(Boolean);
  } catch (e) {
    return { root, findings: [], declared: [], badDeclarations, couldNotRun: 'not a git repository: ' + e.message };
  }
  const assets = files.filter((f) => ASSET.test(f));
  const findings = [];
  const exempt = [];
  let checked = 0;
  for (const rel of assets) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    const now = statSync(abs).size;
    if (now >= SMALL) { checked++; continue; }
    // Its own history: every blob this path has ever held in this repository.
    let raw = '';
    try { raw = git(['log', '--all', '--raw', '--format=', '--', rel], root); } catch (e) { raw = ''; }
    const blobs = new Set();
    for (const line of raw.split('\n')) {
      const m = line.match(/^:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) /);
      if (m) { blobs.add(m[1]); blobs.add(m[2]); }
    }
    if (!blobs.size) { checked++; continue; }
    let was = 0;
    const list = [...blobs].join('\n');
    try {
      const out = execFileSync('git', ['cat-file', '--batch-check'], { cwd: root, input: list, encoding: 'utf8' });
      for (const line of out.split('\n')) {
        const parts = line.split(' ');
        if (parts.length >= 3 && parts[2] !== 'missing') was = Math.max(was, Number(parts[2]) || 0);
      }
    } catch (e) { /* a blob it cannot read is not a size it can compare */ }
    checked++;
    if (was > WAS_BIG) {
      if (declared.has(rel)) exempt.push(rel);
      else findings.push({ path: rel, now, was });
    }
  }
  // A declaration that matches nothing is a stale exemption: either the file was fixed and the record was
  // not, or the declaration names a path this tree does not have. Both mean nobody is looking at it.
  const stale = [...declared.keys()].filter((k) => !exempt.includes(k));
  return { root, findings, declared: exempt, badDeclarations, stale, checked };
}

if (has('fixtures')) process.exit(fixtures());

const label = ROOT === resolve('.') ? '.' : ROOT.split('/').pop();
const r = scan(ROOT, DECLARED, label);
if (r.couldNotRun) { console.log('COULD-NOT-RUN: ' + r.couldNotRun); process.exit(3); }
if (!r.checked) { console.log('COULD-NOT-RUN: no tracked asset under ' + ROOT + ', so nothing was measured'); process.exit(3); }
if (JSON_OUT) {
  console.log(JSON.stringify(r, null, 1));
} else {
  for (const f of r.findings) console.log('PLACEHOLDER %s  %d bytes now, %d bytes in its own history', f.path, f.now, f.was);
  for (const d of r.badDeclarations) console.log('REFUSED %s  %s', d.path, d.why);
  for (const k of r.stale || []) console.log('STALE %s  declared, but this tree has no such shrink', k);
  console.log('%s: %d asset(s) checked, %d placeholder(s), %d declared', ROOT, r.checked, r.findings.length, r.declared.length);
}
process.exit(r.findings.length || r.badDeclarations.length || (r.stale || []).length ? 1 : 0);
