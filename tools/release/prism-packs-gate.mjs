#!/usr/bin/env node
/* Every language PRISM offers has to be readable from the artifact that ships.
 *
 * PRISM is 98 languages in two shapes, and both have failed silently before:
 *   - en and ar are hand-written tables inside index.html, painted by T() with no file fetch;
 *   - the other 96 are packs in i18n/<code>.json (fetched on the web) and i18n/<code>.js
 *     (a script tag on file://, which is how the desktop and Android apps load them).
 * A count of files proves nothing about either shape: FORGE's published APK held 96 packs with
 * neither en.json nor ar.json and Arabic had nothing to load on the device. So this gate reads the
 * page's own language list, then asks the artifact for each code in it, and compares the inline
 * Arabic table against the inline English one key by key.
 *
 * Usage: node tools/release/prism-packs-gate.mjs <dir>            (dir holds index.html + i18n/)
 *        node tools/release/prism-packs-gate.mjs <dir> --no-js    (site zips carry .json only)
 * Exit 0 only when every offered language resolves in that artifact.
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const wantJs = !process.argv.includes('--no-js');
if (!dir) { console.error('FAIL: usage: prism-packs-gate.mjs <dir> [--no-js]'); process.exit(2); }

const page = path.join(dir, 'index.html');
if (!fs.existsSync(page)) { console.error(`FAIL: ${page} does not exist, so there is no page to read a language list from`); process.exit(1); }
const html = fs.readFileSync(page, 'utf8');

const wlM = html.match(/const WL="([^"]+)"/);
if (!wlM) { console.error('FAIL: index.html carries no const WL="..." language list, so nothing can be compared'); process.exit(1); }
const WL = wlM[1].trim().split(/\s+/);
if (WL.length < 2) { console.error(`FAIL: the language list parsed as ${WL.length} codes, which cannot be right`); process.exit(1); }

/* --- the two inline tables: find the object, brace-match it, then read its top-level keys --- */
function sliceObject(src, startIdx) { // startIdx points at '{'
  let depth = 0, i = startIdx, q = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '\\') { i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(startIdx, i + 1); }
  }
  return null;
}
function topKeys(objSrc) {
  const keys = [];
  let depth = 0, q = null;
  for (let i = 0; i < objSrc.length; i++) {
    const c = objSrc[i];
    if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{' || c === '[') { depth++; continue; }
    if (c === '}' || c === ']') { depth--; continue; }
    if (depth === 1 && /[A-Za-z_$]/.test(c) && (i === 0 || /[{,\s]/.test(objSrc[i - 1]))) {
      const m = /^[A-Za-z_$][\w$]*/.exec(objSrc.slice(i));
      if (m) { keys.push(m[0]); i += m[0].length - 1; }
    }
  }
  return keys;
}
const i18nAt = html.indexOf('const I18N={');
if (i18nAt < 0) { console.error('FAIL: index.html carries no const I18N={...} table'); process.exit(1); }
const i18nSrc = sliceObject(html, html.indexOf('{', i18nAt));
if (!i18nSrc) { console.error('FAIL: the inline I18N table could not be brace-matched'); process.exit(1); }
function inlineTable(code) {
  const at = i18nSrc.search(new RegExp(`(^|[{,\\s])${code}\\s*:\\s*\\{`));
  if (at < 0) return null;
  const open = i18nSrc.indexOf('{', at);
  const body = sliceObject(i18nSrc, open);
  return body ? topKeys(body) : null;
}
const en = inlineTable('en'), ar = inlineTable('ar');
if (!en || en.length === 0) { console.error('FAIL: the inline English table is missing or empty'); process.exit(1); }
if (!ar || ar.length === 0) { console.error('FAIL: the inline Arabic table is missing or empty - Arabic is not a pack in this product, it is this table'); process.exit(1); }

let fails = 0;
const fail = (m) => { console.error('FAIL: ' + m); fails++; };

/* --- 1. the inline Arabic table covers every key the inline English table has --- */
const arSet = new Set(ar);
const missingAr = en.filter(k => !arSet.has(k));
if (missingAr.length) fail(`the inline Arabic table is missing ${missingAr.length} of the ${en.length} English keys: ${missingAr.slice(0, 12).join(', ')}`);
const extraAr = ar.filter(k => !new Set(en).has(k));
console.log(`inline tables: en ${en.length} keys, ar ${ar.length} keys, ar missing ${missingAr.length}, ar extra ${extraAr.length}`);

/* --- 2. every other code in the page's own list has its pack in this artifact --- */
const packs = WL.filter(c => c !== 'en' && c !== 'ar');
const i18nDir = path.join(dir, 'i18n');
const missing = [];
for (const c of packs) {
  const j = path.join(i18nDir, c + '.json');
  if (!fs.existsSync(j) || fs.statSync(j).size === 0) missing.push(c + '.json');
  if (wantJs) {
    const s = path.join(i18nDir, c + '.js');
    if (!fs.existsSync(s) || fs.statSync(s).size === 0) missing.push(c + '.js');
  }
}
if (missing.length) fail(`${missing.length} pack file(s) the page offers are not in this artifact: ${missing.slice(0, 12).join(', ')}`);

/* --- 3. the key count in a pack has to match the English source it translates --- */
let thin = [];
for (const c of packs) {
  const j = path.join(i18nDir, c + '.json');
  if (!fs.existsSync(j)) continue;
  try {
    const pack = JSON.parse(fs.readFileSync(j, 'utf8'));
    const n = Object.keys(pack).length;
    if (n < en.length) thin.push(`${c}:${n}/${en.length}`);
  } catch (e) { fail(`i18n/${c}.json is not readable JSON (${e.message})`); }
}
if (thin.length) fail(`${thin.length} pack(s) carry fewer keys than the English source: ${thin.slice(0, 12).join(', ')}`);

console.log(`languages offered: ${WL.length} (${packs.length} packs + inline en/ar); packs checked in ${i18nDir}${wantJs ? ' (.json and .js)' : ' (.json)'}`);
if (fails) { console.error(`FAIL: ${fails} assertion(s) above did not hold`); process.exit(1); }
console.log('PASS: every language the page offers is readable from this artifact, and Arabic covers the English key set');
