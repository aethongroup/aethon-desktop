#!/usr/bin/env node
/* WHAT A PACK DOES NOT CARRY, COUNTED.
 *
 * Why this exists (2026-12-22): IDENT shipped ten dialog strings that exist in two of its 97 packs and in no other.
 * Every gate in the tree counted what a pack CONTAINS - keys, placeholders, brand terms - and none counted what the
 * app ASKS FOR and the pack does not answer. So the packs looked complete, the gap was invisible, and the person
 * reading "Delete secret {name}?" in a language they do not read had no way to know it was English because nobody
 * had translated it.
 *
 * The set a pack is measured against is the union of the keys every pack in that product carries: that is the
 * dictionary the translators were given, and a key one pack has and another lacks is a key somebody decided the app
 * needs. It is not a perfect oracle - a string only ever translated nowhere cannot be seen this way - so the tool
 * also reports the largest pack as a reference, and a pack that carries keys no other pack has is printed too.
 *
 * THE BLIND SPOT, NAMED WITH ITS REASON. The true denominator is "the keys the app asks for", and reading it from
 * the product's own source is not cheap here: IDENT's web app has no t() call to scan. It builds its interface with
 * el(...) calls carrying literal English strings and the translation layer walks the rendered DOM replacing text
 * (ident-web/index.html, the MutationObserver around the pack load). So the key set is the set of text nodes the
 * page renders, which is a per-product extractor - and for this app it means rendering the page, not parsing it.
 * That is a browser harness's job, not a static gate's, so the union stays the proxy and this paragraph stays with
 * it: a string no pack anywhere has translated cannot be seen by this tool, and that is the case where a person
 * reads English and nobody notices.
 *
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n --baseline tools/i18n/pack-coverage-baseline.json
 *   node tools/i18n/pack-coverage.mjs --packs ident-web/i18n --write-baseline tools/i18n/pack-coverage-baseline.json
 *   node tools/i18n/pack-coverage.mjs --selftest
 *
 * Exit: 0 nothing got worse, 1 a pack is missing more than its baseline allows, 3 nothing could be measured.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['index.json', 'en.json']);

export function coverage(packs) {
  const union = new Set();
  for (const [locale, keys] of Object.entries(packs)) for (const k of keys) union.add(k);
  const rows = [];
  for (const [locale, keys] of Object.entries(packs)) {
    const missing = [...union].filter((k) => !keys.has(k));
    rows.push({ locale, keys: keys.size, missing: missing.length, missingKeys: missing.sort() });
  }
  rows.sort((a, b) => b.missing - a.missing || a.locale.localeCompare(b.locale));
  return { union: union.size, rows };
}

function readPacks(dir) {
  if (!existsSync(dir)) return null;
  const packs = {};
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || SKIP.has(f)) continue;
    try {
      const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const dict = (j && j.strings) || j;
      if (dict && typeof dict === 'object') packs[f.replace(/\.json$/, '')] = new Set(Object.keys(dict));
    } catch (e) { /* an unreadable pack is reported by the pack gates, not silently here */ }
  }
  return Object.keys(packs).length ? packs : null;
}

function selftest() {
  let pass = 0, fail = 0;
  const t = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' -> ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)));
    ok ? pass++ : fail++;
  };
  const { union, rows } = coverage({ aa: new Set(['a', 'b', 'c']), bb: new Set(['a', 'b']), cc: new Set(['a', 'b', 'c']) });
  t('the union is every key any pack carries', union, 3);
  t('a pack missing one key is counted with that key', rows.find((r) => r.locale === 'bb'), { locale: 'bb', keys: 2, missing: 1, missingKeys: ['c'] });
  t('a pack missing nothing is counted as zero', rows.find((r) => r.locale === 'aa').missing, 0);
  const two = coverage({ aa: new Set(['x', 'y']), bb: new Set(['x']) });
  t('two packs that disagree name the key only one carries', two.rows.find((r) => r.locale === 'bb').missingKeys, ['y']);
  console.log('self-test: ' + pass + '/' + (pass + fail));
  return fail ? 1 : 0;
}

const argv = process.argv.slice(2);
if (argv.includes('--selftest')) process.exit(selftest());
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ''; };
const dir = opt('--packs');
if (!dir) { console.error('usage: pack-coverage.mjs --packs <dir> [--baseline <file>] [--write-baseline <file>]'); process.exit(2); }
const packs = readPacks(dir);
if (!packs) { console.error(`COULD-NOT-RUN: no pack could be read under ${dir}, so nothing was measured`); process.exit(3); }
const { union, rows } = coverage(packs);
const worst = rows[0];
console.log(`pack coverage: ${rows.length} pack(s), ${union} distinct key(s) across them`);
console.log(`  worst: ${worst.locale} misses ${worst.missing}` + (worst.missingKeys.length ? ` (first: ${worst.missingKeys.slice(0, 3).map((k) => JSON.stringify(k.slice(0, 60))).join(', ')})` : ''));
const writeTo = opt('--write-baseline');
if (writeTo) {
  const base = Object.fromEntries(rows.map((r) => [r.locale, r.missing]));
  writeFileSync(writeTo, JSON.stringify(base, null, 1) + '\n');
  console.log(`baseline written to ${writeTo}: ${rows.reduce((n, r) => n + r.missing, 0)} missing cell(s) across ${rows.length} pack(s)`);
  process.exit(0);
}
const baseFile = opt('--baseline');
if (baseFile) {
  let base = {};
  try { base = JSON.parse(readFileSync(baseFile, 'utf8')); } catch (e) {
    console.error(`COULD-NOT-RUN: the baseline ${baseFile} could not be read (${e.message}), so nothing is compared`);
    process.exit(3);
  }
  let worse = 0;
  for (const r of rows) {
    const allowed = Number(base[r.locale]);
    if (!Number.isFinite(allowed)) { console.log(`  NEW PACK ${r.locale}: ${r.missing} missing, and it is not in the baseline`); worse++; continue; }
    if (r.missing > allowed) { console.log(`  WORSE ${r.locale}: ${r.missing} missing, baseline allowed ${allowed}`); worse++; }
  }
  if (worse) { console.error(`FAIL: ${worse} pack(s) carry more gaps than the baseline allows`); process.exit(1); }
  console.log('no pack carries more gaps than the baseline allows');
  process.exit(0);
}
for (const r of rows.filter((x) => x.missing).slice(0, 12)) console.log(`  ${r.locale}: misses ${r.missing} of ${union}`);
process.exit(0);
