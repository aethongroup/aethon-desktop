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

const tokens = new Set((JSON.parse(fs.readFileSync('tools/release/i18n-token-sources.json', 'utf8')).strings || []).map((s) => s.trim()));
if (!tokens.size) { console.error('sweep: the token allowlist is empty, so this run would report nothing and look clean'); process.exit(2); }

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
    for (const t of tokens) {
      if (!(t in pack)) { findings.push({ product, locale: code, key: t, kind: 'missing' }); continue; }
      const v = pack[t];
      if (typeof v === 'string' && v.trim() === t) continue;
      cells++;
      findings.push({ product, locale: code, key: t, kind: 'changed', value: v });
      if (fix) { pack[t] = t; changed = true; }
    }
    if (fix && changed) fs.writeFileSync(file, JSON.stringify(pack, null, /^\{\n/.test(fs.readFileSync(file, 'utf8')) ? 1 : 0) + '\n');
  }
}
const changed = findings.filter((x) => x.kind === 'changed');
console.log(`invariant sweep: ${tokens.size} invariant string(s) checked in ${packs} pack(s)`);
console.log(`  ${changed.length} value(s) translated a string that must not change, in ${new Set(changed.map((x) => x.product + '/' + x.locale)).size} pack(s)${fix ? ' - written back to the invariant string' : ''}`);
console.log(`  ${findings.filter((x) => x.kind === 'missing').length} pack(s) missing an invariant string entirely`);
for (const x of changed.slice(0, 20)) console.log(`  ${x.product}/${x.locale} "${x.key.slice(0, 40)}" -> "${String(x.value).slice(0, 40)}"`);
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ checked: [...tokens], findings }, null, 1));
process.exit(changed.length && !fix ? 1 : 0);
