#!/usr/bin/env node
/* Every module a desktop main process requires at startup must load without a global.
 *
 * Measured 2026-12-14: cortex/desk-src/updater.cjs read a bare `app` at module scope, so requiring it threw
 * ReferenceError inside whenReady. main.js has no try/catch there, so the rest of that callback never ran: the
 * IPC handlers were never registered, the About card's Check button could only fail, and the app looked fine
 * because the window is created before that point. "The app opens" had been standing in for "the updater works".
 *
 * This requires each module the way its own main.js does - the electron module stubbed, and nothing else on the
 * global object - and fails when one throws. A module may require electron itself; that is fine, the stub
 * answers it. What it may not do is read an identifier nothing in its own file defines.
 *
 * Usage: node tools/release/check-shell-modules-load.mjs [--verbose]
 * Exit: 0 every module loaded, 1 one did not, 3 nothing could be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const here = path.dirname(fileURLToPath(import.meta.url));
/* --root lets the self-test point this at a tree it built for one case. Without it the check only ever sees
   the checkout it lives in, which is why none of its refusals had a case behind them. */
const rootArg = process.argv.indexOf('--root');
const root = rootArg > -1 && process.argv[rootArg + 1] ? path.resolve(process.argv[rootArg + 1]) : path.resolve(here, '..', '..');
const verbose = process.argv.includes('--verbose');

/* Electron, stubbed the way a running shell would provide it, and nothing else. */
const stub = {
  app: { isPackaged: true, getVersion: () => '0.0.0', getPath: () => '/tmp', on: () => {}, whenReady: () => Promise.resolve(), quit: () => {} },
  shell: { openPath: () => '' },
  ipcMain: { handle: () => {} },
  ipcRenderer: { invoke: () => Promise.resolve(), on: () => {} },
  BrowserWindow: class { static getAllWindows() { return []; } },
  BaseWindow: class { static getAllWindows() { return []; } },
  dialog: { showMessageBox: () => Promise.resolve({ response: 0 }) },
  session: { defaultSession: {} },
  Menu: { setApplicationMenu: () => {} },
  contextBridge: { exposeInMainWorld: () => {} },
};
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? stub : load.call(this, request, ...rest); };

/* Every desktop main process in this checkout. */
function mains() {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 4) return;
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p, depth + 1); continue; }
      if (e.name === 'main.js' && /(^|\/)(desk-src|shell)\//.test(p.split(path.sep).join('/'))) out.push(p);
    }
  };
  walk(root, 0);
  return out.sort();
}

/* The local modules a main process requires at the top level of the file - the ones that run before anything
   the app does, and the ones an unguarded throw takes down with it. */
