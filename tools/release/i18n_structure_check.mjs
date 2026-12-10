#!/usr/bin/env node
/* Structural evidence about a translated value, for the locales a back-translation route cannot read.
 *
 * Four signals, none of which needs to know the language:
 *  1. cross-product divergence - the same English string, translated in two products, should agree or nearly
 *     agree. Two independent machine runs disagreeing is the strongest signal available without a reader.
 *  2. script runs - the audit's own rule, imported rather than re-implemented: a Latin run inside a
 *     Devanagari value, an Arabic word inside a Latin one.
 *  3. length shape - a value far from its locale's median length ratio is not the same sentence.
 *  4. shape - a lost {s} or {v}, a lost <b>, a sentence-final mark that changed, or a value that ends
 *     mid-word.
 *
 * It ranks cells; it does not judge them. A ranked list is what a reader can act on, and a total would
 * invite the mistake of treating "flagged" as "wrong".
 *
 * Usage: node tools/release/i18n_structure_check.mjs [--per-locale 8] [--json out.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { auditValue } from './i18n_script_audit.mjs';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const perLocale = Number(opt('--per-locale') || 8);
const outFile = opt('--json');

const PRODUCTS = {
  PRISM: 'prism/desk-src/app/i18n',
  'CORTEX desk': 'cortex/desk-src/app/i18n',
  'CORTEX site': 'cortex/site-src/public/i18n',
  'FORGE site': 'forge-site/i18n',
};
const packs = {};   // product -> locale -> {key: value}
for (const [name, dir] of Object.entries(PRODUCTS)) {
  if (!fs.existsSync(dir)) continue;
  packs[name] = {};
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json'].includes(f)) continue;
    try { packs[name][f.replace('.json', '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { /* a pack that does not parse is the gates' business */ }
  }
}

const stem = (s) => (String(s).toLowerCase().normalize('NFC').match(/[\p{L}\p{N}']+/gu) || []).map((w) => w.slice(0, 4));
/* Word overlap needs words. Chinese, Japanese and Thai do not put spaces between them, so a word-set
   comparison scored two correct translations of the same sentence at zero - which is most of what the first
   run flagged. For a value with no spaces the comparison is character bigrams instead. */
const bigrams = (s) => { const t = String(s).replace(/\s+/g, ''); const out = new Set(); for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2)); return out; };
const jaccard = (A, B) => { if (!A.size || !B.size) return 1; let hit = 0; for (const x of A) if (B.has(x)) hit++; return hit / (A.size + B.size - hit); };
const agree = (a, b) => {
  const spaced = /\s/.test(String(a).trim()) && /\s/.test(String(b).trim());
  if (!spaced) return jaccard(bigrams(a), bigrams(b));
  const A = new Set(stem(a)), B = new Set(stem(b));
  if (!A.size || !B.size) return 1;
  let hit = 0; for (const w of A) if (B.has(w)) hit++;
  return hit / Math.max(A.size, B.size);
};
const placeholders = (s) => (String(s).match(/\{\w+\}|%[sd]|<\/?[a-z]+>/g) || []).sort().join('|');
/* Whether the value ends a sentence, not which character ends it: a Japanese value ends with 。 where the
   English ends with ., and that is correct, not a defect. Comparing the characters flagged 935 correct
   Chinese cells in the first run. */
const finalMark = (s) => (/[.!?。！？।॥]$/.test(String(s).trim()) ? 'end' : '');

const rows = [];
for (const [product, byLocale] of Object.entries(packs)) {
  for (const [code, pack] of Object.entries(byLocale)) {
    if (code === 'en') continue;
    const base = code.split('-')[0];
    const ratios = [];
    const entries = Object.entries(pack).filter(([k, v]) => typeof v === 'string' && v.trim() && v.trim() !== k.trim());
    for (const [k, v] of entries) ratios.push(v.length / Math.max(k.length, 1));
    ratios.sort((a, b) => a - b);
    const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1;
    for (const [k, v] of entries) {
      const signals = [];
      /* 1. cross-product divergence, on sentences only. Two products translating "Color" differently is two
         valid synonyms, not a defect: on single words this signal flagged every locale. On a sentence, two
         independent runs that share almost no vocabulary are telling you one of them is not the sentence. */
      const sentence = String(k).trim().split(/\s+/).length >= 5;
      for (const [other, otherPacks] of Object.entries(packs)) {
        if (!sentence) break;
        if (other === product) continue;
        const op = otherPacks[code] || otherPacks[base];
        if (!op || typeof op[k] !== 'string') continue;
        const s = agree(v, op[k]);
        if (s < 0.34) signals.push({ kind: 'diverges-from-' + other, score: Number(s.toFixed(2)), other: op[k].slice(0, 60) });
        break;
      }
      /* 2. script runs, by the audit's rule */
      const a = auditValue(code, v);
      if (a.wrong.length) signals.push({ kind: 'script', detail: a.wrong.slice(0, 2).map((w) => w.script + ':' + w.text).join(',') });
      /* 3. length shape */
      const ratio = v.length / Math.max(k.length, 1);
      /* Length is only meaningful on a string with room to differ: on "Notifications" a two-character CJK
         value is correct and the ratio is meaningless. Twenty characters is where a value has structure. */
      if (median && k.length >= 20 && (ratio > median * 3.2 || ratio < median / 3.2)) signals.push({ kind: 'length', ratio: Number(ratio.toFixed(2)), median: Number(median.toFixed(2)) });
      /* 4. shape */
      if (placeholders(k) !== placeholders(v)) signals.push({ kind: 'placeholder', key: placeholders(k), value: placeholders(v) });
      /* A missing sentence-final mark is reported, not weighted: a value that ends without the English
         period is ordinary typography in most languages, and in the first run it was 800 of 810 flags in
         Burmese. It is printed so a reader can see it and does not count toward the ranking. */
      const markOnly = finalMark(k) && finalMark(k) !== finalMark(v);
      if (signals.length || markOnly) rows.push({ product, locale: code, key: k, value: v, weight: signals.length, markOnly, signals });
    }
  }
}

const byLocaleRows = {};
for (const r of rows.filter((x) => x.weight > 0)) (byLocaleRows[r.locale] = byLocaleRows[r.locale] || []).push(r);
const ranked = Object.entries(byLocaleRows).map(([locale, list]) => ({ locale, cells: list.length, top: list.sort((a, b) => b.weight - a.weight).slice(0, perLocale) }))
  .sort((a, b) => b.cells - a.cells);
console.log(`structural check: ${rows.filter((x) => x.weight > 0).length} ranked cell(s) across ${ranked.length} locale(s); ${rows.filter((x) => x.weight === 0).length} more carry only a final-mark difference, printed in the json and not ranked\n`);
for (const l of ranked.slice(0, 12)) {
  console.log(`${l.locale}: ${l.cells} flagged cell(s)`);
  for (const c of l.top.slice(0, 4)) console.log(`   [${c.weight}] ${c.product} "${c.key.slice(0, 34)}" -> "${c.value.slice(0, 44)}" :: ${c.signals.map((s) => s.kind + (s.score !== undefined ? '(' + s.score + ')' : '') + (s.detail ? '(' + s.detail + ')' : '')).join(' ')}`);
}
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ ranked, rows }, null, 1));
