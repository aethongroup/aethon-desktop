#!/usr/bin/env node
/* Write the list of keys this build actually asks for, into the build it publishes.
 *
 * Why it is generated here and not kept by hand: a gate that compares packs to a list has to read the
 * list the app was built from. `i18n-src.json` is a declaration somebody maintains, and it drifted -
 * "More actions" reached the English pack and the bundle without ever reaching the declaration, so the
 * declaration described a product that did not exist. A list that can fall behind the bundle is worse
 * than no list, because a gate reading it reports a completeness the app does not have.
 *
 * So the build scans its own source: every `t('...')` literal, plus the nameKey/descKey pairs that
 * reach the dictionary through a variable rather than a literal. Anything with a ${} in it is skipped -
 * a key assembled at runtime is not a key this can name, and inventing one would put a string in the
 * list that nothing asks for.
 *
 * Output: public/i18n-src.json, a sorted JSON array, served at /i18n-src.json beside the bundle.
 *
 * Usage: node tools/emit-asked-keys.mjs [--src src] [--out public/i18n-src.json] [--check]
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const SRC = opt('src', join(here, '..', 'src'));
const OUT = opt('out', join(here, '..', 'public', 'i18n-src.json'));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const unesc = (v) => v.replace(/\\(['"\\])/g, '$1');
const CALL = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1\s*\)/g;
const PAIR = /\b(?:nameKey|descKey)\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/g;

const keys = new Set();
let files = 0, literalCalls = 0, pairs = 0, skipped = 0;
for (const file of walk(SRC)) {
  files++;
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(CALL)) {
    const key = unesc(m[2]);
    if (!key.trim()) continue;
    if (key.includes('${')) { skipped++; continue; }   // assembled at runtime: not a key we can name
    keys.add(key); literalCalls++;
  }
  for (const m of text.matchAll(PAIR)) {
    const key = unesc(m[2]);
    if (!key.trim() || key.includes('${')) { skipped++; continue; }
    keys.add(key); pairs++;
  }
}

const list = [...keys].sort();
if (argv.includes('--check')) {
  let prev = null;
  try { prev = JSON.parse(readFileSync(OUT, 'utf8')); } catch {}
  if (!prev) { console.error('asked-keys: ' + OUT + ' does not exist, so there is nothing to compare'); process.exit(2); }
  const a = new Set(prev), b = new Set(list);
  const added = list.filter((k) => !a.has(k));
  const gone = prev.filter((k) => !b.has(k));
  if (added.length || gone.length) {
    console.error(`asked-keys: the published list is stale: ${added.length} key(s) asked and not published, ${gone.length} published and no longer asked`);
    for (const k of added.slice(0, 10)) console.error('  + ' + JSON.stringify(k.slice(0, 90)));
    for (const k of gone.slice(0, 10)) console.error('  - ' + JSON.stringify(k.slice(0, 90)));
    process.exit(1);
  }
  console.log(`asked-keys: the published list is current (${list.length} keys)`);
  process.exit(0);
}
writeFileSync(OUT, JSON.stringify(list, null, 1) + '\n');
console.log(`asked-keys: ${list.length} keys from ${files} source files (${literalCalls} t() literals, ${pairs} nameKey/descKey, ${skipped} skipped as runtime-built) -> ${OUT.replace(/^.*public\//, 'public/')}`);
