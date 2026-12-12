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

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const laneIdx = args.indexOf('--lane');
const lane = laneIdx >= 0 ? (args[laneIdx + 1] || '') : '';
if (!dir) { console.log('usage: check-package-requires.mjs <package-dir> [--lane <name>]'); process.exit(3); }

const main = path.join(dir, 'main.js');
if (!fs.existsSync(main)) {
  console.log(`cannot check: no main.js in ${dir}, so what the package requires is unknown`);
  process.exit(3);
}

// Which lane brings which shared module. A module not listed here is still checked; it just cannot name a
// lane, and says that instead of guessing one.
const BRINGER = {
  'updatelog.cjs': 'the shared updater log at tools/desktop/shell/updatelog.cjs, which every shell lane must copy beside main.js (forge-desktop2, forge-mac-1017, prism-build-desktop, prism-build-mac, cortex-desk-584, ident-desktop-release)',
};

const src = fs.readFileSync(main, 'utf8');
const asked = new Set();
for (const m of src.matchAll(/require\(\s*['"](\.[^'"]*)['"]\s*\)/g)) asked.add(m[1]);
for (const m of src.matchAll(/from\s+['"](\.[^'"]*)['"]/g)) asked.add(m[1]);
for (const m of src.matchAll(/import\(\s*['"](\.[^'"]*)['"]\s*\)/g)) asked.add(m[1]);

const missing = [];
for (const rel of asked) {
  const base = path.resolve(dir, rel);
  const hit = [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`, path.join(base, 'index.js')]
    .find((p) => fs.existsSync(p));
  if (!hit) missing.push(rel);
}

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
