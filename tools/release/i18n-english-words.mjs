#!/usr/bin/env node
/* Half-translated sentences, found mechanically: the closed set of English function words.
 *
 * A pack can carry every key and still hold English sentences - "Read-only browser of device
 * storage" sitting in a German pack that the presence gate called complete. Key counts cannot see
 * that. The little words can: no language on the list shares "the, and, with, your, onto, into,
 * that, from, this, these, those, their, there, which, while, would, should, because, before,
 * after, about, only". Nouns are deliberately not in the set: apps, site, dashboard and friends are
 * legitimate loanwords and must stay untouched.
 *
 * The baseline only shrinks on its own. Growing it needs --accept-new, which prints every entry it
 * is about to accept, because a guard that writes its own baseline and then reads it back can never
 * fail.
 *
 * Usage:
 *   node tools/release/i18n-english-words.mjs                 # gate: fail on any hit not in the baseline
 *   node tools/release/i18n-english-words.mjs --print-all     # list every hit, pass or fail
 *   node tools/release/i18n-english-words.mjs --accept-new    # print and accept the current new hits
 *   node tools/release/i18n-english-words.mjs --selftest      # planted English sentence, expect red
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { englishWordRx } from './i18n-english-words-common.mjs';

const args = process.argv.slice(2);
const flag = (k) => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const DIR = opt('dir', join(WEB, 'i18n'));
/* One baseline per pack directory, named after it, so a product's known strings cannot hide another
   product's new ones. The LUCID baseline keeps its historical path when no --dir is given. */
const BASELINE = opt('baseline', DIR === join(WEB, 'i18n')
  ? 'tools/release/i18n-english-words.baseline.json'
  : join('tools', 'release', 'baselines', 'i18n-english-words',
      DIR.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json'));
/* Not locale packs: release metadata that happens to sit beside them. */
const META = new Set(['notice', 'complete', 'unreferenced', 'index', 'MANIFEST', 'en', 'en-US']);

/* The word set and the Unicode boundary live in one file, shared with the PRISM copy of this
   gate: two copies of the list is how the same boundary bug had to be fixed twice in one night. */
const RE = englishWordRx();

function loadPack(file, dir = DIR) {
  const src = readFileSync(join(dir, file), 'utf8');
  if (file.endsWith('.json')) return JSON.parse(src);
  const m = src.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) throw new Error(file + ': not a keyed object literal');
  return new Function('return (' + m[1] + ');')();
}

function scanPacks(dir = DIR) {
  const hits = [];
  let read = 0;
  const codesRead = new Set();
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js') || f.endsWith('.json'))) {
    const code = f.replace(/\.(js|json)$/, '');
    if (META.has(code)) continue; /* the source itself is English on purpose, and metadata is not a pack */
    let pack;
    try { pack = loadPack(f, dir); } catch (e) { continue; }
    if (pack && typeof pack === 'object' && Object.keys(pack).length) { read++; codesRead.add(code); }
    for (const [key, val] of Object.entries(pack)) {
      const v = String(val || '');
      if (!v.trim()) continue;
      /* a value identical to its English key is a fallback, not a half-translated sentence: the
         presence gate owns that, and this one would fire on every pack's untranslated tail */
      if (v.trim() === String(key).trim()) continue;
      const found = [...new Set((v.match(RE) || []).map(w => w.toLowerCase()))];
      if (found.length) hits.push({ code, key, val: v, words: found });
    }
  }
  return { hits, packs: read, localesRead: codesRead.size, locales: new Set(hits.map((h) => h.code)).size };
}

function id(h) { return h.code + '\u0000' + h.key; }

function readBaseline() {
  if (!existsSync(BASELINE)) return null;
  try { return JSON.parse(readFileSync(BASELINE, 'utf8')); } catch (e) { return null; }
}

/* A missing baseline is not an empty one: "no file" would read as "nothing is known", which is the
   strongest claim this gate can make, so it is never assumed. A new pack directory gets its baseline
   with --init-baseline, and that file is committed. */
function requireBaseline() {
  const base = readBaseline();
  if (base && Array.isArray(base.entries)) return base;
  if (flag('init-baseline')) {
    writeBaseline([]);
    console.log('baseline created: ' + BASELINE + ' (empty, committed with the pack directory)');
    return { entries: [] };
  }
  console.log('FAIL: no readable baseline at ' + BASELINE + '. A missing baseline is not an empty one;'
    + ' run --init-baseline once and commit the file.');
  process.exit(1);
}

