#!/usr/bin/env node
/* Does every shipped language pack have a source behind it?
 *
 * The CORTEX lane found the hole from one side: a served tree generated its packs from a tracked source, so a
 * pack could exist for a language the source never named, ship, and be covered by no id. This asks the other
 * side of the same question, for every product: the languages the source holds, the packs the tree carries,
 * and the difference - named, with evidence for each pack that has nothing behind it.
 *
 * A pack is "built from nothing" when it has no keys, or when none of its keys appear in any tracked source
 * for that product. A pack whose language is missing from the generator's own list is named separately,
 * because a language the build will not regenerate is a language the next build silently drops.
 *
 *   node tools/release/i18n-generated-packs.mjs [--root DIR]
 *
 * Exit: 0 measured, 3 nothing was read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { eonAndroidPacks } from './eon-tree.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = opt('root', '.');

/* One row per product that ships packs. `langs` is the file the generator reads its language list from, when
 * the product has one; `sources` are every tracked key list the packs could have been built from. */
const PRODUCTS = [
  { name: 'CORTEX site', packs: 'cortex/site-src/public/i18n', ext: '.json', skip: ['index', 'en', 'notice'],
    langs: 'cortex/site-src/scripts/langs.mjs', sources: ['cortex/site-src/public/i18n-src.json', 'cortex/site-src/i18n-src.json'] },
  { name: 'CORTEX desk', packs: 'cortex/desk-src/app/i18n', ext: '.json', skip: ['index', 'en', 'notice'],
    langs: 'cortex/desk-src/app/scripts/langs.mjs', sources: ['cortex/site-src/public/i18n-src.json', 'cortex/site-src/i18n-src.json'] },
  { name: 'PRISM', packs: 'prism/desk-src/app/i18n', ext: '.json', skip: ['index', 'en'], sources: [] },
  { name: 'LUCID', packs: 'lucid-web/i18n', ext: '.js', skip: ['en', 'folder-seeds', 'index', 'notice'],
    sources: ['lucid-web/i18n-src.json'] },
  { name: 'EON web', packs: 'eon-web/i18n', ext: '.js', skip: ['en', 'index', 'notice'], sources: [] },
  { name: 'EON android', packs: eonAndroidPacks(), ext: '.js', skip: ['en', 'index', 'notice'], sources: [] },
  { name: 'SENTRIX', packs: 'sentrix-desk-src/public/i18n', ext: '.json', skip: ['en', 'index', 'notice', 'manual'], sources: [] },
];
const at = (rel) => (ROOT === '.' ? rel : `${ROOT}/${rel}`);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8')); } catch { return null; } };

function languageList(file) {
  if (!file || !fs.existsSync(at(file))) return null;
  const m = /\[([\s\S]*?)\]/.exec(fs.readFileSync(at(file), 'utf8'));
  if (!m) return null;
  const codes = [...m[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((x) => x[1] || x[2]);
  return codes.length ? codes : null;
}
function sourceKeys(files) {
  const out = new Set();
  let read = 0;
  for (const f of files) {
    const d = readJson(f);
    if (!d) continue;
    read++;
    const list = Array.isArray(d) ? d : (Array.isArray(d.keys) ? d.keys : Object.keys(d));
    for (const k of list) out.add(String(k));
  }
  return { keys: out, read };
}
function packKeys(file, ext) {
  const d = readJson(file);
  if (d && typeof d === 'object' && !Array.isArray(d)) return new Set(Object.keys(d));
  if (ext !== '.js') return new Set();
  /* A .js pack is a window table; the keys are the quoted pairs, read the same way the fillers read them. */
  const src = fs.readFileSync(at(file), 'utf8');
  return new Set([...src.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*"/g)].map((m) => JSON.parse('"' + m[1] + '"')));
}

let measured = 0;
for (const p of PRODUCTS) {
  if (!fs.existsSync(at(p.packs))) { console.log(`${p.name}: no pack directory at ${p.packs}`); continue; }
  const packs = fs.readdirSync(at(p.packs)).filter((f) => f.endsWith(p.ext) && !p.skip.includes(f.slice(0, -p.ext.length)));
  if (!packs.length) { console.log(`${p.name}: no pack read in ${p.packs}`); continue; }
  const S = sourceKeys(p.sources);
  const L = languageList(p.langs);
  measured++;
  const codes = packs.map((f) => f.slice(0, -p.ext.length));
  const outside = L ? codes.filter((c) => !L.includes(c)) : [];
  const missing = L ? L.filter((c) => c !== 'en' && !codes.includes(c)) : [];
  const nothing = [], thin = [];
  /* Keys that exist in the packs and in no tracked source. This is the question behind the question: a pack
     can be complete and still carry strings the source has never heard of, and the next regeneration from the
     source deletes them. Measured on the union of every source file, so a second tracked list counts. */
  const orphans = new Set();
  for (const f of packs) {
    const ks = packKeys(`${p.packs}/${f}`, p.ext);
    if (!ks.size) { nothing.push(f); continue; }
    if (S.read) for (const k of ks) if (!S.keys.has(k)) orphans.add(k);
    if (S.read && ![...ks].some((k) => S.keys.has(k))) nothing.push(f);
    else if (S.read) { const hit = [...ks].filter((k) => S.keys.has(k)).length; if (hit < S.keys.size * 0.5) thin.push(`${f} ${hit}/${S.keys.size}`); }
  }
  console.log(`${p.name}: ${packs.length} pack(s); source ${S.read ? S.keys.size + ' key(s) in ' + S.read + ' file(s)' : 'not a tracked key list'}; generator language list ${L ? L.length : 'none found'}`);
  if (L) {
    console.log(`  in the generator's list, no pack: ${missing.length ? missing.join(', ') : 'none'}`);
    console.log(`  pack with no entry in the generator's list: ${outside.length ? outside.join(', ') : 'none'}`);
  }
  console.log(`  built from nothing (no keys, or no key in any tracked source): ${nothing.length ? nothing.join(', ') : 'none'}`);
  if (thin.length) console.log(`  carries under half the source's keys: ${thin.slice(0, 8).join(' | ')}${thin.length > 8 ? ` (+${thin.length - 8})` : ''}`);
  if (S.read) console.log(`  key(s) in the packs that no tracked source declares: ${orphans.size}${orphans.size ? ' - e.g. ' + JSON.stringify([...orphans][0]).slice(0, 70) : ''}`);
}
if (!measured) { console.log('COULD-NOT-RUN: no product pack directory was read, so nothing was compared. A skip is not a pass.'); process.exit(3); }
console.log(`\n${measured} product(s) measured. A pack named above with no entry in its generator's list is one the next build regenerates from nothing or drops.`);
process.exit(0);
