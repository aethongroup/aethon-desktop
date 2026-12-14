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

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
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
