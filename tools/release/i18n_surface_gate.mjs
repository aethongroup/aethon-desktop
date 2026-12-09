#!/usr/bin/env node
/* One number per surface, and a build that fails when a shipped language loses a key.
 *
 * The web page and a shell's own string table are different surfaces with different language lists, so a
 * single coverage figure is the web's figure and says nothing about the dialogs the shell draws itself.
 * This gate reads each Android project's default table and every values-<locale> table beside it, and fails
 * when a key exists in the default and is missing from a shipped locale with no recorded exception.
 *
 * A recorded exception is a deliberate absence with a reason, in i18n-surface-exceptions.json. A missing
 * key with no exception is a hole a user can hit, and the build must not ship it.
 *
 * Run: node tools/release/i18n_surface_gate.mjs [project dirs...]
 */
import fs from 'node:fs';
import path from 'node:path';

const roots = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync('.').filter((d) => /-android-src$/.test(d));
const EXC = 'tools/release/i18n-surface-exceptions.json';
let exceptions = {};
if (fs.existsSync(EXC)) exceptions = JSON.parse(fs.readFileSync(EXC, 'utf8'));
else console.log(`note: no exceptions file at ${EXC}, so this gate excuses nothing - the file is absent, which is not the same as empty`);
const keysOf = (file) => new Set([...fs.readFileSync(file, 'utf8').matchAll(/<string\s+name="([^"]+)"/g)].map((m) => m[1]));

let failed = 0;
for (const root of roots) {
  const res = path.join(root, 'app/src/main/res');
  const def = path.join(res, 'values/strings.xml');
  if (!fs.existsSync(def)) { console.log(`${root}: no shell string table, nothing to audit on this surface`); continue; }
  const base = keysOf(def);
  const locales = fs.readdirSync(res).filter((d) => /^values-/.test(d) && fs.existsSync(path.join(res, d, 'strings.xml')));
  console.log(`${root}: default table ${base.size} keys, shipped locales ${locales.length ? locales.map((d) => d.replace('values-', '')).join(', ') : 'none'}`);
  for (const d of locales) {
    const loc = d.replace('values-', '');
    const have = keysOf(path.join(res, d, 'strings.xml'));
    const missing = [...base].filter((k) => !have.has(k));
    const extra = [...have].filter((k) => !base.has(k));
    const excused = missing.filter((k) => (exceptions[`${root}:${loc}`] || {})[k]);
    const holes = missing.filter((k) => !excused.includes(k));
    for (const k of excused) console.log(`  ${loc}: ${k} missing, recorded exception - ${exceptions[`${root}:${loc}`][k]}`);
    if (extra.length) console.log(`  ${loc}: ${extra.length} key(s) the default does not have: ${extra.join(', ')}`);
    if (holes.length) { failed++; console.error(`  FAIL ${loc}: ${holes.length} key(s) missing with no exception: ${holes.join(', ')}`); }
    else console.log(`  ${loc}: ${base.size - missing.length}/${base.size} keys present`);
  }
}
process.exit(failed ? 1 : 0);
