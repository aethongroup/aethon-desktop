#!/usr/bin/env node
/* A pack key must be byte-identical to the English source key. The lookup is by that key, so a key that
 * was translated along with its value never matches: the page asks for the English string, finds
 * nothing, and shows English forever, while every check that reads values sees a translated pack.
 * (co, ga and mi shipped "CREATOR è/agus/me MARKET" as the key of a sentence.)
 *
 * Two modes, and the mode is named in the output:
 *   --ref <file>   the English source. A pack key absent from it is a defect.
 *   --by-count     no English file exists (EON). A key that appears in fewer than 5% of the packs while the
 *                  other keys appear in nearly all of them is a defect; the threshold is printed.
 * The directory and the mode are required: a run that finds no packs, or no reference, exits 2 instead of
 * passing. Run with --selftest to see both modes go red on a planted translated key.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

function objectOf(text) {
  /* a .json file is the object; a .js pack is `window.X[...] = { ... };` - take the first balanced {} */
  const t = text.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const m = /=\s*\{/.exec(t); if (!m) throw new Error('no = { found');
  const start = m.index + m[0].length - 1;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error('no balanced object');
}

export function check(packs, ref, mode) {
  /* packs: {name: keys[]}; ref: Set of keys (mode "ref") */
  const bad = [];
  if (mode === 'ref') {
    for (const [name, keys] of Object.entries(packs)) for (const k of keys) if (!ref.has(k)) bad.push([name, k]);
  } else {
    const n = Object.keys(packs).length, count = new Map();
    for (const keys of Object.values(packs)) for (const k of keys) count.set(k, (count.get(k) || 0) + 1);
    for (const [name, keys] of Object.entries(packs)) for (const k of keys) if (count.get(k) < Math.max(2, Math.ceil(n * 0.05))) bad.push([name, k]);
  }
  return bad;
}

function selftest() {
  const EN = 'one, CREATOR and MARKET.';
  const ref = new Set([EN, 'Back']);
  const good = { fr: [EN, 'Back'], de: [EN, 'Back'] };
  const planted = { ...good, co: ['one, CREATOR è MARKET.', 'Back'] };
  const a = check(good, ref, 'ref').length === 0 && check(planted, ref, 'ref').length === 1;
  const many = {}; for (let i = 0; i < 30; i++) many['p' + i] = [EN, 'Back'];
  const b = check(many, null, 'count').length === 0 && check({ ...many, x: ['one, CREATOR è MARKET.', 'Back'] }, null, 'count').length === 1;
  console.log('SELFTEST ' + (a && b ? 'PASS' : 'FAIL') + ': a translated key is flagged with a reference (' + a + ') and by count (' + b + '); an untouched pack set is not');
  process.exit(a && b ? 0 : 1);
}

if ((IS_PROGRAM && process.argv.includes('--selftest'))) selftest();
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const ext = arg('ext'); /* optional: only this extension, for a directory that holds both .json and .js */
const dir = arg('dir'), refFile = arg('ref'), byCount = process.argv.includes('--by-count');
if (!dir || (!refFile && !byCount)) { console.error('usage: i18n-key-identity.mjs --dir D (--ref EN_FILE | --by-count) | --selftest'); process.exit(2); }
const refKeys = refFile ? new Set(Object.keys(objectOf(fs.readFileSync(path.join(dir, refFile), 'utf8')))) : null;
if (refFile && !refKeys.size) { console.error('FAIL: the reference ' + refFile + ' holds no keys, so nothing can be compared'); process.exit(2); }
/* A provenance record is not a pack. It sat in the pack directory for four hours on 2026-12-22 and this
   scanner read 400 of them as packs: CORTEX reported 927 "keys that are not the English key" (9 record
   fields x 103 packs) and PRISM 776 (8 x 97), and both products had zero. The records now live in
   <packs>/provenance/, so this pattern is defence for a copy that lands back in the wrong place, not the
   rule that keeps them apart. */
const files = fs.readdirSync(dir).filter((f) => (ext ? f.endsWith('.' + ext) : /\.(json|js)$/.test(f)) && !/^(index|notice|provenance|unreferenced|terms)\.(json|js)$/.test(f) && !/\.provenance\.json$/.test(f)   /* terms.json is a product's vocabulary, not a pack: its keys are English terms, not source strings */ && f !== refFile && !/^en\.(json|js)$/.test(f));
const packs = {};
for (const f of files) { try { packs[f] = Object.keys(objectOf(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch (e) { console.error('FAIL: ' + f + ' did not parse: ' + e.message); process.exit(1); } }
if (!Object.keys(packs).length) { console.error('FAIL: no packs read from ' + dir); process.exit(2); }
const total = Object.values(packs).reduce((a, k) => a + k.length, 0);
const bad = check(packs, refKeys, refFile ? 'ref' : 'count');
console.log('key identity: ' + Object.keys(packs).length + ' pack(s), ' + total + ' key(s) read from ' + dir + '; mode ' + (refFile ? 'reference ' + refFile + ' (' + refKeys.size + ' keys)' : 'by count (key in fewer than max(2, 5% of packs) packs)'));
const mode = refFile ? 'ref' : 'count';
if (bad.length) { for (const [n, k] of bad.slice(0, 20)) console.log('  ' + n + ': ' + (mode === 'ref' ? 'key not in the English source: ' : 'key carried by fewer than ' + Math.max(2, Math.ceil(Object.keys(packs).length * 0.05)) + ' of ' + Object.keys(packs).length + ' packs: ') + JSON.stringify(k.slice(0, 120)));
  console.log('FAIL: ' + bad.length + ' pack key(s) ' + (mode === 'ref' ? 'are not the English key' : 'look like a translated key by how few packs carry them')); process.exit(1); }
console.log('PASS: every pack key is the English key');
