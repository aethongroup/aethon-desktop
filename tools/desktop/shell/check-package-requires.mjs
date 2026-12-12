#!/usr/bin/env node
// Every module a packaged main.js asks for must be in the package beside it.
//
// Run 48985118521 built both FORGE dmgs, passed the read-back, the pack count and the Arabic comparison,
// then died opening the app: "Cannot find module './updatelog.cjs'". forge-desk-src/main.js required the
// shared updater log and the mac lane never copied it, while the Windows/Linux lane had since debabf2738.
// The open-and-stay-open check caught it one step before a release. This is the check that would have
// caught it where the file was supposed to arrive, and it names the lane: "updatelog.cjs missing" sends a
// person to the module's author, "the mac lane does not copy it" sends them where the fix goes.
//
// Usage: check-package-requires.mjs <package-dir> [--lane <name>]
//   0  every relative require/import in main.js resolves inside the package
//   1  something is missing; each missing path is named with the lane that should have copied it
//   3  there is no main.js to read, so nothing was checked
import fs from 'node:fs';
import path from 'node:path';

import os from 'node:os';

const args = process.argv.slice(2);

// The predicate, in one place, so the selftest exercises the same code the lanes run.
function checkDir(dir) {
  const main = path.join(dir, 'main.js');
  if (!fs.existsSync(main)) return { error: `cannot check: no main.js in ${dir}, so what the package requires is unknown` };
  const src = fs.readFileSync(main, 'utf8');
  const asked = new Set();
  for (const m of src.matchAll(/require\(\s*['"](\.[^'"]*)['"]\s*\)/g)) asked.add(m[1]);
  for (const m of src.matchAll(/from\s+['"](\.[^'"]*)['"]/g)) asked.add(m[1]);
  for (const m of src.matchAll(/import\(\s*['"](\.[^'"]*)['"]\s*\)/g)) asked.add(m[1]);
  const missing = [];
  for (const rel of asked) {
    const base = path.resolve(dir, rel);
    const hit = [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`, path.join(base, 'index.js')]
      .find((q) => fs.existsSync(q));
    if (!hit) missing.push(rel);
  }
  return { asked, missing };
}

// A check that cannot be shown to fail is not a check. Two fixtures: the file beside main.js, and the
// same main.js without it - the second one is the defect that shipped in LUCID and nearly in FORGE.
if (args.includes('--selftest')) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pkgreq-'));
  const good = path.join(base, 'good'), bad = path.join(base, 'bad');
  for (const d of [good, bad]) fs.mkdirSync(d, { recursive: true });
  const src = "const { createUpdateLog } = require('./updatelog.cjs');\n";
  fs.writeFileSync(path.join(good, 'main.js'), src); fs.writeFileSync(path.join(good, 'updatelog.cjs'), '');
  fs.writeFileSync(path.join(bad, 'main.js'), src);
  const g = checkDir(good), b = checkDir(bad);
  const problems = [];
  if (!g.asked || g.missing.length !== 0) problems.push('a package carrying the file was not accepted');
  if (!b.asked || b.missing.length !== 1 || b.missing[0] !== './updatelog.cjs') problems.push('a package missing the file was not caught, or the wrong path was named');
  if (problems.length) { for (const p of problems) console.log('FAIL: ' + p); process.exit(1); }
  console.log('PASS: the check accepts a package that carries the file and fails one that does not, naming ./updatelog.cjs');
  process.exit(0);
}

const dir = args.find((a) => !a.startsWith('--'));
const laneIdx = args.indexOf('--lane');
const lane = laneIdx >= 0 ? (args[laneIdx + 1] || '') : '';
if (!dir) { console.log('usage: check-package-requires.mjs <package-dir> [--lane <name>]'); process.exit(3); }

const r = checkDir(dir);
if (r.error) { console.log(r.error); process.exit(3); }
const { asked, missing } = r;

if (missing.length === 0) {
  console.log(`package ${dir}: every relative require in main.js resolves (${asked.size} checked${lane ? `, lane ${lane}` : ''})`);
  process.exit(0);
}
for (const rel of missing) {
  const who = BRINGER[path.basename(rel)];
  const where = who ? `this lane does not copy ${who}` : 'and no lane is listed as bringing it';
  console.log(`FAIL: main.js requires ${rel}, which is not in the package${lane ? ` (lane ${lane})` : ''} - ${where}`);
}
process.exit(1);
