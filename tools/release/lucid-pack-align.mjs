#!/usr/bin/env node
/* Every positional language pack must line up with window.LUCID_SRC.
 *
 * window.LUCID_PACK[i] is read as the translation of window.LUCID_SRC[i]. When the master list grows
 * and a pack does not grow with it in the same place, every label after the insertion point renders
 * another label's translation: French showed "Connecté :" on the Copy button and "Réessayer" on
 * Delete, and the pack still read a plausible length, so nothing noticed. This compares each pack
 * against the key->value pack it was built from, in SRC order, and fails on any slot that differs.
 *
 *   node tools/release/lucid-pack-align.mjs            # check
 *   node tools/release/lucid-pack-align.mjs --write     # rebuild every pack from its object pack
 *
 * --write IS DESTRUCTIVE WHEN THE TWO SIDES DISAGREE, AND THE DISAGREEMENT IS USUALLY THE
 * TRANSLATION. It rebuilds the positional array FROM the object pack, so any slot where the array
 * carries a real translation and the object pack still carries English comes back as English. On
 * 2026-12-09 four packs were exactly that (mn-MN slot 6, my-MM slot 9, si-LK and ta-IN slot 166) and
 * running --write would have deleted a Mongolian, a Burmese, a Sinhala and a Tamil translation with
 * no error and no diff anyone would read. The repair is the other direction: put the translation into
 * the object pack so both sides agree. Read every slot it reports before you type --write.
 *   node tools/release/lucid-pack-align.mjs --fault     # plant a fault and prove the check fails
 */
/* ONE ENGLISH VALUE APPEARS TWICE, AND THE ARRAY IS STILL CORRECT. DO NOT TIDY IT.
 *
 * LUCID_SRC holds 251 entries but only 250 distinct values: "Removed" sits at slot 131 (a settings status -
 * a key or a code was removed, between "Saved" and "Restored") and again at slot 191 (the file-comparison
 * diff marker, between "Added" and the voice-call line). One English word doing two jobs.
 *
 * It is not a defect. Every pack is 251 slots and every slot carries its own string's translation; measured
 * on 2026-12-13 across all 96 packs, slots 131 and 191 carry the identical translation, so no language
 * renders another string's words. What the duplicate does cost is reachability: lucid-union.js resolves a
 * label with s.indexOf(en), which can only ever find 131, so slot 191 can never be reached by name. That is
 * harmless while the two read the same, and it becomes a silent wrong string the day a translator needs
 * different words for a status and for a diff marker.
 *
 * So do NOT delete one of the two. Deleting shifts every slot after 131 - 59 of them - in all 96 packs, this
 * tool will refuse, and the tempting repair is --write, which rebuilds the packs from the shorter list and
 * silently moves 59 translations in 98 languages in order to tidy an array. If the two ever need different
 * words, give the second one its own English value ("Removed line" for the diff marker) and let the packs
 * follow it.
 */

import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { BRANDS } from './prism-i18n-value-rules.mjs';

/* Product names that must stay as written in every locale: translating one renames the product on that
   person's screen. Kept here rather than inferred, so adding one is a decision somebody makes. */
const PRODUCT_NAMES = new Set(['Code Canvas', 'Code Canvas AI', 'LUCID', 'LUCID AI']);
const isBrandSlot = (src) => PRODUCT_NAMES.has(String(src).trim()) || BRANDS.has(String(src).trim().toLowerCase());

const DIR = 'lucid-web';
const SRC = (() => {
  const ctx = { window: {}, document: { documentElement: { lang: 'en' } }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(DIR + '/i18n.js', 'utf8'), ctx);
  return ctx.window.LUCID_SRC;
})();

const files = fs.readdirSync(DIR + '/l').filter(f => f.endsWith('.js')).sort();
const write = process.argv.includes('--write');
const fault = process.argv.includes('--fault');

function objectPack(code) {
  const p = DIR + '/i18n/' + code + '.js';
  if (!fs.existsSync(p)) return null;
  const ctx = { window: {}, document: { documentElement: { lang: code } }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx);
  return (ctx.window.LUCIDTR && ctx.window.LUCIDTR[code]) || null;
}
function arrayPack(code) {
  const ctx = { window: {}, document: { documentElement: { lang: code } }, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(DIR + '/l/' + code + '.js', 'utf8'), ctx);
  return ctx.window.LUCID_PACK || [];
}

/* Classify every finding before writing anything. A class with no rule stops the run: a finding where
   both sides carry real translations in different languages is not the tool's to resolve with a flag. */