function writeBaseline(entries) {
  const out = {
    note: 'Known half-translated strings: English function words inside a non-English pack. This file only shrinks on its own; growing it needs --accept-new, which prints every entry it accepts.',
    at: new Date().toISOString().slice(0, 10),
    entries: [...entries].sort()
  };
  writeFileSync(BASELINE, JSON.stringify(out, null, 1) + '\n');
}

function show(h) {
  console.log('  ' + h.code + '  ' + JSON.stringify(h.key.slice(0, 46)) + '  [' + h.words.join(',') + ']  -> '
    + JSON.stringify(h.val.slice(0, 60)));
}

const scanned = scanPacks();
const hits = scanned.hits;
const base = requireBaseline();
const known = new Set((base && base.entries) || []);
const hitIds = new Set(hits.map(id));
const fresh = hits.filter(h => !known.has(id(h)));
const stale = [...known].filter(e => !hitIds.has(e));

console.log('english function words: ' + hits.length + ' hit(s) in ' + scanned.locales + ' locale(s) of '
  + scanned.packs + ' pack(s), ' + scanned.localesRead + ' locale(s) read from ' + DIR
  + '; baseline ' + known.size);
if (flag('print-all')) for (const h of hits) show(h);
else for (const h of fresh.slice(0, 12)) show(h);
if (fresh.length > 12 && !flag('print-all')) console.log('  … ' + (fresh.length - 12) + ' more (use --print-all)');

if (stale.length) {
  /* the baseline may only shrink by itself: entries that no longer hit are dropped, never kept */
  const kept = new Set([...known].filter(e => hitIds.has(e)));
  if (flag('accept-new')) for (const h of fresh) kept.add(id(h));
  writeBaseline(kept);
  console.log('baseline shrank by ' + stale.length + ' entr' + (stale.length === 1 ? 'y' : 'ies')
    + (flag('accept-new') ? ', ' + fresh.length + ' new entr' + (fresh.length === 1 ? 'y' : 'ies') + ' accepted' : ''));
}

if (flag('selftest')) {
  /* prove it bites: a pack holding an English sentence must be flagged by this scan */
  const tmp = join('tools', 'release', '.selftest-pack');
  mkdirSync(tmp, { recursive: true });
  const sample = {
    'New chat': 'Read-only browser of device storage with your files',   /* must be flagged */
    'Keep': 'Read-only: Squads kënnen an v0 keng Daten änneren',          /* hyphenated term kept: must NOT be flagged */
    'Term': 'stateless a read-only: et ännert ni d\'Erënnerung',          /* same, mid-sentence */
    'Town': 'Los Andželas',            /* Lithuanian: "and" sits inside a word, must not be flagged */
    'Day': 'pandërtuara',              /* Albanian: same shape */
    'Everything': 'yonke into',        /* Xhosa/Zulu: "into" is a real word, must not be flagged */
    'Brand': 'Lucid works with no keys on a free provider'              /* must be flagged: "with" */
  };
  writeFileSync(join(tmp, 'xx-XX.js'),
    "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['xx-XX'] = " + JSON.stringify(sample, null, 1) + ";\n");
  const planted = scanPacks(tmp).hits;
  const flagged = planted.map(h => h.key).sort();
  const want = ['Brand', 'New chat'];
  const caught = JSON.stringify(flagged) === JSON.stringify(want);
  console.log('SELFTEST ' + (caught ? 'PASS' : 'FAIL') + ': the English sentences must be flagged and the '
    + 'Lithuanian, Albanian and Xhosa strings must not; the scan flagged ' + JSON.stringify(flagged)
    + ' (expected ' + JSON.stringify(want) + ')');
  try { rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  if (!caught) process.exit(1);
}

/* A clean pass and a pass that read nothing must not look the same. */
if (!scanned.packs) {
  console.log('\nFAIL: read 0 packs in ' + DIR + ', so this pass measured nothing. Check the directory.');
  process.exit(1);
}

if (fresh.length && !flag('accept-new')) {
  console.log('\nFAIL: ' + fresh.length + ' half-translated string(s) not in the baseline. Fix them, or run '
    + '--accept-new and read every line it accepts.');
  process.exit(1);
}
console.log('\nPASS: no non-English pack holds an English function word outside the baseline');
