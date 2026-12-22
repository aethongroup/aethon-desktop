import fs from 'fs'; import path from 'path'; import vm from 'vm';
import { eonAndroidPacks, eonTreeDir } from './eon-tree.mjs';
const dirs = [
  ['PRISM', [['prism/desk-src/app/i18n', 'json']]],
  ['CORTEX', [['cortex/desk-src/app/i18n', 'json']]],
  ['FORGE', [['forge-site/i18n', 'json'], ['forge-site/i18n/apps', 'json']]],
  ['EON', [[eonAndroidPacks(), 'js']]],
  ['LUCID', [['lucid-web/i18n', 'js']]],
];
const load = (p, kind) => {
  if (!fs.existsSync(p)) return null;
  if (kind === 'json') { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); } catch (e) { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR; const k = Object.keys(T || {})[0];
  return k ? T[k] : null;
};
const out = {};
for (const [name, sources] of dirs) {
  const codes = new Set();
  for (const [dir, kind] of sources) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.' + kind) && !/^(index|notice|origin|provenance|folder-seeds|en)\./.test(f)) codes.add(f.replace('.' + kind, ''));
  }
  const rows = [];
  for (const code of codes) {
    let total = 0, same = 0; const samples = [];
    for (const [dir, kind] of sources) {
      const pack = load(path.join(dir, `${code}.${kind}`), kind);
      if (!pack) continue;
      for (const [k, v] of Object.entries(pack)) {
        if (typeof v !== 'string') continue;
        total++;
        if (v === k) { same++; if (samples.length < 3 && k.length > 3) samples.push(k); }
      }
    }
    if (total) rows.push({ code, same, total, pct: same / total, samples });
  }
  rows.sort((a, b) => b.same - a.same);
  out[name] = { locales: rows.length, worst: rows.slice(0, 8), clean: rows.filter((r) => r.same === 0).length };
}
for (const [name, d] of Object.entries(out)) {
  console.log(`\n${name}: ${d.locales} locales, ${d.clean} with zero English values`);
  for (const r of d.worst) console.log(`  ${r.code.padEnd(8)} ${String(r.same).padStart(4)} English of ${r.total} (${Math.round(r.pct * 100)}%)  e.g. ${r.samples.map((s) => JSON.stringify(s.slice(0, 34))).join(', ')}`);
}
fs.writeFileSync('/tmp/worst.json', JSON.stringify(out, null, 1));
