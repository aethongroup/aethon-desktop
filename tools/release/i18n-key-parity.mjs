#!/usr/bin/env node
/* Every string the interface asks for must have a slot and a pack entry.

   Why this exists, and the night's lesson in its purest form: filling the object packs would have turned
   the gate green while nothing on screen changed, because t() resolves through a positional tree that never
   carried the key. A gate that measures the file instead of the surface. On 2026-12-10 the union bundle added
   22 strings and nothing failed. They were not in
   i18n-src.json's packs and not in window.LUCID_SRC either, so no language could ever have translated
   them: the release gate found the packs short a night later, and the positional tree had no slot for
   them at all. Two lists can drift from each other and from the packs in three directions, and this
   checks all three on every commit that touches either:

     1. a declared key (i18n-src.json) that a pack does not carry        -> that language shows English
     2. a slot (window.LUCID_SRC) that the declared list does not carry   -> no pack can ever hold it
     3. a slot that no pack carries                                       -> the interface asks, nothing answers

   It is deliberately this narrow: the wider pack gate is red on packs that predate it for reasons that
   belong to other lanes, and a check that ships red is a check nobody reads. This one is green the day
   the packs carry every key, and it goes red on the 23rd key in the same commit that adds it.

     node tools/release/i18n-key-parity.mjs
     node tools/release/i18n-key-parity.mjs --web lucid-web
     node tools/release/i18n-key-parity.mjs --fault     # plant a missing key and prove the check fails
*/
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const dir = path.join(WEB, 'i18n');

function loadPack(code) {
  const t = fs.readFileSync(path.join(dir, code + '.js'), 'utf8');
  const m = t.indexOf('window.LUCIDTR[');
  if (m < 0) return null;
  let i = t.indexOf('=', m); i = t.indexOf('{', i);
  let d = 0, j = i;
  while (j < t.length) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) break; } j++; }
  try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
}
const declared = JSON.parse(fs.readFileSync(path.join(WEB, 'i18n-src.json'), 'utf8')).keys;
const ij = fs.readFileSync(path.join(WEB, 'i18n.js'), 'utf8');
const m = ij.match(/window\.LUCID_SRC\s*=\s*(\[[\s\S]*?\]);/);
const SRC = m ? JSON.parse(m[1]) : [];
const codes = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3))
  .filter((c) => c !== 'en' && fs.readFileSync(path.join(dir, c + '.js'), 'utf8').includes('window.LUCIDTR[')).sort();

const fails = [];
const declaredSet = new Set(declared), srcSet = new Set(SRC);
for (const k of SRC) if (!declaredSet.has(k)) fails.push('slot with no declared key: ' + JSON.stringify(k).slice(0, 90) + ' - no pack can ever hold it, because packs are generated from i18n-src.json');
if (argv.includes('--fault')) declared.push('A key nothing carries, planted to prove the check goes red');
let checked = 0, shortPacks = 0;
for (const code of codes) {
  const pack = loadPack(code);
  if (!pack) { fails.push(code + ': pack does not parse'); continue; }
  checked++;
  const missing = declared.filter((k) => !(k in pack));
  const noSlot = SRC.filter((k) => !(k in pack));
  if (missing.length || noSlot.length) {
    shortPacks++;
    const all = [...new Set([...missing, ...noSlot])];
    fails.push(code + ': ' + all.length + ' key(s) missing from this pack, e.g. ' + JSON.stringify(all[0]).slice(0, 90));
  }
}
/* A green has to name its coverage, or "0 problems" and "0 packs checked" read the same. */
console.log('asked ' + declared.length + ' declared key(s) and ' + SRC.length + ' slot(s) of ' + checked + ' pack(s) in ' + dir);
if (!checked) { console.log('FAIL: no pack was checked, so a green here would mean nothing'); process.exit(2); }
if (fails.length) {
  for (const f of fails.slice(0, 40)) console.log('FAIL ' + f);
  if (fails.length > 40) console.log('... and ' + (fails.length - 40) + ' more');
  console.log('FAIL: ' + fails.length + ' problem(s); ' + shortPacks + ' pack(s) short');
  process.exit(1);
}
console.log('ok: every declared key and every slot is carried by all ' + checked + ' packs');
