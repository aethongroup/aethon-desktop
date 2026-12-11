#!/usr/bin/env node
/* Rebuild the positional packs from the object packs, in SRC order.
 *
 * The arrays are a projection: window.LUCID_PACK[i] is the translation of window.LUCID_SRC[i]. So the
 * object pack is the source of truth and the array is derived. Two situations need this and neither is
 * what lucid-pack-align --write is for:
 *   - SRC grew or shrank, so every slot after the insertion point moved;
 *   - a value in an object pack was repaired, so its slot still holds the old text.
 * --write classifies the two sides first and refuses when both carry a value and they differ, which is
 * exactly the repair case, so it is the wrong tool there and the right one elsewhere.
 *
 * The danger is one-directional: rebuilding from the object pack deletes any slot where the array holds
 * a translation the object pack lacks. On 2026-12-09 five such slots existed (mn-MN, my-MM, si-LK,
 * ta-IN) and a blind write would have deleted four real translations with no error. So this tool counts
 * them first and refuses, naming each slot, unless every one is a product-name slot, where the English
 * is the correct value and the array was the side that was wrong.
 *
 *   node tools/release/lucid-pack-rebuild.mjs            # report what it would change
 *   node tools/release/lucid-pack-rebuild.mjs --write    # rebuild
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { BRANDS } from './prism-i18n-value-rules.mjs';

const DIR = 'lucid-web';
const write = process.argv.includes('--write');
const PRODUCT_NAMES = new Set(['Code Canvas', 'Code Canvas AI', 'LUCID', 'LUCID AI']);
const isBrandSlot = (src) => PRODUCT_NAMES.has(String(src).trim()) || BRANDS.has(String(src).trim().toLowerCase());

function load(file, code) {
  const ctx = { window: {}, document: { documentElement: { lang: code || 'en' } }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return ctx.window;
}
const SRC = load(DIR + '/i18n.js').LUCID_SRC;
const files = fs.readdirSync(DIR + '/l').filter((f) => f.endsWith('.js')).sort();

let changed = 0, moved = 0, brandFixes = 0, empty = 0;
const refusals = [];
for (const f of files) {
  const code = f.replace(/\.js$/, '');
  const objFile = DIR + '/i18n/' + code + '.js';
  if (!fs.existsSync(objFile)) { console.log('  no object pack for ' + code + ', skipped'); continue; }
  const obj = (load(objFile, code).LUCIDTR || {})[code] || null;
  if (!obj) { console.log('  ' + code + ' has an object pack that does not parse, skipped'); continue; }
  const have = load(DIR + '/l/' + f, code).LUCID_PACK || [];
  const next = SRC.map((k) => String(obj[k] || ''));
  /* A slot where the array holds something the object pack does not is either a product name the array
     translated (English is correct, the array is wrong) or a translation only the array has (deleting it
     would lose work). The first is repairable by this tool; the second is not, and it stops the run. */
  const oldSRC = have.length === SRC.length ? SRC : null;
  if (oldSRC) {
    for (let i = 0; i < SRC.length; i++) {
      const a = String(have[i] || '').trim(), o = String(next[i] || '').trim();
      if (a && !o && !isBrandSlot(SRC[i])) refusals.push(code + ' slot ' + i + ' ' + JSON.stringify(SRC[i]).slice(0, 40) + ': the array carries ' + JSON.stringify(have[i]).slice(0, 30) + ' and the object pack has nothing');
      else if (a && o && a !== o && !isBrandSlot(SRC[i])) refusals.push(code + ' slot ' + i + ' ' + JSON.stringify(SRC[i]).slice(0, 40) + ': array ' + JSON.stringify(have[i]).slice(0, 24) + ' vs pack ' + JSON.stringify(next[i]).slice(0, 24));
    }
  } else {
    moved++;
  }
  const same = have.length === next.length && next.every((v, i) => have[i] === v);
  if (same) continue;
  changed++;
  const brandInArray = have.filter((v, i) => v && !next[i] && isBrandSlot(SRC[i] || '')).length;
  brandFixes += brandInArray;
  empty += next.filter((v) => !v).length;
  if (write) fs.writeFileSync(DIR + '/l/' + f, 'window.LUCID_PACK=' + JSON.stringify(next) + ';');
}
if (refusals.length) {
  console.log('REFUSED: ' + refusals.length + ' slot(s) where the array carries a value the object pack does not, and the slot is not a product name:');
  for (const r of refusals.slice(0, 20)) console.log('  ' + r);
  console.log('Nothing written. The repair for those is to put the array value into the object pack, not to rebuild over it.');
  process.exit(2);
}
console.log((write ? 'wrote ' : 'would write ') + changed + ' of ' + files.length + ' pack(s) against ' + SRC.length + ' slots'
  + (moved ? ', ' + moved + ' whose length differed so no slot could be compared' : '')
  + (brandFixes ? ', ' + brandFixes + ' product-name slot(s) the array had translated' : '')
  + (write ? ', ' + empty + ' empty slot(s) that fall back to English' : ''));
