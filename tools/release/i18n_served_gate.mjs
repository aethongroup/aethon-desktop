#!/usr/bin/env node
/* Every locale that PRISM offers, measured against the strings PRISM asks for. A release fails when
 * any offered locale is short.
 *
 * The reference is the app's own asked-key list: every English string an inline I18N.en identifier
 * resolves to, plus the sub-strings of object-valued identifiers. Not a key count, not a neighbouring
 * pack, not a checkout in the repo. A pack's own key count proves nothing: the twelve packs that
 * arrived on 2026-12-08 were 556 keys each and every one of them was missing the same seven strings
 * the app had started asking for after that set was cut.
 *
 * The file measured is the one that will be served (the app directory that is deployed), and --url
 * measures the live site instead, which is the only copy a person actually receives.
 *
 * Run: node tools/release/i18n_served_gate.mjs [app dir] [--url https://site] [--max-report N]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const url = opt('--url');
const maxReport = Number(opt('--max-report') || 3);
const app = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || 'prism/desk-src/app';

const read = async (rel) => {
  if (!url) return fs.readFileSync(path.join(app, rel), 'utf8');
  const r = await fetch(url.replace(/\/$/, '') + '/' + rel, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${rel}: http ${r.status}`);
  return await r.text();
};

const html = await read('index.html');
const wl = /const WL="([^"]+)"/.exec(html);
if (!wl) { console.error('FAIL: the page has no WL language list'); process.exit(1); }
const offered = wl[1].split(' ').filter(Boolean);

const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();

/* The asked list, as the app asks it. */
const asked = new Map();               // english string -> identifier that asks for it
for (const k of Object.keys(inline.en)) {
  const v = inline.en[k];
  if (typeof v === 'string') { if (!asked.has(v)) asked.set(v, k); }
  else if (v && typeof v === 'object') for (const kk in v) if (!asked.has(v[kk])) asked.set(v[kk], k + '.' + kk);
}
const askedKeys = [...asked.keys()];

/* The inline languages carry their own identifiers, so they are measured on identifiers. */
const inlineShort = [];
for (const code of ['en', 'ar']) {
  const dict = inline[code] || {};
  const missing = Object.keys(inline.en).filter((k) => {
    const v = dict[k];
    if (typeof inline.en[k] === 'object') return !v || typeof v !== 'object';
    return typeof v !== 'string' || !v.trim();
  });
  if (missing.length) inlineShort.push([code, missing]);
}

const rows = [];
for (const code of offered) {
  if (code === 'en' || code === 'ar') continue;         // inline, measured above
  let pack;
  try { pack = JSON.parse(await read(`i18n/${code}.json`)); }
  catch (e) { rows.push({ code, error: String(e.message || e), missing: ['<pack unreadable>'], total: askedKeys.length }); continue; }
  const missing = askedKeys.filter((k) => { const v = pack[k]; return !(typeof v === 'string' && v.trim()); });
  rows.push({ code, missing, total: askedKeys.length, keys: Object.keys(pack).length });
}

const short = rows.filter((r) => r.error || r.missing.length);
console.log(`asked strings: ${askedKeys.length} (from ${Object.keys(inline.en).length} identifiers)`);
console.log(`languages offered: ${offered.length} (2 inline, ${rows.length} file-backed)`);
for (const [code, missing] of inlineShort) console.log(`  inline ${code}: ${missing.length} identifier(s) short -> ${missing.slice(0, maxReport).join(', ')}`);
for (const r of rows) {
  if (!r.error && !r.missing.length) continue;
  if (r.error) { console.log(`  ${r.code}: FAIL pack unreadable (${r.error})`); continue; }
  const more = r.missing.length > maxReport ? ` and ${r.missing.length - maxReport} more` : '';
  console.log(`  ${r.code}: ${r.missing.length}/${r.total} asked strings missing -> ${r.missing.slice(0, maxReport).map((k) => JSON.stringify(k)).join(', ')}${more}`);
}
const complete = rows.filter((r) => !r.error && !r.missing.length).length;
console.log(`complete: ${complete}/${rows.length} file-backed locales, ${inlineShort.length === 0 ? 'both inline locales whole' : 'inline locales short'}`);
if (short.length || inlineShort.length) {
  console.error(`FAIL [i18n served]: ${short.length + inlineShort.length} offered locale(s) short of the asked list - a release must not ship them`);
  process.exit(1);
}
console.log('VERDICT PASS [i18n served]');
