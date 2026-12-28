#!/usr/bin/env node
/* How many locales each product actually has, counted from its packs rather than from its intentions.

 * WHY. The site says every app ships in 98 site languages. A pack file existing is not that claim: a pack can be
 * missing keys the app asks for (which fall back to English on screen), and it can carry every key while every
 * value is the English key - "English with a different label", which is the failure mode worse than missing,
 * because a missing locale is visibly missing and a mislabelled one looks done.
 *
 * WHAT IT COUNTS. Per locale: keys, missing against the product's English source, and cells whose value is the
 * English key itself (with the allowance for words every language keeps: no letters, a placeholder, a number and
 * its unit, or one of the fleet's own names). A locale is:
 *   complete        every key the English source has is present
 *   translating     fewer than half of its answers are the English key
 * A locale that is complete and translating is done. Complete and not translating is English with a different
 * label. Not complete is short, and the number of missing keys is printed.
 *
 * Usage: node tools/release/i18n-locale-census.mjs [--tree <dir>]... [--json]
 * Exit 0 always - this is a count, not a gate. Exit 3 when no pack was readable, because a census of nothing is
 * not a census of zero.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eonAndroidPacks } from './eon-tree.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const treesArg = [];
for (let i = 0; i < argv.length; i += 1) if (argv[i] === '--tree') treesArg.push(argv[i + 1]);

const PRODUCTS = [
  ['LUCID', 'lucid-web/i18n'],
  ['PRISM', 'prism/desk-src/app/i18n'],
  ['CORTEX site', 'cortex/site-src/public/i18n'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n'],
  ['EON web', 'eon-web/i18n'],
  ['EON android', eonAndroidPacks()],
  ['IDENT', 'ident-web/i18n'],
  ['SENTRIX android', 'android/sentrix/assets/i18n'],
  ['SENTRIX desk', 'sentrix-desk-src/public/i18n'],
  /* TWO TREES THAT HOLD PACKS AND WERE SWEPT BY NOTHING. Measured 2026-12-28: ferry/page/i18n carries 98
   * pack files and redline-site/i18n carries its own set, and neither appeared here, so both were counted
   * by no census and filled by no route. A pair is only added when the directory is in this tree - see
   * NO_PACKS below for the products where it is not. */
  ['FERRY', 'ferry/page/i18n'],
  ['REDLINE site', 'redline-site/i18n'],
];

/* PRODUCTS IS A LIST OF PAIRS, NOT A LIST OF NAMES, AND THAT IS WHY THIS GAP LASTED. A product can be in the
 * fleet and still have nothing here to count: either its packs are served from a source that is not in this
 * repository, or it has no packs at all and its strings are inline. Unioning a list of names into PRODUCTS
 * cannot fix that - a bare name has no directory, and a pair pointing at nothing reports COULD-NOT-RUN, which
 * reads like a broken tree instead of a product with no packs. So they are named here instead, with what was
 * measured, and the census prints them as NO PACKS rather than pretending to read them.
 *
 * Measured 2026-12-28 EET, per product:
 *   FORGE       no i18n directory anywhere in this tree (forge-desk-src, forge-android-src, forge-functions
 *               all checked), yet https://aethonforge.pages.dev/i18n/ar.json answers 200 with a real pack -
 *               its packs ship from a source that is not in this repository, the same shape as datumhq.
 *   HUB         no directory in this tree at all.
 *   AL-MAHDY    almahdy-store-src holds no packs; https://almahdy-store.pages.dev/i18n/ar.json answers 404.
 *   AL-HAYAT    alhayat-room and alhayat-room-desktop hold no packs; the worker's /i18n/ar.json answers 404.
 *   DATUM TV    datum-tv/web holds no packs; /i18n/ar.json answers the SPA's HTML, not a pack.
 * A product listed here is not "untranslated" - it is unmeasured, and this line is where that is said out loud.
 */
const NO_PACKS = [
  ['FORGE', 'no i18n directory in this tree; its packs are served from a source this repository does not hold'],
  ['HUB', 'no directory in this tree'],
  ['AL-MAHDY', 'no packs in almahdy-store-src and /i18n/ar.json answers 404 on its host'],
  ['AL-HAYAT ROOM', 'no packs in alhayat-room or alhayat-room-desktop and /i18n/ar.json answers 404 on its host'],
  ['DATUM TV', 'no packs in datum-tv/web; /i18n/ar.json answers the SPA HTML, not a pack'],
];

