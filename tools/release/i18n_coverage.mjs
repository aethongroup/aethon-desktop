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
/* What the app actually asks a pack for: every English string an identifier resolves to, plus the
 * sub-strings of object-valued identifiers. The files' own key list contains dead keys nothing asks for,
 * so measuring against it understates or overstates a language depending on which dead keys it kept. */
const reqList = Object.keys(inline.en);
const reqSet = new Set();
for (const k of reqList) { const v = inline.en[k]; if (typeof v === 'string') reqSet.add(v); else if (v && typeof v === 'object') for (const kk in v) reqSet.add(v[kk]); }
const reqKeys = [...reqSet];
const rows = [];
for (const code of offered) {
  const filePath = path.join(app, 'i18n', code + '.json');
  const hasFile = fs.existsSync(filePath);
  let filled = 0;
  const total = reqKeys.length;
  if (hasFile) {
    const d = loaded[code] || {};
    for (const k of reqKeys) { const v = d[k]; if (typeof v === 'string' && v.trim()) filled++; }
  }
  const inlineKeys = inline[code] ? Object.keys(inline[code]).length : 0;
  rows.push({ code, inline: inlineKeys, file: hasFile, filled, total, pct: total ? Math.round((filled / total) * 100) : 0 });
}

/* Two key spaces, and counting one against the other invents a gap. The inline dictionaries are keyed by
 * short identifier (484 of them); the files are keyed by the English text those identifiers resolve to, so
 * the comparable number is DISTINCT English strings (432 - 38 English strings are shared by more than one
 * identifier, e.g. "Export" is export/exportTitle/psExport), not the identifier count. The question that
 * actually matters is whether every identifier has an English string some file carries, so measure that
 * directly instead of subtracting the two totals. */
const idList = Object.keys(inline.en);
const enText = (k) => inline.en[k];
const strings = idList.filter((k) => typeof enText(k) === 'string');
const objects = idList.filter((k) => enText(k) && typeof enText(k) === 'object');
const distinctEn = new Set(strings.map((k) => enText(k)));
const uncovered = strings.filter((k) => !universe.has(enText(k)));
const objStrings = new Set();
for (const k of objects) for (const kk in enText(k)) objStrings.add(enText(k)[kk]);
const uncoveredObj = [...objStrings].filter((t) => !universe.has(t));
const orphans = [...universe].filter((t) => !distinctEn.has(t) && !objStrings.has(t));
const shared = [...distinctEn].filter((t) => strings.filter((k) => enText(k) === t).length > 1);
console.log(`inline identifiers: ${idList.length} (${strings.length} strings, ${objects.length} object-valued, ${distinctEn.size} distinct English strings)`);
console.log(`identifiers whose English string no file carries: ${uncovered.length}${uncovered.length ? ' -> ' + uncovered.map((k) => k + '=' + JSON.stringify(enText(k))).join(', ') : ''}`);
if (objects.length) console.log(`object-valued sub-strings not in any file: ${uncoveredObj.length}${uncoveredObj.length ? ' -> ' + uncoveredObj.join(', ') : ''}`);
console.log(`English strings shared by more than one identifier: ${shared.length}`);
console.log(`file keys that no identifier in en ever asks for (dead keys, harmless): ${orphans.length}`);

const nothing = rows.filter((r) => r.inline === 0 && !r.file);
const thin = rows.filter((r) => r.inline === 0 && r.file && r.pct < 90);
console.log(`languages offered: ${offered.length}`);
console.log(`inline dictionaries: ${rows.filter((r) => r.inline > 0).map((r) => r.code + '(' + r.inline + ' keys)').join(', ')}`);
console.log(`with a file: ${rows.filter((r) => r.file).length}`);
console.log(`distinct strings to translate across the files: ${enKeys.length}`);
console.log(`strings the app actually asks a pack for: ${reqKeys.length}`);
console.log(`offered but with nothing to render: ${nothing.length}${nothing.length ? ' -> ' + nothing.map((r) => r.code).join(', ') : ''}`);
console.log(`file-backed languages below 90% of the English keys: ${thin.length}`);
for (const r of thin.slice(0, 8)) console.log(`  ${r.code}: ${r.filled}/${r.total} keys (${r.pct}%)`);
const worst = rows.filter((r) => r.file).sort((a, b) => a.pct - b.pct).slice(0, 5);
console.log('lowest coverage overall: ' + worst.map((r) => `${r.code} ${r.pct}%`).join(', '));
process.exit(nothing.length || uncovered.length || uncoveredObj.length ? 1 : 0);
