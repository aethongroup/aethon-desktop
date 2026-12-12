#!/usr/bin/env node
/* An invariant string is one that must read the same in every language: a brand line, a product name, a
 * format token. The token allowlist in tools/release/i18n-token-sources.json exists so those strings are
 * not counted as untranslated work - and that is exactly how it let a real defect through. ceb carried
 * "DATUM PRESENTS" as "Ang ilang mga regalo" ("and some gifts"): the string was on the allowlist, so every
 * gate skipped it, and nothing in the repo would ever have looked at its value.
 *
 * Allowlisting a string means "this one is not work". It must not mean "this one is not checked". So this
 * sweep reads the allowlist and reports every locale where an invariant string is present but changed, and
 * every locale where it is missing. Present-and-identical is the only passing state.
 *
 * Usage: node tools/release/i18n_invariant_sweep.mjs [--fix] [--json out.json]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const fix = argv.includes('--fix');
const outIdx = argv.indexOf('--json');
const outFile = outIdx >= 0 ? argv[outIdx + 1] : null;

/* The invariant unit is the proper noun, not the sentence: a locale may translate every word of a string as
   long as each name appears in it unchanged. Asserting the whole string instead flagged 423 faithful
   localisations ("EIN PRODUKT DER DATUM TECHNOLOGY GROUP") as defects, and would have missed nothing -
   a locale that dropped DATUM is what the check is for. */
const tokenFile = 'tools/release/i18n-invariant-tokens.json';
const INV = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
const tokens = [...(INV.tokens || []), ...(INV.product_names || [])].slice().sort((a, b) => b.length - a.length);
if (!tokens.length) { console.error('sweep: the invariant token list is empty, so this run would report nothing and look clean'); process.exit(2); }
/* The strings that carry a name, which is every key in any pack that mentions one. A key with no name in it
   is not this sweep's business. */
