#!/usr/bin/env node
// The i18n READMEs state, per language, how much of the interface a pack translates. Those are counts
// written beside data that can be counted, so this file counts them again and fails when a README
// disagrees with the packs. Run it after touching a pack or a README.
//
// A cell is translated when the pack carries the key with a non-empty value that differs from the
// English. That is the rule the tables state, and it is the only rule this file applies.
//
// Exit 0 when every row matches the tree, 1 when one does not, 3 when it read nothing to check - a
// check that could not look has not answered.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

// A LUCID pack is a script that assigns window.LUCIDTR[code] = {...}; read it the way the page does.
function lucidPack(code) {
  const window = {};
  new Function('window', readFileSync(join(root, 'lucid-web/i18n/' + code + '.js'), 'utf8'))(window);
  return window.LUCIDTR[code];
}

// A product whose English source is en.json beside the packs, one key per string.
const flat = (dir, readme) => {
  let en = null;
  const load = () => (en = en || json(dir + '/en.json'));
  return {
    readme: readme || dir + '/README.md',
    keys: () => Object.keys(load()),
    english: (k) => load()[k],
    pack: (code) => json(dir + '/' + code + '.json'),
    packPath: (code) => dir + '/' + code + '.json',
  };
};

const PRODUCTS = [
  { name: 'cortex', ...flat('cortex/site-src/public/i18n') },
  { name: 'cortex desk', ...flat('cortex/desk-src/app/i18n') },
  { name: 'prism', ...flat('prism/desk-src/app/i18n', 'prism/desk-src/app/i18n/ar.json.README.md') },
  {
    // SENTRIX keeps its strings one level down, under "strings", and its en.json is the source.
    name: 'sentrix',
    readme: 'sentrix-desk-src/public/i18n/README.md',
    keys: () => Object.keys(json('sentrix-desk-src/public/i18n/en.json').strings),
    english: (k) => json('sentrix-desk-src/public/i18n/en.json').strings[k],
    pack: (code) => json('sentrix-desk-src/public/i18n/' + code + '.json').strings,
    packPath: (code) => 'sentrix-desk-src/public/i18n/' + code + '.json',
  },
  {
    // LUCID's keys are the English strings themselves, and its packs are scripts.
    name: 'lucid',
    readme: 'lucid-web/i18n/README.md',
    keys: () => json('lucid-web/i18n-src.json').keys,
    english: (k) => k,
    pack: lucidPack,
    packPath: (code) => 'lucid-web/i18n/' + code + '.js',
  },
];

// | ku | 1,153 | 1,126 (96.1%) | 27 | 19 |
const ROW = /^\|\s*([A-Za-z-]+)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*$/;
const num = (s) => Number(String(s).replace(/,/g, '').trim());
const counted = (s) => num(String(s).split('(')[0]);
const share = (s) => { const m = /\(([\d.]+)%\)/.exec(String(s)); return m ? m[1] : null; };

let rows = 0, bad = 0, readmes = 0;
for (const p of PRODUCTS) {
  if (!existsSync(join(root, p.readme))) { console.log('readme-counts: ' + p.name + ' has no README at ' + p.readme); continue; }
  let keys;
  // A product whose English source cannot be read is not a pass and not a crash: it is one more README
  // this run could not check, and the exit code says so when none of them could be.
  try { keys = p.keys(); } catch (e) { console.log('readme-counts: ' + p.name + ' has no readable English source (' + e.message + '), so its README was not checked'); continue; }
  let read = 0;
  for (const line of readFileSync(join(root, p.readme), 'utf8').split('\n')) {
    const m = ROW.exec(line);
    if (!m) continue;
    const [, code, carried, translated, identical, missing] = m;
    if (carried !== 'no pack' && !/^\d[\d,]*$/.test(carried)) continue; // a header row, not a pack row
    read++;
    const path = p.packPath(code);
    const there = existsSync(join(root, path));
    if (carried === 'no pack') {
      if (there) { bad++; console.log('FAIL ' + p.name + ' ' + code + ': the README says no pack, and ' + path + ' exists'); }
      else if (num(missing) !== keys.length) { bad++; console.log('FAIL ' + p.name + ' ' + code + ': no pack, so all ' + keys.length + ' English keys are missing; the README says ' + missing); }
      continue;
    }
    if (!there) { bad++; console.log('FAIL ' + p.name + ' ' + code + ': no pack at ' + path); continue; }
    const d = p.pack(code);
    const present = keys.filter((k) => typeof d[k] === 'string' && d[k].trim());
    const same = present.filter((k) => d[k] === p.english(k));
    const diff = present.length - same.length;
    const pct = (100 * diff / keys.length).toFixed(1);
    const say = [];
    const held = Object.keys(d).filter((k) => !k.startsWith('_')).length;
    if (num(carried) !== held) say.push('carries ' + held + ', the README says ' + carried);
    if (counted(translated) !== diff) say.push('translated ' + diff + ', the README says ' + translated);
    if (share(translated) !== null && share(translated) !== pct) say.push('the share is ' + pct + '%, the README says ' + share(translated) + '%');
    if (num(identical) !== same.length) say.push('identical ' + same.length + ', the README says ' + identical);
    if (num(missing) !== keys.length - present.length) say.push('missing ' + (keys.length - present.length) + ', the README says ' + missing);
    if (say.length) { bad++; console.log('FAIL ' + p.name + ' ' + code + ': ' + say.join('; ')); }
  }
  console.log('readme-counts: ' + p.name + ' - read ' + read + ' row(s) of ' + p.readme + ' against ' + keys.length + ' English keys');
  rows += read; readmes++;
}

if (!rows) { console.log('readme-counts: read 0 table rows across ' + readmes + ' README(s), so nothing was checked (exit 3)'); process.exit(3); }
if (bad) { console.log('readme-counts: ' + bad + ' row(s) disagree with the packs (exit 1)'); process.exit(1); }
console.log('readme-counts: every one of ' + rows + ' row(s) across ' + readmes + ' README(s) matches the packs');
