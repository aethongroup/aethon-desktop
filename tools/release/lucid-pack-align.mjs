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
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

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
