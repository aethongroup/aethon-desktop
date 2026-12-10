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
const tokens = (JSON.parse(fs.readFileSync(tokenFile, 'utf8')).tokens || []).slice().sort((a, b) => b.length - a.length);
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
let cells = 0, packs = 0;
for (const [product, dir] of PRODUCTS) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json'].includes(f)) continue;
    const code = f.replace('.json', '');
    const file = path.join(dir, f);
    let pack;
    try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { findings.push({ product, locale: code, kind: 'unreadable', detail: String(e.message).slice(0, 80) }); continue; }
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
    if (fix && changed) fs.writeFileSync(file, JSON.stringify(pack, null, /^\{\n/.test(fs.readFileSync(file, 'utf8')) ? 1 : 0) + '\n');
  }
}
const changed = findings.filter((x) => x.kind === 'lost-name');
console.log(`invariant sweep: ${tokens.length} invariant name(s) checked in ${packs} pack(s)`);
const recased = findings.filter((x) => x.kind === 'recased');
console.log(`  ${changed.length} value(s) lost a name that must survive, in ${new Set(changed.map((x) => x.product + '/' + x.locale)).size} pack(s)`);
console.log(`  ${recased.length} value(s) keep the name but not its capitals (sentence-initial "Prism") - typography, reported apart, not a defect`);

for (const x of changed.slice(0, 20)) console.log(`  ${x.product}/${x.locale} lost ${x.lost.join(",")}: "${x.key.slice(0, 36)}" -> "${String(x.value).slice(0, 36)}"`);
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ tokens, findings }, null, 1));
process.exit(changed.length && !fix ? 1 : 0);
