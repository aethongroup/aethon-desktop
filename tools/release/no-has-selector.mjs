#!/usr/bin/env node
// No :has() in a stylesheet this fleet ships.
//
// Why: a WebView older than Chrome 105 does not merely fail to match a :has() selector, it refuses to
// parse it - "Failed to execute 'querySelector' on 'Document': '#root:has(.window:not(.min))' is not a
// valid selector" - and a stylesheet drops a rule it cannot parse. So every :has() rule is silently dead
// on those devices, with no error anywhere except a console nobody reads. CORTEX proved it on a device on
// 2026-12-15 with two emulators and one APK; EON's eon.css carried eleven, LUCID's styles carried six.
//
// The fix is not "avoid :has() where you remember": the question a :has() rule asks moves into one
// function that writes a class on the container, and the CSS reads the class. This check is what stops
// the next one being written.
//
//   node tools/release/no-has-selector.mjs [--dir DIR ...] [--json]
//   node tools/release/no-has-selector.mjs --self-test
//
// Exit 0 no stylesheet carries :has(), 1 at least one does, 3 nothing was read (no directory, or no
// stylesheet found) - an empty scan is not a clean scan.

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_DIRS = ['eon-web', 'cortex/site-src/public', 'lucid-web', 'ident-web', 'forge-web', 'prism-web'];

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return false; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      walk(p, out);
    } else if (e.name.endsWith('.css')) {
      out.push(p);
    }
  }
  return true;
}

export function scanText(text) {
  // Comments talk about :has() on purpose (this fleet writes down why it avoids it), so they are not
  // findings. A rule inside `@supports selector(:has(*))` is not a finding either: that block cannot apply
  // on an engine that cannot parse the condition, so the guarded rule degrades to the plain rule beside it
  // instead of silently doing nothing. What is a finding is a :has() selector an engine will actually see.
  const nocomment = text.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const findings = [];
  let guard = 0;
  const lines = nocomment.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const opens = (line.match(/{/g) || []).length;
    const closes = (line.match(/}/g) || []).length;
    const opensGuard = /@supports[^{]*:has\s*\(/.test(line);
    const wasGuarded = guard > 0;
    if (opensGuard || wasGuarded) guard = Math.max(0, guard + opens - closes);
    const guardedLine = opensGuard || wasGuarded;
    const n = (line.match(/:has\(/g) || []).length;
    if (n && !guardedLine) findings.push({ line: i + 1, count: n, text: line.trim().slice(0, 120) });
  }
  return findings;
}

export function identity(f) {
  return (f.file + ' ' + String(f.text || '').replace(/\s+/g, ' ').trim().slice(0, 80));
}

export function readDebt(file) {
  if (!file || !fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => l.replace(/\s+/g, ' '));
}

export function scan(dirs) {
  const files = [], unreadable = [];
  for (const d of dirs) if (!walk(d, files)) unreadable.push(d);
  const findings = [];
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch (e) { unreadable.push(f); continue; }
    for (const hit of scanText(text)) findings.push({ file: f, ...hit });
  }
  return { files, findings, unreadable };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'nohas-'));
  let bad = 0;
  const say = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; };

  fs.mkdirSync(path.join(dir, 'with'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'without'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'with', 'a.css'), '.pg:has(.composer){padding:0}\n.ok{color:red}\n');
  fs.writeFileSync(path.join(dir, 'without', 'b.css'), '.pg.has-composer{padding:0}\n.ok{color:red}\n');
  fs.mkdirSync(path.join(dir, 'edges'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'edges', 'c.css'),
    '/* a comment about :has(.window) is not a rule */\n' +
    '@supports selector(:has(*)){ .composer:has(.live){opacity:1} }\n' +
    '.plain:has(.thing){color:red}\n');

  const planted = scan([path.join(dir, 'with')]);
  say(planted.findings.length === 1 && planted.findings[0].line === 1, 'a stylesheet with an unguarded :has() is a finding, at its line');
  const clean = scan([path.join(dir, 'without')]);
  say(clean.findings.length === 0 && clean.files.length === 1, 'a stylesheet without :has() is clean, and the file was read');
  const edges = scan([path.join(dir, 'edges')]);
  say(edges.findings.length === 1 && edges.findings[0].line === 3, 'a comment about :has() and a rule inside @supports selector(:has(*)) are not findings; the unguarded rule on line 3 is');
  const empty = scan([path.join(dir, 'nowhere')]);
  say(empty.unreadable.length === 1 && empty.files.length === 0, 'a directory that cannot be read is reported, not read as clean');

  fs.writeFileSync(path.join(dir, 'debt.txt'), '# a comment\n' + identity(planted.findings[0]) + '\n');
  const debt = readDebt(path.join(dir, 'debt.txt'));
  say(debt.length === 1 && debt[0] === identity(planted.findings[0]), 'a debt row matches the finding it was written from');
  say(clean.findings.every(f => !debt.includes(identity({ file: path.join(dir, 'without', 'b.css'), ...f }))), 'a clean file has no debt row, so the file can only shrink');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? 'self-test FAILED' : 'self-test: an unguarded :has() is found where it is planted, a comment and a @supports guard are not, a clean file is clean, and a directory that cannot be read is not a pass');
  return bad ? 1 : 0;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

const args = process.argv.slice(2);
const dirs = [];
let debtFile = 'tools/ci/no-has-selector-debt.txt';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dirs.push(args[++i]);
  else if (args[i] === '--debt') debtFile = args[++i];
  else if (args[i] === '--no-debt') debtFile = '';
}
const roots = dirs.length ? dirs : DEFAULT_DIRS.filter(d => fs.existsSync(d));

if (!roots.length) {
  console.log('COULD-NOT-RUN: none of the default stylesheet directories exist here (' + DEFAULT_DIRS.join(', ') + '), so nothing was scanned');
  process.exit(3);
}

const { files, findings, unreadable } = scan(roots);
if (!files.length) {
  console.log('COULD-NOT-RUN: ' + roots.join(', ') + ' yielded no .css file, so a clean result would mean nothing was read');
  process.exit(3);
}
const debt = readDebt(debtFile);
console.log('scanned ' + files.length + ' stylesheet(s) under ' + roots.join(', ') + (debtFile ? ', against ' + debtFile : ', with no debt file'));
let bad = 0, owed = 0;
for (const f of findings) {
  const id = identity(f);
  const at = f.file + ':' + f.line + ' carries ' + f.count + ' :has() - ' + f.text;
  if (debt.includes(id)) { owed++; console.log('DEBT: ' + at); }
  else { bad++; console.log('FAIL: ' + at); }
}
for (const d of debt) {
  const still = findings.some(f => identity(f) === d);
  if (!still) { bad++; console.log('FAIL: the debt row is gone from the tree and still in the file, so the file is not shrinking: ' + d); }
}
for (const u of unreadable) console.log('NOTE: ' + u + ' could not be read');
if (bad) {
  console.log('a WebView older than Chrome 105 refuses to parse that selector and drops the whole rule, so every :has() rule is dead there. Move the question into a class on the container and let the CSS read it.');
  process.exit(1);
}
console.log('PASS: no unguarded :has() outside the ' + owed + ' named debt row(s)');
process.exit(0);