function topLevelLocalRequires(mainPath) {
  /* Every local require, at any indentation. The first version of this only read requires at column 0 and so
     missed the one that mattered: cortex/desk-src/main.js requires ./updater.cjs inside whenReady, indented,
     which is exactly where an unguarded throw takes the rest of the callback with it. A require inside a try is
     reported separately rather than counted as a failure, because that one is guarded on purpose. */
  const src = fs.readFileSync(mainPath, 'utf8');
  const lines = src.split('\n');
  const out = [];
  const seen = new Set();
  lines.forEach((line, i) => {
    const re = /require\((['"])(\.\/[^'"]+)\1\)/g;
    let m;
    while ((m = re.exec(line))) {
      const target = path.resolve(path.dirname(mainPath), m[2]);
      const file = [target, target + '.js', target + '.cjs', path.join(target, 'index.js')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      if (!file || seen.has(file)) continue;
      seen.add(file);
      const guarded = lines.slice(Math.max(0, i - 4), i + 1).some((l) => /try\s*\{/.test(l));
      out.push({ file, guarded });
    }
  });
  return out;
}

/* --- the cases ------------------------------------------------------------------------------------------
   Every refusal this file can raise is built here: a tree whose module reads an identifier nothing defines
   (the defect that cost the update card its Check button), a tree whose modules only require electron, a tree
   whose require sits inside a try, a tree with no desktop main.js, and a tree whose main.js requires nothing
   local. Each case runs this same file as a child process against the tree it made, so what is proved is the
   check's own verdict and not a copy of its logic. */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const cases = [];
  const st_ok = (name, ok, detail) => {
    cases.push(ok);
    console.log((ok ? 'ok   ' : 'not ok ') + name + (detail ? ' - ' + detail : ''));
  };
  const tree = (files) => {
    const dir = mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'csh-'));
    for (const [rel, body] of Object.entries(files)) {
      const f = path.join(dir, rel);
      mkdirSync(path.dirname(f), { recursive: true });
      writeFileSync(f, body);
    }
    return dir;
  };
  const run = (dir) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--root', dir], { encoding: 'utf8' });
  const made = [];
  try {
    // A module that reads a global nothing gives it: refused, by name, and the exit says it did not load.
    // The reference is at module scope on purpose: a closure that reads the global only throws when it is
    // called, which is how the real defect survived - the module loaded, and the handler it was meant to
    // register never existed. A fixture that read the global lazily would pass this check and prove nothing.
    const bad = tree({ 'cortex/desk-src/main.js': "const { app } = require('electron');\napp.whenReady().then(() => { require('./updater.cjs'); });\n", 'cortex/desk-src/updater.cjs': "module.exports = { v: app.getVersion() };\n" });
    made.push(bad);
    let r = run(bad);
    st_ok('a module reading a global it is never given does not load', r.status === 1 && /does not load/.test(r.stdout) && /updater\.cjs/.test(r.stdout), 'exit ' + r.status + ', ' + (r.stdout.trim().split('\n').pop() || ''));
    st_ok('and the run says how many modules threw on load', /module\(s\) threw on load/.test(r.stdout), (r.stdout.match(/FAILED:.*/) || [''])[0]);

    // The same tree with the global defined by electron: every module loads, so the check is not red on any module.
    const good = tree({ 'cortex/desk-src/main.js': "const { app } = require('electron');\napp.whenReady().then(() => { require('./updater.cjs'); });\n", 'cortex/desk-src/updater.cjs': "const { app } = require('electron');\nmodule.exports = { log: () => app.getVersion() };\n" });
    made.push(good);
    r = run(good);
    st_ok('a module that requires electron itself loads', r.status === 0 && /every top-level module loaded: 1/.test(r.stdout), 'exit ' + r.status + ', ' + (r.stdout.trim().split('\n').pop() || ''));

    // A require inside a try is guarded on purpose: reported, and not counted as a failure.
    // The unguarded require sits more than four lines past the try: the check reads a require inside a try as
    // deliberate only within a short window, so a fixture that put them adjacent would make both guarded and
    // leave nothing measured - which is how this case read exit 3 on its first run.
    const guarded = tree({ 'cortex/desk-src/main.js': "const { app } = require('electron');\napp.whenReady().then(() => {\n  try {\n    require('./optional.cjs');\n  } catch {}\n  const a = 1;\n  const b = 2;\n  const c = 3;\n  const d = 4;\n  require('./updater.cjs');\n});\n", 'cortex/desk-src/optional.cjs': "module.exports = { x: app.getVersion() };\n", 'cortex/desk-src/updater.cjs': "module.exports = { x: 1 };\n" });
    made.push(guarded);
    r = run(guarded);
    st_ok('a require inside a try is reported as guarded and is not a failure', r.status === 0 && /guarded .*optional\.cjs/.test(r.stdout), 'exit ' + r.status);

    // Nothing to look at is not a pass: a checkout with no desktop main.js cannot be measured.
    const empty = tree({ 'README.md': 'no shell here\n' });
    made.push(empty);
    r = run(empty);
    st_ok('a checkout with no desktop main.js cannot be measured', r.status === 3 && /no desktop main\.js was found in this checkout/.test(r.stdout), 'exit ' + r.status);

    // A main process that requires nothing local is also nothing to measure, and must not read as green.
    const noLocal = tree({ 'cortex/desk-src/main.js': "const { app } = require('electron');\napp.whenReady().then(() => {});\n" });
    made.push(noLocal);
    r = run(noLocal);
    st_ok('a main process that requires no local module cannot be measured', r.status === 3 && /requires a local module at the top level/.test(r.stdout), 'exit ' + r.status);
  } finally {
    for (const d of made) { try { rmSync(d, { recursive: true, force: true }); } catch {} }
  }
  const failed = cases.filter((ok) => !ok).length;
  console.log('self-test: ' + (cases.length - failed) + ' of ' + cases.length + ' case(s) passed');
  process.exit(failed ? 1 : 0);
}

const files = mains();
if (!files.length) { console.log('CANNOT MEASURE: no desktop main.js was found in this checkout'); process.exit(3); }
let checked = 0, fails = 0;
for (const main of files) {
  const rel = path.relative(root, main).split(path.sep).join('/');
  const mods = topLevelLocalRequires(main);
  if (verbose) console.log('  ' + rel + ' requires ' + mods.length + ' local module(s) at the top level');
  for (const { file: mod, guarded } of mods) {
    const mrel = path.relative(root, mod).split(path.sep).join('/');
    const require_ = createRequire(mod);
    const cacheKey = require_.resolve(mod);
    delete require_.cache[cacheKey];
    if (guarded) { console.log('  guarded ' + mrel + ' (required inside a try in ' + rel + ', so a throw there is deliberate)'); continue; }
    checked++;
    try {
      require_(mod);
      if (verbose) console.log('  PASS ' + mrel);
    } catch (e) {
      fails++;
      const where = (String((e && e.stack) || '').split('\n')[1] || '').trim();
      console.log('FAIL: ' + mrel + ', required by ' + rel + ', does not load: ' + (e && e.message) + ' ' + where);
    }
  }
}
if (!checked) { console.log('CANNOT MEASURE: no main.js in this checkout requires a local module at the top level'); process.exit(3); }
console.log(fails ? 'FAILED: ' + fails + ' of ' + checked + ' module(s) threw on load' : 'every top-level module loaded: ' + checked + ' across ' + files.length + ' main process(es)');
process.exit(fails ? 1 : 0);
