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
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const write = argv.includes('--write-baseline');
const maxReport = Number(opt('--max-report') || 4);
const BASE = opt('--baseline') || 'tools/release/i18n_english_words-baseline.json';
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';

/* 'into' is not in this list: it is a real word in Xhosa and Zulu ("into" = thing, "yonke into" =
 * everything), and a per-locale exemption for a token that earns almost nothing is a list to maintain.
 * Nouns stay out for the same reason: apps, site and dashboard are legitimate loanwords. */
const WORDS = ['the', 'and', 'with', 'your', 'onto', 'that', 'from', 'this', 'these', 'those',
  'their', 'there', 'which', 'while', 'would', 'should', 'because', 'before', 'after', 'about', 'only'];
/* JavaScript's \b is ASCII-only, so /\bthe\b/ matches the letters "and" inside Lithuanian "Los Andželas"
 * and inside Albanian "pandërtuara": a correct string in a language with diacritics gets flagged and the
 * failure is invisible to anyone reading the gate in English. The boundary is a Unicode letter class
 * instead, marks included, so a word only counts when it stands alone in any script. */
const RX = new RegExp(`(?<![\\p{L}\\p{M}])(${WORDS.join('|')})(?![\\p{L}\\p{M}])`, 'iu');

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
    const m = RX.exec(v);
    if (m) hits.push({ key: k, word: m[1].toLowerCase(), value: v });
  }
  if (hits.length) found[code] = hits;
}

const codes = Object.keys(found).sort();
const total = codes.reduce((n, c) => n + found[c].length, 0);
console.log(`english function words in ${codes.length} non-English locale(s): ${total} string(s)`);

const baseline = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : null;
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
