#!/usr/bin/env node
/* English function words sitting inside a non-English pack.
 *
 * A pack can answer every asked key and still hold half-translated sentences: "Read-only browser of
 * device storage" inside an otherwise finished German pack. Key counts cannot see that, a presence gate
 * cannot see it, and it took a person reading a frame to find the first one. This finds the rest.
 *
 * The word list is closed and deliberately tiny: the little words no language on our list shares.
 * Nouns are not here on purpose - apps, site, dashboard and the like are legitimate loanwords in half
 * of Europe and flagging them would teach everyone to ignore this gate.
 *
 * Baseline discipline: the baseline can only shrink. A locale at or below its recorded count passes and
 * the baseline is rewritten lower automatically; growth requires --write-baseline, which prints every
 * entry it is about to record so the growth is visible in the log. A guard that writes its own baseline
 * and then reads it back can never fail, which is decoration.
 *
 * Run: node tools/release/i18n_english_words.mjs [app dir] [--baseline FILE] [--write-baseline] [--max-report N]
 *      node tools/release/i18n_english_words.mjs --self-test   # two homes for one record, and one that is not
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORDS, englishWordRx } from './i18n-english-words-common.mjs';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const write = argv.includes('--write-baseline');
const maxReport = Number(opt('--max-report') || 4);
const BASE = opt('--baseline') || 'tools/release/i18n_english_words-baseline.json';
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';

/* The word list and the boundary are imported, not copied: two copies of the same set is how the
 * ASCII-only boundary bug had to be fixed twice in one night. That module owns why 'into' is absent
 * (it is a real word in Xhosa and Zulu) and why the boundary is a Unicode letter, number and mark
 * class instead of \b (which matches inside Lithuanian "Los Andzelas" and Albanian "pandertuara"). */

/* One record, one home. This baseline existed twice: i18n_english_words-baseline.json, which this
 * reader reads, and i18n-english-words-baseline.json, which nothing read and which still carried "into" -
 * a word the shared list deliberately dropped, because it is a real word in Xhosa and Zulu. Two files
 * holding one record is not tidiness. The next person edits whichever one their grep found, the reader
 * keeps comparing against the other, and both look maintained. So a second file whose name normalises to
 * this one and whose JSON carries this record's shape is a refusal that names both, not a preference for
 * one of them. The shape test is what keeps i18n-english-words.baseline.json out of it: that file is a
 * different record (per-string entries) that happens to normalise to the same letters. */
function collidingHomes(dir, baseName) {
  const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = norm(baseName);
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (f === baseName || norm(f) !== want) continue;
    let doc = null;
    try { doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    if (doc && typeof doc === 'object' && doc.counts && typeof doc.counts === 'object') out.push(f);
  }
  return out;
}

function selfTest() {
  let bad = 0;
  const caseDir = (name, files, want) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-home-'));
    for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), body);
    const got = collidingHomes(dir, 'i18n_english_words-baseline.json').length ? 3 : 0;
    fs.rmSync(dir, { recursive: true, force: true });
    if (got !== want) { bad++; console.log(`  WRONG ${name}: wanted ${want}, got ${got}`); }
    else console.log(`  ok   ${name}`);
  };
  const record = JSON.stringify({ note: 'x', words: [], counts: {} });
  caseDir('a second file claiming the same record is refused', {
    'i18n_english_words-baseline.json': record,
    'i18n-english-words-baseline.json': record,
  }, 3);
  caseDir('the per-string baseline beside it is a different record, not a second home', {
    'i18n_english_words-baseline.json': record,
    'i18n-english-words.baseline.json': JSON.stringify({ note: 'x', at: '2026-12-08', entries: [] }),
  }, 0);
  console.log(`self-test: 2 planted case(s), ${bad} wrong`);
  return bad ? 1 : 0;
}

if (argv.includes('--self-test')) process.exit(selfTest());

const dupes = collidingHomes(path.dirname(BASE), path.basename(BASE));
if (dupes.length) {
  console.error(`COULD NOT MEASURE: ${BASE} is not the only file claiming the English-word record - ${dupes.join(', ')} carries the same shape under a name that normalises to it. This reader reads ${BASE}; the other would be edited by the next person and never read. Delete one, then run again.`);
  process.exit(3);
}

const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

const asked = new Set();
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') asked.add(v);
  else if (v && typeof v === 'object') for (const kk in v) asked.add(v[kk]);
}

