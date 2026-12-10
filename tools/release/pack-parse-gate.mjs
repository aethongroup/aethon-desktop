#!/usr/bin/env node
/* Every i18n pack must parse as JSON before anything is uploaded.
 *
 * A pack that does not parse does not fall back to English: the language file throws and that
 * interface renders empty. v842 shipped 57 of them because a script appended a doubled comma, and
 * the only thing that noticed was a browser parse failing on the live site. This runs in the deploy
 * path so a syntax break cannot reach a deploy at all.
 *
 *   node tools/release/pack-parse-gate.mjs [--dir lucid-web/i18n]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const i = args.indexOf('--dir');
const DIR = i >= 0 ? args[i + 1] : 'lucid-web/i18n';

/* Only locale files are packs. A generated helper (folder-seeds.js) is skipped and named, so "not a pack"
   and "a pack with no object" stay different failures - the second is the one that ships an empty language. */
const isPack = (f) => /^[a-z]{2,3}(-[A-Za-z]{2,4})?\.js$/.test(f);

let bad = 0, n = 0;
const all = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort();
const skipped = all.filter(f => !isPack(f));
if (skipped.length) console.log('note: skipped ' + skipped.length + ' non-locale file(s): ' + skipped.join(', '));
for (const f of all.filter(isPack)) {
  const file = path.join(DIR, f);
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/window\.LUCIDTR\[[^\]]*\]\s*=\s*\{([\s\S]*)\}\s*;\s*$/);
  if (!m) { console.log('FAIL ' + f + ': no window.LUCIDTR object found'); bad++; continue; }
  n++;
  try {
    const obj = JSON.parse('{' + m[1] + '}');
    /* English is the source language and carries no pack of its own; any other empty pack is the defect. */
    if (!Object.keys(obj).length && !/^en(-|$)/.test(f.replace(/\.js$/, ''))) throw new Error('the pack carries no keys');
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v !== 'string') { throw new Error('value for ' + JSON.stringify(k) + ' is not a string'); }
    }
  } catch (e) {
    console.log('FAIL ' + f + ': ' + e.message);
    bad++;
  }
}
console.log((bad ? 'RED' : 'ok') + ': ' + n + ' pack(s) parsed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
