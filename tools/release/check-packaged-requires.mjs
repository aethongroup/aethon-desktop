#!/usr/bin/env node
// Every file a packaged app asks for, however deep, must be in the package.
//
// CORTEX 5.87.3 shipped for Windows and Linux with updater.cjs requiring ./updatelog.cjs while
// package.json build.files did not list it. Both artifacts started and died on
// "Cannot find module './updatelog.cjs'". The source tree had the file, every build step passed, the
// publish gate passed, and the feed handed the file out. The older check (tools/desktop/shell/
// check-package-requires.mjs) reads main.js only, one level deep; the miss was in a file main.js loads.
//
// This walks from main.js through every relative require of every file it reaches, inside the UNPACKED
// artifact (AppImage squashfs-root/resources/app, or an installer's resources/app), not the source tree.
//
// Usage: check-packaged-requires.mjs <app dir>
//   0  every relative require reached from main.js resolves inside the package, and at least one was followed
//   1  something is missing; each is named with the file that asks for it
//   3  no main.js, so nothing was checked
// A pass requires the positive as well: it prints how many files it walked and how many requires it
// resolved, and exits 1 if it resolved none (a check that followed nothing has not checked anything).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function walk(dir) {
  const entry = path.join(dir, 'main.js');
  if (!fs.existsSync(entry)) return { error: `no main.js in ${dir}, so what the package requires is unknown` };
  const seen = new Set(); const queue = [entry]; const missing = []; let resolved = 0;
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    // Comments are not code: updatelog.cjs carries a usage example, require('../../tools/...'), in its header,
    // and reading it as a require reported a file the app never loads. Block comments and whole-line // comments
    // are removed before the scan; a require on a code line is still read.
    const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    const asked = new Set();
    // A require wrapped in try { ... } catch on its own line cannot stop the app: PRISM's main.js loads its
    // drive-chain self-test that way, from a file that is deliberately not in the package. It is not counted
    // as a requirement and not followed.
    const guardedLine = (idx) => { const ls = src.lastIndexOf('\n', idx) + 1; return /\btry\s*\{/.test(src.slice(ls, idx)); };
    for (const m of src.matchAll(/require\(\s*['"](\.[^'"]*)['"]\s*\)/g)) { if (!guardedLine(m.index)) asked.add(m[1]); }
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]*)['"]/g)) asked.add(m[1]);
    for (const rel of asked) {
      const base = path.resolve(path.dirname(file), rel);
      const hit = [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`, path.join(base, 'index.js')]
        .find((q) => fs.existsSync(q) && fs.statSync(q).isFile());
      if (!hit) { missing.push({ by: path.relative(dir, file), asks: rel }); continue; }
      resolved++;
      if (/\.(c|m)?js$/.test(hit)) queue.push(hit);
    }
  }
  return { files: seen.size, resolved, missing };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.log('usage: check-packaged-requires.mjs <app dir>'); process.exit(2); }
  const r = walk(dir);
  if (r.error) { console.log(`COULD-NOT-RUN: ${r.error}`); process.exit(3); }
  for (const m of r.missing) console.log(`MISSING: ${m.by} requires ${m.asks}, and the package does not carry it`);
  if (r.missing.length) { console.log(`FAIL: ${r.missing.length} file(s) the app loads are not in the package; the app would throw "Cannot find module" when it loads that file (at module load a crash on start, inside a start-up callback a feature that never starts)`); process.exit(1); }
  if (r.resolved === 0) { console.log('FAIL: no relative require was followed, so nothing was checked'); process.exit(1); }
  console.log(`PASS: walked ${r.files} file(s) from main.js, ${r.resolved} relative require(s) resolved inside the package`);
}
