#!/usr/bin/env node
/* Near-miss key checker for LUCID's web tree: `node tools/release/i18n-key-nearmiss.mjs lucid-web`
   (default lucid-web), exit 1 on any finding.

   THE HOLE THIS FINDS. Every i18n gate in this repository counts pack cells, and the pack is complete -
   the key exists, the call site asks for a different string. The lookup is exact, so t('copy') where the
   pack carries 'Copy' falls through to the literal and renders English in all 98 languages, and no cell
   count can see it.

   IT READS EACH FILE'S OWN TABLE TOO. notebook.js carries a lowercase table of its own, so tr('add') is
   correct there and tr('Add') would miss it and paint the literal - the opposite of the app.js case.
   A checker that only knew about the pack would have called notebook.js's two lines defects and its
   "fix" would have broken the notebook's Add button in every language.
   A call is a near miss when the key it asks for is in neither the pack source nor the file's own
   dictionary, but a case variant of it is in one of them - the lookup is exact, so such a call
   renders its literal in every language.
   Each file may carry its own table (notebook.js does), so the file's own keys count. */
import fs from 'fs';
import path from 'path';
const dir = process.argv[2] || '/tmp/wt111/lucid-web';
const src = JSON.parse(fs.readFileSync(path.join(dir, 'i18n-src.json'), 'utf8'));
const packKeys = new Set(src.keys);
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
let checked = 0, near = [], localTables = 0;
for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const local = new Set();
  /* A file's own dictionary: `const T = { en: { key: '...' } }` or DICT.en style. */
  const tbl = text.match(/(?:const|var|let)\s+T\s*=\s*\{[\s\S]*?\n\};/);
  if (tbl) {
    localTables++;
    for (const m of tbl[0].matchAll(/([A-Za-z_][\w-]*)\s*:\s*'/g)) local.add(m[1]);
  }
  const known = new Set([...packKeys, ...local]);
  const lower = new Map();
  for (const k of known) lower.set(k.toLowerCase(), k);
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\b(t|tr|TT)\(\s*'([^'\\]{1,80})'\s*\)/g)) {
      const key = m[2];
      checked++;
      if (known.has(key)) continue;
      const up = lower.get(key.toLowerCase());
      if (up && up !== key) near.push({ file: f, line: i + 1, call: m[1], asked: key, carries: up, where: local.has(up) ? 'the file\'s own table' : 'the pack' });
    }
  });
}
console.log('keys in the pack source: ' + packKeys.size + '; files with their own table: ' + localTables);
console.log('call sites checked: ' + checked);
console.log('near misses: ' + near.length + (near.length ? ' across ' + new Set(near.map(n => n.asked)).size + ' keys' : ''));
for (const n of near) console.log('  ' + n.file + ':' + n.line + '  ' + n.call + "('" + n.asked + "')  should be  " + n.call + "('" + n.carries + "')  (in " + n.where + ')');
process.exit(near.length ? 1 : 0);
