#!/usr/bin/env node
// Every file a packaged app asks for, however deep, must be in the package.
//
// A guard that says "a file it needs is not in the package, so none is shown" is a build failure wearing a runtime
// apology: the build refuses the package, and the app does not apologise for it.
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

const TEST_SEGMENT = /(^|[\\/])(test|tests|__tests__)([\\/]|$)/;
const TEST_FILE = /[.](test|spec)[.](c|m)?js$/;

function isTestPath(p) {
  return TEST_SEGMENT.test(p) || TEST_FILE.test(p);
}

export function walk(dir) {
  const entry = path.join(dir, 'main.js');
  if (!fs.existsSync(entry)) return { error: `no main.js in ${dir}, so what the package requires is unknown` };
  const seen = new Set(); const queue = [entry]; const missing = []; let resolved = 0;
  // Every packaged script is a starting point, not only main.js: a module loaded by another module, or by a
  // window (a preload named by a path, not required), is how a file goes missing without main.js ever naming it.
  // Scripts outside node_modules and the packaged web (app/) are all walked.
  const scripts = [];
  (function all(d) {
    for (const n of fs.readdirSync(d)) {
      if (n === 'node_modules' || n === 'app') continue;
      const f = path.join(d, n);
      if (fs.statSync(f).isDirectory()) all(f);
      // A TEST FILE IS NOT A FILE THE APP LOADS. 0.6.0's Linux leg failed here on
      // renderer/workers/lang-fill/test/prover.test.mjs, which requires ../tools/prover.mjs - a test the package
      // was carrying and a require that only exists because the test is in the package. The app never loads it,
      // so walking it turns a test that is not shipped into a "Cannot find module" the app cannot throw.
      // The rule is by path, not by name: a directory called test, tests, __tests__ or a *.test.* / *.spec.*
      // file. Everything else is still walked, and the self-test proves a real missing app module still fails.
      else if (/\.(c|m)?js$/.test(n) && f !== entry && !isTestPath(f)) scripts.push(f);
    }
  })(dir);
  queue.push(...scripts);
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
    /* A file named by path rather than required: path.join(__dirname, 'preload.js') is a requirement, because the
       window cannot load a preload that is not in the package. But a file the app WRITES at that path is not a
       requirement, and counting it as one is a false alarm that would fail every package: measured 2026-12-14,
       ORION 0.5.5's main.js does `writeFileSync(path.join(__dirname, 'app-start.json'), ...)` on first run, the
       package correctly does not carry that file, and the app opens a window without it. So the enclosing calls
       are read backwards from __dirname, and a write or a stat (writeFileSync, appendFileSync, createWriteStream,
       mkdirSync, existsSync, accessSync, statSync, ...) means the file is created or merely probed, not required.
       A read inside try { } is skipped on the same ground as a guarded require. */
    const WRITES = /(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|openSync|mkdirSync|mkdtempSync|rmSync|unlinkSync|existsSync|accessSync|statSync|renameSync|lstatSync|readdirSync)$/;
    const enclosing = (idx) => {
      const names = []; let i = idx, depth = 0;
      for (let n = 0; n < 4; n++) {
        while (i > 0) {
          i--;
          const c = src[i];
          if (c === ')') depth++;
          else if (c === '(') { if (depth === 0) break; depth--; }
        }
        if (i <= 0) break;
        const head = /([A-Za-z_$][\w$.]*)\s*$/.exec(src.slice(Math.max(0, i - 80), i));
        names.push(head ? head[1] : '');
        if (!head) break;
        i = Math.max(0, i - 80) + head.index;   /* continue from the start of the callee name */
      }
      return names;
    };
    for (const m of src.matchAll(/__dirname\s*,\s*['"]([A-Za-z0-9_./-]+\.(?:c?js|mjs|html|json))['"]/g)) {
      if (guardedLine(m.index)) continue;
      const names = enclosing(m.index);
      if (names.some((n) => WRITES.test(n))) continue;
      asked.add('./' + m[1]);
    }
    for (const rel of asked) {
      const base = path.resolve(path.dirname(file), rel);
      const hit = [base, `${base}.js`, `${base}.cjs`, `${base}.mjs`, `${base}.json`, path.join(base, 'index.js')]
        .find((q) => fs.existsSync(q) && fs.statSync(q).isFile());
      if (!hit) { missing.push({ by: path.relative(dir, file), asks: rel }); continue; }
      resolved++;
      if (/\.(c|m)?js$/.test(hit) && !isTestPath(hit)) queue.push(hit);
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