const dir = path.join(app, 'i18n');
const found = {};                     // code -> [{key, word}]
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const code = f.slice(0, -5);
  if (code === 'en') continue;
  let pack;
  try { pack = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
  catch (e) { console.error(`FAIL: ${f} does not parse`); process.exit(1); }
  const hits = [];
  for (const k of Object.keys(pack)) {
    if (!asked.has(k)) continue;            // a dead key is not on a screen
    const v = pack[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (v.trim().toLowerCase() === k.trim().toLowerCase()) continue;  // that is the identity rule's job
    const m = englishWordRx().exec(v);
    if (m) hits.push({ key: k, word: m[1].toLowerCase(), value: v });
  }
  if (hits.length) found[code] = hits;
}

const codes = Object.keys(found).sort();
const total = codes.reduce((n, c) => n + found[c].length, 0);
console.log(`english function words in ${codes.length} non-English locale(s): ${total} string(s)`);

if (!fs.existsSync(BASE)) {
  console.error(`FAIL: the English-word baseline was not read: ${BASE} does not exist, so this pass would have compared against nothing`);
  process.exit(1);
}
const baseline = JSON.parse(fs.readFileSync(BASE, 'utf8'));
if (!baseline && !write) {
  for (const c of codes) {
    console.log(`  ${c}: ${found[c].length}`);
    for (const h of found[c].slice(0, maxReport)) console.log(`     ${JSON.stringify(h.key)} -> ${JSON.stringify(h.value)} (${h.word})`);
    if (found[c].length > maxReport) console.log(`     and ${found[c].length - maxReport} more`);
  }
  console.error(`FAIL [i18n english words]: no baseline at ${BASE}. Read the list above, then record it with --write-baseline.`);
  process.exit(1);
}

/* Growth is the only failure. A locale at or below its recorded count passes, and the baseline is
 * rewritten lower as it shrinks so the number can never drift back up unnoticed. */
const base = baseline || { counts: {} };
const grown = [], shrunk = [];
for (const c of Object.keys(base.counts)) {
  const have = (found[c] || []).length, was = base.counts[c];
  if (have > was) grown.push([c, was, have]);
  if (have < was) shrunk.push([c, was, have]);
}
for (const c of codes) if (!(c in base.counts)) grown.push([c, 0, found[c].length]);

for (const [c, was, have] of (write ? [] : grown)) {
  console.error(`  FAIL ${c}: ${have} string(s) with English function words, baseline was ${was}`);
  for (const h of (found[c] || []).slice(0, maxReport)) console.error(`     ${JSON.stringify(h.key)} -> ${JSON.stringify(h.value)} (${h.word})`);
  if ((found[c] || []).length > maxReport) console.error(`     and ${found[c].length - maxReport} more`);
}

if (write) {
  const counts = {};
  for (const c of new Set([...Object.keys((baseline && baseline.counts) || {}), ...codes])) {
    const n = (found[c] || []).length;
    if (n) counts[c] = n;
  }
  fs.writeFileSync(BASE, JSON.stringify({ note: 'English function words per non-English pack. This file may only shrink on its own; growth needs --write-baseline and prints every entry it records.', words: WORDS, counts }, null, 2) + '\n');
  console.log(`baseline written: ${Object.values(counts).reduce((a, b) => a + b, 0)} string(s) across ${Object.keys(counts).length} locale(s)`);
  for (const c of Object.keys(counts).sort()) for (const h of (found[c] || [])) console.log(`  recorded ${c} ${JSON.stringify(h.key)} -> ${JSON.stringify(h.value)}`);
  process.exit(0);
}

if (shrunk.length) {
  const counts = { ...baseline.counts };
  for (const [c, was, have] of shrunk) { if (have) counts[c] = have; else delete counts[c]; }
  fs.writeFileSync(BASE, JSON.stringify({ ...baseline, counts }, null, 2) + '\n');
  for (const [c, was, have] of shrunk) console.log(`  ${c}: ${was} -> ${have} (baseline lowered)`);
}
if (grown.length) {
  console.error(`FAIL [i18n english words]: ${grown.length} locale(s) above baseline - a half-translated sentence is a defect, whatever the key count says`);
  process.exit(1);
}
console.log(`baseline: ${Object.values(baseline.counts || {}).reduce((a, b) => a + b, 0)} recorded, none exceeded`);
console.log('VERDICT PASS [i18n english words]');
