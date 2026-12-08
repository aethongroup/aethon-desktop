#!/usr/bin/env node
/* Every key lucid-union.js asks for must exist in ar-EG.
 *
 * The file resolves its labels through t('arabic', 'english'), and that helper's fallback is about to
 * change from the Egyptian literal to English. After that change a key missing from ar-EG does not
 * break anything visibly - it quietly renders English inside an Arabic interface, which is the same
 * defect in a new costume and nobody would report it. So this reads the keys the file actually uses,
 * not the whole declared space, and fails when one of them is not in the Arabic pack.
 *
 * Keys known to be missing today are listed in lucid-union-keys-gaps.json with their count. That list
 * is a record of work not done yet, not an allowance: a key missing from ar-EG that is not on it fails.
 *
 *   node tools/release/lucid-union-keys-gate.mjs
 */
import fs from 'node:fs';

const FILE = 'lucid-web/lucid-union.js';
const PACK = 'lucid-web/i18n/ar-EG.js';
const GAPS = 'tools/release/lucid-union-keys-gaps.json';

const src = fs.readFileSync(FILE, 'utf8');
const used = new Set();
for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\)/g)) {
  used.add(m[2].replace(/\\(.)/g, '$1'));
}
const pack = fs.readFileSync(PACK, 'utf8');
const have = new Set();
for (const m of pack.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
  have.add(JSON.parse('"' + m[1] + '"'));
}
const known = new Set(JSON.parse(fs.readFileSync(GAPS, 'utf8')).keys);
const missing = [...used].filter(k => !have.has(k));
const unexpected = missing.filter(k => !known.has(k));
const stale = [...known].filter(k => have.has(k));

console.log('lucid-union.js asks for ' + used.size + ' key(s); ar-EG has ' + (used.size - missing.length) +
  '; ' + missing.length + ' missing, ' + known.size + ' of those recorded as not done yet');
for (const k of missing) console.log('  missing: ' + k.slice(0, 90));
if (stale.length) console.log('  recorded as missing but present now, drop from the gap file: ' + stale.length);
if (unexpected.length) {
  console.log('RED: ' + unexpected.length + ' key(s) missing from ar-EG that are not on the recorded list');
  process.exit(1);
}
console.log('ok: every key lucid-union.js uses is either in ar-EG or recorded in the gap file');
