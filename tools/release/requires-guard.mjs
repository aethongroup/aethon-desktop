#!/usr/bin/env node
/* requires-guard.mjs - every file a packaged main.js loads by path must exist inside the package.
 *
 * Why this exists: PRISM's 1.0.56 payload shipped with no preload.js while main.js set
 * webPreferences.preload to a path inside the package. The window lost its title bar, and with it
 * minimise, maximise and close, and the updater bridge was never exposed - on every platform, for
 * every build of that payload. Nothing compared the paths main.js loads against what was packaged.
 * A grep of the source tree is not evidence: the package is.
 *
 * Usage
 *   node requires-guard.mjs --main <packaged main.js> [--root <dir the paths are relative to>]
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const mainPath = arg('main');
if (!mainPath) { console.error('usage: requires-guard.mjs --main <main.js> [--root <dir>]'); process.exit(2); }
const root = arg('root') || dirname(mainPath);
if (!existsSync(mainPath)) { console.error('FAIL main.js not found: ' + mainPath); process.exit(2); }

const src = readFileSync(mainPath, 'utf8');
const wanted = new Set();
const add = p => { if (p && !p.startsWith('node_modules') && !p.startsWith('/') && !p.includes('${')) wanted.add(p); };
for (const m of src.matchAll(/require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g)) add(m[1]);
for (const m of src.matchAll(/path\.join\(\s*__dirname\s*,\s*['"]([^'"]+)['"]/g)) add(m[1]);
for (const m of src.matchAll(/__dirname\s*,\s*['"]([\w./-]+\.(?:js|cjs|mjs|json|html|png|ico|icns|svg))['"]/g)) add(m[1]);

function resolve(p) {
  const candidates = [p, p + '.js', p + '.cjs', p + '.mjs', p + '.json', join(p, 'index.js')];
  for (const c of candidates) if (existsSync(join(root, c))) return c;
  return null;
}

let bad = 0;
const list = [...wanted].sort();
for (const p of list) {
  const got = resolve(p);
  if (got) console.log('ok   ' + p + (got === p ? '' : ' -> ' + got));
  else { console.error('FAIL ' + p + ' is loaded by main.js but is not in the package'); bad++; }
}
console.log(`requires-guard: ${list.length - bad}/${list.length} paths present under ${root}`);
process.exit(bad ? 1 : 0);
