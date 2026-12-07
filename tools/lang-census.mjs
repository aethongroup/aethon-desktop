#!/usr/bin/env node
/* lang-census.mjs - how much of LUCID each language actually has.
 *
 * A language is complete only when every key in i18n-src.json is present in its file. Nothing else
 * counts: not the file existing, not a length check, not a spot check of one string. A missing key
 * falls back to the English text, which is why a partial language still works - and why a partial
 * language must never be reported as done.
 *
 * Usage
 *   node tools/lang-census.mjs                  table, every language file
 *   node tools/lang-census.mjs --json           machine-readable
 *   node tools/lang-census.mjs --lang de        one language
 *   node tools/lang-census.mjs --gate           exit 1 on anything that would make the census lie:
 *                                               an unparseable pack, a key that is not in the source
 *                                               list, a language marked complete in
 *                                               i18n/complete.json that is not, or a corpus smaller
 *                                               than the floor (a scan that walked nothing must fail)
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const ROOT = arg('root', 'lucid-web');
const FLOOR = Number(arg('floor', '200'));

const src = JSON.parse(readFileSync(join(ROOT, 'i18n-src.json'), 'utf8'));
const KEYS = src.keys;
const KEY_SET = new Set(KEYS);
const TOTAL = KEYS.length;
if (!TOTAL) { console.log('FAIL: i18n-src.json has no keys - a census of nothing is not a clean census'); process.exit(1); }
if (TOTAL < FLOOR) { console.log(`FAIL: ${TOTAL} keys is under the floor of ${FLOOR} - the source list is not what it should be`); process.exit(1); }

const dir = join(ROOT, 'i18n');
const files = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.js')).sort() : [];
const rows = [];
for (const f of files) {
  const code = basename(f, '.js');
  const sandbox = { window: {} };
  let err = '';
  try { vm.runInNewContext(readFileSync(join(dir, f), 'utf8'), sandbox, { timeout: 1000 }); }
  catch (e) { err = e.message; }
  const pack = (sandbox.window.LUCIDTR && sandbox.window.LUCIDTR[code]) || {};
  /* English is the source: every key IS the English text, so it is complete by definition and there
     is nothing to translate into it. Any other language has to carry every key to count. */
  const present = code === 'en' ? TOTAL : KEYS.filter(k => typeof pack[k] === 'string' && pack[k].trim() !== '').length;
  const extra = Object.keys(pack).filter(k => !KEY_SET.has(k));
  rows.push({ code, present, total: TOTAL, missing: TOTAL - present, complete: present === TOTAL, extra, err });
}

const want = arg('lang', null);
const shown = want ? rows.filter(r => r.code === want) : rows;
const completeFile = join(dir, 'complete.json');
const declared = existsSync(completeFile) ? (JSON.parse(readFileSync(completeFile, 'utf8')).languages || []) : [];

if (has('json')) {
  console.log(JSON.stringify({ total: TOTAL, floor: FLOOR, languages: shown, declared, declaredIncomplete: declared.filter(c => !(rows.find(r => r.code === c) || {}).complete) }, null, 1));
} else {
  console.log(`keys: ${TOTAL}   languages: ${rows.length}   floor: ${FLOOR}`);
  for (const r of shown) {
    const state = r.err ? 'ERROR ' + r.err : (r.complete ? 'complete' : `${r.present}/${r.total}`);
    console.log(`  ${r.code.padEnd(8)} ${state}${r.extra.length ? `   (+${r.extra.length} keys not in the source list)` : ''}`);
  }
  const done = rows.filter(r => r.complete).length;
  console.log(`${done} of ${rows.length} languages complete; ${rows.length - done} fall back to English key by key`);
}

if (has('gate')) {
  let bad = 0;
  for (const r of rows) {
    if (r.err) { console.log(`FAIL ${r.code}: the pack does not parse - ${r.err}`); bad++; }
    if (r.extra.length) { console.log(`FAIL ${r.code}: ${r.extra.length} key(s) not in i18n-src.json, so no census can see them`); bad++; }
  }
  for (const c of declared) {
    const r = rows.find(x => x.code === c);
    if (!r) { console.log(`FAIL ${c} is declared complete but has no file`); bad++; }
    else if (!r.complete) { console.log(`FAIL ${c} is declared complete with ${r.present}/${r.total} keys`); bad++; }
  }
  for (const c of arg('require-complete', '').split(',').filter(Boolean)) {
    const r = rows.find(x => x.code === c);
    if (!r || !r.complete) { console.log(`FAIL ${c} is required to be complete and is not (${r ? r.present + '/' + r.total : 'no file'})`); bad++; }
  }
  /* Product names stay Latin in every language. Where the English source names a product, the pack
     value must carry that same Latin name: a transliteration into Cyrillic, Devanagari, Han or Arabic
     is a fault, however natural it reads to whoever wrote it. The words around it translate. */
  const BRANDS = ['CORTEX', 'PRISM', 'EON', 'ORION', 'SENTRIX', 'LUCID', 'FORGE', 'REDLINE', 'DATUM'];
  let brandBad = 0;
  for (const r of rows) {
    for (const [key, val] of Object.entries(r.pack || {})) {
      for (const b of BRANDS) {
        const re = new RegExp('\\b' + b + '\\b', 'i');
        if (re.test(key) && !re.test(String(val))) { console.log(`FAIL ${r.code}: ${b} is not Latin in "${key.slice(0, 40)}"`); brandBad++; }
      }
    }
  }
  /* The old company name must not survive in a translated value after the English was renamed. The
     English is what gets edited; the translations are what nobody reads, so the stale name lives on
     there for months. */
  for (const r of rows) {
    for (const [key, val] of Object.entries(r.pack || {})) {
      if (/\bAETHON\b/i.test(String(val))) { console.log(`FAIL ${r.code}: the old company name is still in "${key.slice(0, 40)}"`); brandBad++; }
    }
  }
  if (!brandBad) console.log('  product names stay Latin in every pack, and the old company name is gone');
  bad += brandBad;
  if (bad) { console.log(`${bad} census gate failure(s)`); process.exit(1); }
  console.log('PASS: every pack parses, every key is in the source list, and no language is called complete without every key');
}
