#!/usr/bin/env node
/* Put the placeholders back where a translation rewrote them.
 *
 * "{p}%" came back as "ЗКпКЗ%" in Serbian, "{d}" as "{ד}" in Yiddish, "{pairs}" as "{जोड़े}" in Hindi. The
 * app substitutes by name, so every one of those cells is a broken string on screen, and none of the
 * script or English gates can see it: the text is the right language and the wrong shape.
 *
 * The repair is mechanical only because the target is known exactly - the key's placeholders, in order. A
 * value is accepted only when, after repair, its placeholder list equals the key's. Anything that does not
 * come out exact is reported and left alone.
 *
 * Usage: node tools/release/i18n_repair_placeholders.mjs --findings <structural.json> [--apply]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const findingsFile = opt('--findings');
const apply = argv.includes('--apply');
if (!findingsFile) { console.error('repair: --findings <structural.json> is required'); process.exit(2); }
const rows = JSON.parse(fs.readFileSync(findingsFile, 'utf8')).rows.filter((r) => r.signals.some((s) => s.kind === 'placeholder'));
const dirs = { PRISM: 'prism/desk-src/app/i18n', 'CORTEX desk': 'cortex/desk-src/app/i18n', 'CORTEX site': 'cortex/site-src/public/i18n', 'FORGE site': 'forge-site/i18n' };
const ph = (s) => (String(s).match(/\{\w+\}/g) || []);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let fixed = 0, left = 0;
for (const r of rows) {
  const dir = dirs[r.product];
  const file = dir && path.join(dir, r.locale + '.json');
  if (!file || !fs.existsSync(file)) { left++; continue; }
  const want = ph(r.key);
  let v = String(r.value);
  /* 1. a Cyrillic-mangled placeholder: the letters between the braces were replaced by a script rewrite. */
  /* The Cyrillic rewrite used lookalike letters: {p} came back as ЗКпКЗ, so the letter inside the corruption
     has to be matched in both alphabets. */
  const look = { a: 'а', c: 'с', d: 'д', e: 'е', i: 'і', k: 'к', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', v: 'в', x: 'х', y: 'у' };
  for (const w of want) {
    const inner = w.slice(1, -1);
    if (v.includes(w)) continue;
    const chars = [...inner].map((ch) => '[' + ch + (look[ch] || '') + ']').join('');
    v = v.replace(new RegExp('ЗК' + chars + 'КЗ', 'g'), w);
    v = v.replace(new RegExp('\\{\\s*[^\\s{}]*' + chars + '[^\\s{}]*\\s*\\}', 'g'), w);
  }
  /* 2. braces broken open ("} d}" for "{d}") or the inner name translated ("{ד}", "{saat ini}"). Repair by
        position: the nth brace-like run in the value becomes the nth placeholder of the key. */
  if (!same(ph(v), want)) {
    const runs = [...v.matchAll(/\}?\{?[^\s{}]+\}?/g)].filter((m) => /[{}]/.test(m[0])).map((m) => m[0]);
    if (runs.length === want.length) for (let i = 0; i < runs.length; i++) v = v.replace(runs[i], want[i]);
  }
  /* A broken brace can leave a stray opener behind once the placeholder is restored. */
  v = v.replace(/^\}\s*/, '').replace(/\{\s*$/,'');
  const ok = same(ph(v), want);
  console.log(`${ok ? 'FIXED  ' : 'LEFT   '} ${r.product}/${r.locale} ${r.key.slice(0, 30)} :: ${v.slice(0, 50)}`);
  if (!ok) { left++; continue; }
  if (apply) {
    const text = fs.readFileSync(file, 'utf8');
    const frag = JSON.stringify(r.key) + ': ' + JSON.stringify(r.value);
    if (!text.includes(frag)) { console.log('  skip: the cell changed since the sweep'); continue; }
    fs.writeFileSync(file, text.replace(frag, JSON.stringify(r.key) + ': ' + JSON.stringify(v)));
  }
  fixed++;
}
console.log(`\n${fixed} repairable, ${left} left for review${apply ? '' : ' (dry run)'}`);