if (write) {
  const findings = [];
  for (const f of files) {
    const code = f.replace(/\.js$/, '');
    const obj = objectPack(code);
    if (!obj) continue;
    const want = SRC.map((k) => obj[k] || '');
    const have = arrayPack(code);
    for (let i = 0; i < SRC.length; i++) {
      if ((have[i] || '') === (want[i] || '')) continue;
      /* a side equal to the source is not a translation: it is the English fallback */
      const src = String(SRC[i]).trim();
      const arrayHasValue = have[i] && have[i] !== SRC[i];
      const objectHasValue = want[i] && want[i] !== SRC[i];
      const cls = isBrandSlot(SRC[i]) ? 'brand name in the source, English is correct'
        : (!arrayHasValue && objectHasValue ? 'array side English or empty, the object pack carries the value'
          : (arrayHasValue && !objectHasValue ? 'object side English or empty, the array carries the value'
            : 'both sides carry a value and they differ'));
      findings.push({ code, slot: i, src: SRC[i], have: have[i], want: want[i], cls });
    }
  }
  const byClass = {};
  for (const x of findings) byClass[x.cls] = (byClass[x.cls] || 0) + 1;
  console.log('findings: ' + findings.length);
  for (const [cls, n] of Object.entries(byClass)) console.log('  ' + n + ' x ' + cls);
  const unruled = findings.filter((x) => x.cls === 'both sides carry a value and they differ');
  if (unruled.length) {
    for (const x of unruled.slice(0, 20)) console.log('  REFUSED ' + x.code + ' slot ' + x.slot + ' ' + JSON.stringify(x.src).slice(0, 40) + ': array ' + JSON.stringify(x.have).slice(0, 30) + ' vs pack ' + JSON.stringify(x.want).slice(0, 30));
    console.log('RED: ' + unruled.length + ' finding(s) where both sides carry a value; nothing written. The repair is to decide which side is right, not to run --write.');
    process.exit(2);
  }
  /* object side empty: the array holds the translation, so it goes into the object pack first */
  for (const x of findings.filter((y) => y.cls === 'object side empty, the array carries the value')) {
    const objFile = DIR + '/i18n/' + x.code + '.js';
    let txt = fs.readFileSync(objFile, 'utf8');
    const q = JSON.stringify(x.src);
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
    if (re.test(txt)) { txt = txt.replace(re, (_m, pre) => pre + JSON.stringify(x.have)); fs.writeFileSync(objFile, txt); }
    else console.log('  note: could not place ' + x.code + ' slot ' + x.slot + ' into its object pack; the array keeps its value');
  }
}

let bad = 0, written = 0, blanks = 0;
for (const f of files) {
  const code = f.replace(/\.js$/, '');
  const obj = objectPack(code);
  if (!obj) { console.log('  no object pack for ' + code + ', skipped'); continue; }
  const want = SRC.map(k => obj[k] || '');
  const have = arrayPack(code);
  const same = have.length === want.length && want.every((v, i) => have[i] === v);
  if (same) continue;
  bad++;
  if (write) {
    fs.writeFileSync(DIR + '/l/' + f, 'window.LUCID_PACK=' + JSON.stringify(want) + ';');
    written++;
  } else {
    const at = want.findIndex((v, i) => have[i] !== v);
    console.log('  ' + code + ': ' + (have.length !== want.length ? 'length ' + have.length + ' vs SRC ' + SRC.length : 'slot ' + at + ' is ' + JSON.stringify(have[at]) + ', should be ' + JSON.stringify(want[at])));
  }
}
blanks = files.reduce((n, f) => n + arrayPack(f.replace(/\.js$/, '')).filter(v => !v).length, 0);

if (write) {
  console.log('wrote ' + written + ' pack(s); ' + files.length + ' checked, ' + blanks + ' empty slot(s) that fall back to English');
  process.exit(0);
}
if (fault) {
  /* Plant a real one-slot shift, run the real check as a child process, then put the file back. A
     check that has never failed is not evidence that it can. */
  const victim = DIR + '/l/fr-FR.js';
  const keep = fs.readFileSync(victim, 'utf8');
  const arr = JSON.parse(keep.replace(/^window\.LUCID_PACK=/, '').replace(/;$/, ''));
  arr.splice(144, 0, 'FAULT');
  fs.writeFileSync(victim, 'window.LUCID_PACK=' + JSON.stringify(arr) + ';');
  let red = false;
  try {
    const r = spawnSync(process.execPath, [process.argv[1]], { encoding: 'utf8' });
    red = r.status === 1 && /RED/.test(r.stdout || '');
    console.log(r.stdout.trim().split('\n').slice(0, 3).join('\n'));
  } finally {
    fs.writeFileSync(victim, keep);
  }
  console.log(red ? 'fault detected: the check can fail' : 'NO FAULT DETECTED: the check cannot fail, do not trust its pass');
  process.exit(red ? 0 : 1);
}
if (bad) {
  console.log('RED: ' + bad + ' of ' + files.length + ' pack(s) do not line up with LUCID_SRC; run with --write');
  process.exit(1);
}
console.log('ok: ' + files.length + ' pack(s) line up with LUCID_SRC (' + SRC.length + ' slots), ' + blanks + ' empty slot(s) fall back to English');