/* The same two facts the fill uses to choose a route, read from the same file, so the census and the fill cannot
 * disagree about which locales need the expensive route. */
const M2M_DOC = JSON.parse(fs.readFileSync(path.join(root, 'tools/release/m2m100-languages.json'), 'utf8'));
const bare = (c) => (/^zh-TW$/i.test(c) ? c : (c.includes('-') ? c.split('-')[0] : c));
const doorCode = (c) => (M2M_DOC.aliases || {})[bare(c)] || bare(c);
const routeOf = (c) => (M2M_DOC.languages.includes(doorCode(c)) ? 'm2m' : 'instruct');

const FLEET = ['lucid', 'prism', 'cortex', 'eon', 'nur', 'sentrix', 'ident', 'redline', 'aethon', 'datum', 'ahly', 'alhayat'];
const sameWord = (k) => {
  const t = String(k).trim();
  if (!t || !/[A-Za-z]/.test(t)) return true;
  if (/^\{[^}]*\}$/.test(t)) return true;
  if (FLEET.includes(t.toLowerCase())) return true;
  return /^[\d.,\s]+\s*[A-Za-z%°]{0,4}$/.test(t);
};

/* Two shapes in this fleet: <code>.json, and <code>.js holding window.XTR["<code>"] = {...}. */
const CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
function objectIn(src) {
  let best = null, bestKeys = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] !== '{') continue;
    let depth = 0, inStr = false, q = '', esc = false, end = -1;
    for (let j = i; j < src.length; j += 1) {
      const c = src[j];
      if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === q) inStr = false; continue; }
      if (c === '"' || c === "'") { inStr = true; q = c; continue; }
      if (c === '{') depth += 1;
      else if (c === '}') { depth -= 1; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) continue;
    let j2 = null;
    try { j2 = JSON.parse(src.slice(i, end + 1)); } catch { continue; }
    if (!j2 || typeof j2 !== 'object' || Array.isArray(j2)) continue;
    const n = Object.keys(j2).length;
    if (n > bestKeys) { bestKeys = n; best = j2; }
    if (best === null) best = j2;
    i = end;
  }
  return best;
}

const read = (file) => {
  const raw = fs.readFileSync(file, 'utf8');
  return file.endsWith('.js') ? objectIn(raw) : JSON.parse(raw);
};

function census(dir) {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => /\.(json|js)$/.test(f) && CODE.test(f.replace(/\.(json|js)$/, '')));
  const packs = {};
  for (const f of files) {
    const code = f.replace(/\.(json|js)$/, '');
    try {
      const j = read(path.join(dir, f));
      if (j && typeof j === 'object') packs[code] = j;
    } catch { /* an unreadable pack is counted as unreadable below */ }
  }
  const codes = Object.keys(packs);
  if (!codes.length) return null;
  /* The English source is the en pack when there is one. EON keeps none - English lives in its code - so the
   * union of every key the packs carry is the best available statement of what the product asks for, and that
   * limit is printed rather than hidden. */
  const en = packs.en || packs['en-US'] || null;
  const biggest = Math.max(...codes.map((c) => Object.keys(packs[c]).length));
  /* An en pack that is empty or a fraction of the others is not the English source - LUCID's is deliberately
   * window.LUCIDTR['en'] = {} because English is the key text, and SENTRIX's desk en holds two keys. Trusting it
   * made 104 empty-key LUCID packs read as done. Below half the largest pack, the union of every key any pack
   * carries is the better statement of what the product asks for, and the line says which one was used. */
  const useEn = en && Object.keys(en).length * 2 >= biggest && Object.keys(en).length > 0;
  const keys = useEn ? Object.keys(en) : [...new Set(codes.flatMap((c) => Object.keys(packs[c])))];
  const rows = codes.filter((c) => c !== 'en').map((code) => {
    const p = packs[code];
    const missing = keys.filter((k) => !(k in p)).length;
    const answered = keys.filter((k) => k in p);
    const translated = answered.filter((k) => !sameWord(k) && String(p[k]) !== k).length;
    const englishOnly = answered.length - translated - answered.filter(sameWord).length;
    /* Two questions, counted apart: is it short of keys, and is what it carries actually translated. Merging them
     * hid LUCID's sn-ZW - a pack that is both short and three quarters English - inside the "short" list. */
    const englishShare = answered.length ? englishOnly / answered.length : 0;
    const mostlyEnglish = answered.length > 0 && englishShare >= 0.5;
    const state = missing > 0 ? 'short' : (mostlyEnglish ? 'english' : 'done');
    return { code, keys: Object.keys(p).length, missing, translated, englishOnly, englishShare, mostlyEnglish, state, route: routeOf(code) };
  });
  return { keys: keys.length, source: useEn ? 'en pack' : 'union of every pack (the en pack here is empty or a fraction of the rest)', rows };
}

