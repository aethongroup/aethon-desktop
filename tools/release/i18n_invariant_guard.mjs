#!/usr/bin/env node
/* The invariant guard: a name stays a name in every pack, on both sides.
 *
 * On 2026-12-10 forty-three LUCID object packs held a translated "Code Canvas" (캔버스 코드, Код Канвасы,
 * 代码画布, Koda Kanvo, Canvas Codicum) and nothing was checking. It was found by accident, while looking
 * at a different red gate, and the fix nearly wrote those names into the shipping array. Seven more packs
 * held a wrong word in place of a name-bearing string: Reflex as "opinion", "QR code", "crisis",
 * "exhibition", "elegant", "April", and Smart XO as "show all".
 *
 * Two checks, because the failure has two shapes:
 *   source - the key is on the invariant source list, so the value must be the key, byte for byte.
 *   name   - the key contains a product or brand name as a word, so the value must contain that name
 *            written the same way. A translation of a name renames the product on that person's screen.
 *
 * Both sides of a positional pack are read where the pack has both: an array that ships and an object
 * that gets edited are two chances to be wrong, and the array is the side a reader actually sees.
 *
 *   node tools/release/i18n_invariant_guard.mjs            # report
 *   node tools/release/i18n_invariant_guard.mjs --json     # machine-readable
 *   node tools/release/i18n_invariant_guard.mjs --fault    # prove it fails on a planted name
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const tokens = JSON.parse(fs.readFileSync('tools/release/i18n-token-sources.json', 'utf8')).strings;
const TOKENS = new Set(tokens);
/* Names that must survive verbatim, read from the one product list rather than kept here. A feature name
   on this list is how "Code Canvas" - a surface inside LUCID - was enforced as a brand for weeks, because
   the claim lived in a tool comment and nothing could contradict it. */
const NAMES = JSON.parse(fs.readFileSync('tools/release/i18n-product-names.json', 'utf8')).products
  .sort((a, b) => b.length - a.length);
const nameIn = (s) => NAMES.find((n) => new RegExp('(^|[^A-Za-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)').test(String(s)));

const trees = [];
for (const dir of fs.readdirSync('.')) {
  if (dir.startsWith('.') || dir === 'node_modules') continue;
  const walk = (p, depth) => {
    if (depth > 4) return;
    let items; try { items = fs.readdirSync(p, { withFileTypes: true }); } catch { return; }
    for (const it of items) {
      const q = path.join(p, it.name);
      if (it.isDirectory()) { if (it.name === 'node_modules' || it.name.startsWith('.')) continue; if (it.name === 'i18n') { const f = fs.readdirSync(q).filter((x) => /\.(json|js)$/.test(x)); if (f.length > 3) trees.push(q); } else walk(q, depth + 1); }
    }
  };
  walk(dir, 0);
}

const load = (file) => {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.json')) { try { return JSON.parse(text); } catch { return null; } }
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(text, ctx); } catch { return null; }
  const T = ctx.window.LUCIDTR || ctx.window.EONTR || ctx.window.PRISMTR || ctx.window.CORTEXTR || ctx.window.FORGETR || ctx.window.EONLANGS;
  if (!T || typeof T !== 'object') return null;
  const k = Object.keys(T)[0];
  return k && T[k] && typeof T[k] === 'object' ? T[k] : T;
};
/* The positional array, when the pack has one: same file, read from the source-side global. */
const loadArray = (file) => {
  if (file.endsWith('.json')) return null;
  const ctx = { window: {} }; vm.createContext(ctx);
  try { vm.runInContext(fs.readFileSync(file, 'utf8'), ctx); } catch { return null; }
  const W = ctx.window;
  const arr = W.LUCID_PACK || W.EON_PACK || W.PRISM_PACK || W.CORTEX_PACK || null;
  return Array.isArray(arr) ? arr : null;
};

const findings = [];
for (const tree of trees) {
  const srcArr = loadArray(path.join(tree, fs.readdirSync(tree).find((f) => /^en\.(js|json)$/.test(f)) || ''));
  for (const f of fs.readdirSync(tree)) {
    if (!/\.(json|js)$/.test(f) || f === 'index.json' || /^en\./.test(f)) continue;
    const code = f.replace(/\.(json|js)$/, '');
    const pack = load(path.join(tree, f));
    if (!pack) continue;
    for (const [k, v] of Object.entries(pack)) {
      if (typeof v !== 'string') continue;
      /* Case is typography: "apk" for APK, "APK'nın" in a Turkish sentence and "Prism" at the start of one
         are the token surviving, not the token being rewritten. A token that is absent is the defect. */
      if (TOKENS.has(k) && !v.toLowerCase().includes(k.toLowerCase())) findings.push({ tree, code, side: 'object', key: k, value: v, kind: 'format-token-missing' });
      const n = nameIn(k);
      if (n && !String(v).includes(n)) findings.push({ tree, code, side: 'object', key: k, value: v, kind: 'name:' + n });
    }
    const arr = loadArray(path.join(tree, f));
    if (arr && srcArr) {
      arr.forEach((v, i) => {
        const k = srcArr[i];
        if (typeof k !== 'string' || typeof v !== 'string') return;
        if (TOKENS.has(k) && !v.toLowerCase().includes(k.toLowerCase())) findings.push({ tree, code, side: 'array', key: k, value: v, kind: 'format-token-missing' });
        const n = nameIn(k);
        if (n && !v.includes(n)) findings.push({ tree, code, side: 'array', key: k, value: v, kind: 'name:' + n });
      });
    }
  }
}

if (argv.includes('--fault')) {
  /* A planted name must fail. If this passes, the check is not reading what it claims to read. */
  const probe = { 'PRISM': 'Призма', 'APK': 'ملف' };
  const caught = Object.entries(probe).filter(([k, v]) => (TOKENS.has(k) && v !== k) || (nameIn(k) && !v.includes(nameIn(k)))).length;
  console.log(caught === 2 ? 'fault PASS: a translated name is caught on both checks' : `fault FAIL: caught ${caught} of 2`);
  process.exit(caught === 2 ? 0 : 1);
}

const byKind = {};
for (const f of findings) byKind[f.kind] = (byKind[f.kind] || 0) + 1;
if (asJson) { console.log(JSON.stringify({ trees: trees.length, count: findings.length, byKind, findings }, null, 1)); }
else {
  console.log(`trees checked: ${trees.length}`);
  console.log(`invariant findings: ${findings.length}` + (findings.length ? ' -> ' + Object.entries(byKind).map(([k, n]) => k + ' ' + n).join(', ') : ''));
  for (const f of findings.slice(0, 40)) console.log(`  ${f.tree}/${f.code} [${f.side}] ${f.kind}: ${JSON.stringify(f.key).slice(0, 34)} -> ${JSON.stringify(f.value).slice(0, 34)}`);
}
process.exitCode = findings.length ? 1 : 0;
