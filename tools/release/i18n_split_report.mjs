// The split he actually needs: per product, how many offered locales are really translated, how many
// carry English values because the route could not do them, and which. Not "98 languages".
//
// A locale is TRANSLATED when no value in it is identical to its English key; PARTIAL when some are;
// ENGLISH when every value is. Values that are identical on purpose (a brand, a platform name) are
// counted the same way, because the pack cannot tell them apart from a gap - the honest number is the
// one the gate would print, not the one that flatters.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
import { eonAndroidPacks, eonTreeDir } from './eon-tree.mjs';
const dirs = [
  ['PRISM', ['prism/desk-src/app/i18n', 'json']],
  ['CORTEX', ['cortex/desk-src/app/i18n', 'json']],
  ['FORGE', ['forge-site/i18n', 'json'], ['forge-site/i18n/apps', 'json']],
  ['EON', [eonAndroidPacks(), 'js']],
  ['LUCID', ['lucid-web/i18n', 'js']],
];
const skip = { skip: new Set(), cannotTell: new Set(), unreliable: {} };
for (const origin of ['prism-i18n-origin.json', 'cortex/desk-src/app/i18n-origin.json', 'forge-site/i18n-origin.json', 'tools/release/eon-web-i18n-origin.json', 'tools/release/lucid-web-i18n-origin.json']) {
  const p = origin.includes('/') ? origin : `tools/release/${origin}`;
  if (!fs.existsSync(p)) continue;
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const [k, v] of Object.entries(d)) {
    if (v && typeof v === 'object' && v.unreliable_on_this_route) for (const [loc, n] of Object.entries(v.unreliable_on_this_route)) skip.unreliable[loc] = n;
  }
}
const loadPack = (p, kind) => {
  if (!fs.existsSync(p)) return null;
  if (kind === 'json') { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(p, 'utf8'), ctx); } catch (e) { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR; const k = Object.keys(T || {})[0];
  return k ? T[k] : null;
};
const out = [];
for (const [name, ...sources] of dirs) {
  const tally = { translated: [], partial: [], english: [], missing: [] };
  const codes = new Set();
  for (const [dir, kind] of sources) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.' + kind) || /^(index|notice|origin|provenance|folder-seeds|en)\./.test(f)) continue;
      codes.add(f.replace('.' + kind, ''));
    }
  }
  for (const code of [...codes].sort()) {
    let total = 0, same = 0;
    for (const [dir, kind] of sources) {
      const pack = loadPack(path.join(dir, `${code}.${kind}`), kind);
      if (!pack) continue;
      for (const [k, v] of Object.entries(pack)) if (typeof v === 'string') { total++; if (v === k) same++; }
    }
    if (!total) { tally.missing.push(code); continue; }
    if (same === 0) tally.translated.push(code);
    else if (same === total) tally.english.push(code);
    else tally.partial.push(`${code}(${same}/${total})`);
  }
  out.push({ product: name, ...tally });
}
for (const r of out) {
  console.log(`${r.product}: ${r.translated.length} translated, ${r.partial.length} partial, ${r.english.length} English, of ${r.translated.length + r.partial.length + r.english.length}`);
  if (r.english.length) console.log(`  English: ${r.english.join(' ')}`);
  if (r.partial.length) console.log(`  partial: ${r.partial.slice(0, 12).join(' ')}${r.partial.length > 12 ? ` ... ${r.partial.length} total` : ''}`);
}
const allSkip = [...new Set([...Object.keys(skip.unreliable)])].sort();
console.log(`\nlocales recorded unreliable on the instruct route (any product): ${allSkip.join(' ') || 'none'}`);
fs.writeFileSync('/tmp/split.json', JSON.stringify(out, null, 1));
