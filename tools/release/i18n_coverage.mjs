#!/usr/bin/env node
/* Which languages can this app actually render?
 *
 * The picker offers a list, the page carries hand-written dictionaries inline (en, ar), and the rest are
 * per-language files under i18n/. Those are three different facts, and counting any one of them answers a
 * question nobody asked. This compares them language by language: offered? inline? file? and how many of
 * the English keys the file actually fills.
 *
 * Run: node tools/release/i18n_coverage.mjs [app dir]
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2] || 'prism/desk-src/app';
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');

const wl = /const WL="([^"]+)"/.exec(html);
if (!wl) { console.error('FAIL: the page has no WL language list'); process.exit(1); }
const offered = wl[1].split(' ').filter(Boolean);

const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) {
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === inStr) inStr = null;
    continue;
  }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

// The files are keyed by English source text while the inline dictionary uses short identifiers, so the
// universe of translatable strings is the union of the files' keys, not the inline dictionary's.
const universe = new Set();
const loaded = {};
for (const code of offered) {
  const f = path.join(app, 'i18n', code + '.json');
  if (!fs.existsSync(f)) continue;
  try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); loaded[code] = d; for (const k of Object.keys(d)) universe.add(k); } catch (e) {}
}
const enKeys = [...universe];
const rows = [];
for (const code of offered) {
  const filePath = path.join(app, 'i18n', code + '.json');
  const hasFile = fs.existsSync(filePath);
  let filled = 0;
  const total = enKeys.length;
  if (hasFile) {
    const d = loaded[code] || {};
    for (const k of enKeys) { const v = d[k]; if (typeof v === 'string' && v.trim()) filled++; }
  }
  const inlineKeys = inline[code] ? Object.keys(inline[code]).length : 0;
  rows.push({ code, inline: inlineKeys, file: hasFile, filled, total, pct: total ? Math.round((filled / total) * 100) : 0 });
}

const nothing = rows.filter((r) => r.inline === 0 && !r.file);
const thin = rows.filter((r) => r.inline === 0 && r.file && r.pct < 90);
console.log(`languages offered: ${offered.length}`);
console.log(`inline dictionaries: ${rows.filter((r) => r.inline > 0).map((r) => r.code + '(' + r.inline + ' keys)').join(', ')}`);
console.log(`with a file: ${rows.filter((r) => r.file).length}`);
console.log(`distinct strings to translate across the files: ${enKeys.length}`);
console.log(`offered but with nothing to render: ${nothing.length}${nothing.length ? ' -> ' + nothing.map((r) => r.code).join(', ') : ''}`);
console.log(`file-backed languages below 90% of the English keys: ${thin.length}`);
for (const r of thin.slice(0, 8)) console.log(`  ${r.code}: ${r.filled}/${r.total} keys (${r.pct}%)`);
const worst = rows.filter((r) => r.file).sort((a, b) => a.pct - b.pct).slice(0, 5);
console.log('lowest coverage overall: ' + worst.map((r) => `${r.code} ${r.pct}%`).join(', '));
process.exit(nothing.length ? 1 : 0);