const targets = treesArg.length ? treesArg.map((d) => [d, d]) : PRODUCTS;
const out = [];
let readPacks = 0;
for (const [name, dir] of targets) {
  const c = census(path.join(root, dir));
  if (!c) { out.push({ product: name, dir, readable: false }); continue; }
  readPacks += c.rows.length;
  const done = c.rows.filter((r) => r.state === 'done');
  const english = c.rows.filter((r) => r.state === 'english');
  const short = c.rows.filter((r) => r.state === 'short');
  const echo = c.rows.filter((r) => r.mostlyEnglish);
  out.push({ product: name, dir, readable: true, keys: c.keys, source: c.source, locales: c.rows.length,
    done: done.length, english: english.map((r) => r.code + ' ' + r.translated + '/' + (r.translated + r.englishOnly)),
    echo: echo.map((r) => r.code + ' ' + r.translated + '/' + (r.translated + r.englishOnly) + (r.missing ? ' (-' + r.missing + ' keys)' : '')),
    missingOnM2M: c.rows.filter((r) => r.route === 'm2m').reduce((a, r) => a + r.missing, 0),
    missingOnInstruct: c.rows.filter((r) => r.route === 'instruct').reduce((a, r) => a + r.missing, 0),
    short: short.map((r) => r.code + ' -' + r.missing), rows: c.rows });
}
for (const [name, why] of NO_PACKS) out.push({ product: name, dir: null, readable: false, why });
if (readPacks === 0) { console.error('COULD-NOT-RUN: no pack was readable in any tree named, so nothing was counted'); process.exit(3); }

if (argv.includes('--json')) {
  console.log(JSON.stringify(out, null, 1));
} else {
  console.log(`counted ${readPacks} locale pack(s) across ${out.filter((o) => o.readable).length} product tree(s)\n`);
  for (const o of out) {
    if (!o.readable) {
      console.log(o.why ? `${o.product.padEnd(16)} NO PACKS: ${o.why}` : `${o.product.padEnd(16)} COULD-NOT-RUN: ${o.dir} is not here`);
      continue;
    }
    console.log(`${o.product.padEnd(16)} ${String(o.locales).padStart(3)} locales of ${o.keys} keys (source: ${o.source})`);
    console.log(`${''.padEnd(16)} done ${o.done} | English with a different label ${o.english.length} | short ${o.short.length} ` +
      `(missing cells: ${o.missingOnM2M} on the cheap route, ${o.missingOnInstruct} on instruct)`);
    if (o.echo.length) console.log(`${''.padEnd(16)} English with a different label (>= half their answers are the English key): ${o.echo.slice(0, 12).join(', ')}${o.echo.length > 12 ? ' ...' : ''}`);
    if (o.short.length) console.log(`${''.padEnd(16)} short: ${o.short.slice(0, 12).join(', ')}${o.short.length > 12 ? ' ...' : ''}`);
  }
  const tot = out.filter((o) => o.readable).reduce((a, o) => ({ d: a.d + o.done, e: a.e + o.echo.length, s: a.s + o.short.length, n: a.n + o.locales }), { d: 0, e: 0, s: 0, n: 0 });
  console.log(`\nacross every product: ${tot.d} of ${tot.n} locale packs are complete and translating; ${tot.s} are short of keys; ` +
    `${tot.e} are English with a different label, whether or not they are also short`);
}