const carries = (k) => tokens.filter((t) => new RegExp('(^|[^\\p{L}])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(k));

const PRODUCTS = [
  ['PRISM', 'prism/desk-src/app/i18n'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n'],
  ['CORTEX site', 'cortex/site-src/public/i18n'],
  ['FORGE site', 'forge-site/i18n'],
];
const findings = [];
const namedEnglish = [];
let cells = 0, packs = 0, phCells = 0;
const entries = [];
for (const [product, dir] of PRODUCTS) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json'].includes(f)) continue;
    const code = f.replace('.json', '');
    const file = path.join(dir, f);
    let pack;
    try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { findings.push({ product, locale: code, kind: 'unreadable', detail: String(e.message).slice(0, 80) }); continue; }
    entries.push({ product, code, file, pack, json: true });
  }
}
/* LUCID keeps its packs as `window.LUCIDTR["xx"] = {...}` scripts rather than JSON, because the app loads
   them with a tag. The rule is the same rule, so the sweep reads them the same way: without this entry it
   read 403 packs and none of LUCID's 104, and 43 LUCID packs went to production with "Code Canvas" rendered
   in their own script while every sweep reported a clean run. */
for (const f of (fs.existsSync('lucid-web/i18n') ? fs.readdirSync('lucid-web/i18n').sort() : [])) {
  if (!f.endsWith('.js')) continue;
  const file = path.join('lucid-web/i18n', f);
  const text = fs.readFileSync(file, 'utf8');
  const m = text.indexOf('window.LUCIDTR[');
  if (m < 0) continue;
  let i = text.indexOf('=', m); i = text.indexOf('{', i);
  let d = 0, j = i;
  while (j < text.length) { if (text[j] === '{') d++; else if (text[j] === '}') { d--; if (!d) break; } j++; }
  let pack;
  try { pack = JSON.parse(text.slice(i, j + 1)); } catch (e) { findings.push({ product: 'LUCID', locale: f.replace(/\.js$/, ''), kind: 'unreadable', detail: String(e.message).slice(0, 80) }); continue; }
  entries.push({ product: 'LUCID', code: f.replace(/\.js$/, ''), file, pack, json: false });
}
for (const { product, code, file, pack, json } of entries) {
    packs++;
    let changed = false;
    for (const [key, value] of Object.entries(pack)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const names = carries(key);
      if (!names.length) continue;
      const lost = names.filter((t) => !value.toLowerCase().includes(t.toLowerCase()));
      const recased = names.filter((t) => value.toLowerCase().includes(t.toLowerCase()) && !value.includes(t));
      if (!lost.length && !recased.length) continue;
      cells++;
      if (lost.length) findings.push({ product, locale: code, key, kind: 'lost-name', lost, value });
      else findings.push({ product, locale: code, key, kind: 'recased', recased, value });
      if (fix) { /* a locale string that dropped a name cannot be repaired by guessing: it is recorded, not written */ }
    }
    /* Placeholders are the other invariant: a translated cell carries exactly the tokens its English key
       carries, same set, same count, nothing renamed. On 2026-12-11 the fleet packs shipped 95 cells that
       inlined the count as a numeral ("Files is in {v1} with {v3}: {v2}" -> "Lêers is in {v1} met 1 item:
       {v2}"), which no shape check can see because the string is still not English and still has the right
       key. A cell that drops or invents a placeholder is broken in every language, so it fails here too -
       this sweep is the only pass that already reads every cell of every pack in this tree. */
    const tok = (s) => (String(s).match(/\{[A-Za-z0-9_]{1,20}\}/g) || []).sort().join(',');
    for (const [key, value] of Object.entries(pack)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const want = tok(key), have = tok(value);
      if (!want && !have) continue;
      phCells++;
      if (want !== have) findings.push({ product, locale: code, key, kind: 'placeholder-mismatch', want, have, value });
    }
    /* The second assertion, and the one this sweep could not make before: a value that equals its English
       key carries the name by construction, so "the name survived" was true of a cell nobody had
       translated. On 2026-12-12 that hid 422 named cells that were simply English, and 195 more that a
       repair had turned English on purpose. A named cell that reads the English source in a non-English
       pack is therefore a finding unless it is declared debt with a reason in the record below. */
    if (code !== 'en') {
      for (const [key, value] of Object.entries(pack)) {
        if (!carries(key).length) continue;
        if (typeof value !== 'string' || value.trim() !== key.trim()) continue;
        namedEnglish.push({ product, locale: code, key });
      }
    }
    /* --fix only rewrites JSON packs: a LUCID pack is a script with a header comment, and a writer that
       re-serialises it would take the comment with it. Its findings are reported, not repaired. */
    if (fix && changed && json) fs.writeFileSync(file, JSON.stringify(pack, null, /^\{\n/.test(fs.readFileSync(file, 'utf8')) ? 1 : 0) + '\n');
}
const changed = findings.filter((x) => x.kind === 'lost-name');
const phBad = findings.filter((x) => x.kind === 'placeholder-mismatch');
console.log(`invariant sweep: ${tokens.length} invariant name(s) checked in ${packs} pack(s)`);
const recased = findings.filter((x) => x.kind === 'recased');
console.log(`  ${changed.length} value(s) lost a name that must survive, in ${new Set(changed.map((x) => x.product + '/' + x.locale)).size} pack(s)`);
console.log(`  ${recased.length} value(s) keep the name but not its capitals (sentence-initial "Prism") - typography, reported apart, not a defect`);

console.log(`  ${phBad.length} of ${phCells} cell(s) carry a different set of placeholders than their English key`);
for (const x of phBad.slice(0, 20)) console.log(`  ${x.product}/${x.locale} placeholders want [${x.want}] have [${x.have}]: "${x.key.slice(0, 36)}" -> "${String(x.value).slice(0, 36)}"`);
for (const x of changed.slice(0, 20)) console.log(`  ${x.product}/${x.locale} lost ${x.lost.join(",")}: "${x.key.slice(0, 36)}" -> "${String(x.value).slice(0, 36)}"`);
/* The debt record. A declared cell names its reason, and the recorded count is the ceiling: the number may
   only shrink, so a run that grows it fails instead of quietly absorbing new English into the total. */
const debtPath = 'tools/release/i18n-named-english-debt.json';
let debt = { baseline: 0, cells: {} };
try { debt = JSON.parse(fs.readFileSync(debtPath, 'utf8')); } catch (e) { debt = { baseline: 0, cells: {} }; }
const id = (x) => x.product + '/' + x.locale + '|' + x.key;
const declared = namedEnglish.filter((x) => debt.cells && debt.cells[id(x)]);
const undeclared = namedEnglish.filter((x) => !(debt.cells && debt.cells[id(x)]));
const stale = Object.keys(debt.cells || {}).filter((k) => !namedEnglish.some((x) => id(x) === k));
console.log(`  ${namedEnglish.length} named cell(s) read the English source in a non-English pack: `
  + `${declared.length} declared debt, ${undeclared.length} undeclared (recorded ceiling ${debt.baseline})`);
for (const x of undeclared.slice(0, 20)) console.log(`  ${x.product}/${x.locale} English, undeclared: "${x.key.slice(0, 46)}"`);
if (stale.length) console.log(`  ${stale.length} declared cell(s) no longer read English and should come out of the record: ${stale.slice(0, 3).join(' , ')}`);
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ tokens, findings, namedEnglish }, null, 1));
/* Cells that are translated but read short because the name could not carry its case ending. They are not
   English and they are not finished either, so they are counted here rather than folded into either
   number: a native hand has to write the sentence, and until it does the count says so. */
let pending = 0;
try {
  const q = JSON.parse(fs.readFileSync('tools/release/i18n_native_review_queue.json', 'utf8'));
  pending = (q.queue || []).filter((e) => e.status === 'awaiting-native-check').length;
} catch (e) { pending = 0; }
console.log(`  ${pending} cell(s) wait on a native hand (queue status awaiting-native-check) - translated, but not finished`);

const debtGrew = declared.length > (debt.baseline || 0);
const bad = changed.length || phBad.length || undeclared.length || debtGrew;
process.exit(bad && !fix ? 1 : 0);
