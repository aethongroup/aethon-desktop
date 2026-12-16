#!/usr/bin/env node
/* Two scans over every pack, both of which find shipped defects without a native reader and without a model call.
 *
 * 1. Collapsed polarity. Keys whose English differs only by a polarity word (on/off, show/hide, light/dark) must not
 *    carry the same string in a pack. When they do, one state reads as the other - a reversal that looks like working
 *    software. This is the scan that found f_off reading as f_on in Igbo and OFF reading as ON in Frisian.
 *    LIMIT, and it has to be stated whenever this reports: it finds collapses. A reversal where the two words differ
 *    in spelling is invisible to it.
 *
 * 2. Copied value. A cell whose value is exactly another cell's value in the same pack, where the English differs and
 *    the two English strings are not synonyms, plurals or the same words reordered. Igbo had four of those with the
 *    meaning lost (Dark mode carrying the word for Theme) and several benign repeats (Settings three times), so the
 *    check has to say which is which instead of flagging every repeat.
 *
 *   node tools/release/i18n-polarity-scan.mjs --dir lucid-web/i18n --lang en --shape lucid
 *   node tools/release/i18n-polarity-scan.mjs --dir cortex/site-src/public/i18n --lang en --shape json
 *   node tools/release/i18n-polarity-scan.mjs --dir stash-android-src/app/assets/locales --lang en --shape properties
 *   node tools/release/i18n-polarity-scan.mjs --dir lang --lang en --shape json --out /tmp/orion-polarity.json
 *
 * Exit 0 when it ran, 3 when it read nothing - a scan that found no packs must not read as a clean product.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const DIR = opt('dir');
const LANG = opt('lang', 'en');
const SHAPE = opt('shape', 'json');
const OUT = opt('out', '');
const PRODUCT = opt('product', path.basename(path.dirname(DIR || '.')));
if (!DIR) { console.error('FAIL: --dir is required'); process.exit(2); }

const PAIRS = [
  ['on', 'off'], ['enable', 'disable'], ['enabled', 'disabled'], ['show', 'hide'], ['shown', 'hidden'],
  ['open', 'close'], ['opened', 'closed'], ['before', 'after'], ['online', 'offline'], ['visible', 'hidden'],
  ['add', 'remove'], ['add', 'delete'], ['start', 'stop'], ['always', 'never'], ['unlimited', 'limited'],
  ['public', 'private'], ['success', 'fail'], ['success', 'error'], ['increase', 'decrease'], ['up', 'down'],
  ['left', 'right'], ['max', 'min'], ['maximum', 'minimum'], ['yes', 'no'], ['allow', 'block'], ['allow', 'deny'],
  ['lock', 'unlock'], ['locked', 'unlocked'], ['play', 'pause'], ['expand', 'collapse'], ['expanded', 'collapsed'],
  ['full', 'empty'], ['true', 'false'], ['automatic', 'manual'], ['import', 'export'], ['download', 'upload'],
  ['above', 'below'], ['first', 'last'], ['new', 'old'], ['previous', 'next'], ['day', 'night'], ['light', 'dark'],
  ['push', 'pull'], ['sign in', 'sign out'], ['log in', 'log out'], ['mute', 'unmute'], ['in', 'out'],
  ['connected', 'disconnected'], ['active', 'inactive'], ['mounted', 'unmounted'], ['with', 'without'],
];

function loadProperties(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const s = line.trimEnd();
    if (!s.trim() || s.trimStart()[0] === '#' || s.trimStart()[0] === '!') continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    out[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  return out;
}
function loadLucid(p) {
  const t = fs.readFileSync(p, 'utf8');
  const m = t.indexOf('window.LUCIDTR[');
  if (m < 0) return null;
  let i = t.indexOf('=', m); i = t.indexOf('{', i);
  let d = 0, j = i;
  while (j < t.length) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) break; } j++; }
  try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
}
function loadEon(p) {
  const t = fs.readFileSync(p, 'utf8');
  const m = t.match(/window\.EONTR\s*=\s*(\{[\s\S]*\});?\s*$/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}
function loadPack(file) {
  try {
    if (SHAPE === 'properties') return loadProperties(file);
    if (SHAPE === 'lucid') return loadLucid(file);
    if (SHAPE === 'eon') return loadEon(file);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { return null; }
}

const ext = SHAPE === 'properties' ? '.properties' : SHAPE === 'lucid' ? '.js' : SHAPE === 'eon' ? '.js' : '.json';
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(ext) && !f.startsWith(LANG + '.') && !/^index\./.test(f));
if (!files.length) { console.log('FAIL: no pack read in ' + DIR + ' (shape ' + SHAPE + ')'); process.exit(3); }
/* LUCID's packs are positional objects keyed by the English string, and the English list lives beside them in
   i18n-src.json rather than in a pack of its own - reading en.js there found nothing and reported a clean product,
   which is the failure mode this whole lane exists to avoid. */
let en = loadPack(path.join(DIR, LANG + ext));
if (SHAPE === 'lucid') {
  try {
    const src = JSON.parse(fs.readFileSync(path.join(DIR, '..', 'i18n-src.json'), 'utf8'));
    const ks = src.keys || src;
    if (Array.isArray(ks) && ks.length) en = Object.fromEntries(ks.map((k) => [k, k]));
  } catch (e) {}
}
if (!en || !Object.keys(en).length) { console.log('FAIL: the ' + LANG + ' reference does not parse in ' + DIR + ' (' + (en ? 'empty' : 'missing') + ')'); process.exit(3); }

const norm = (s) => String(s).toLowerCase().replace(/[.!:;,…]+$/g, '').replace(/\s+/g, ' ').trim();
const words = (s) => norm(s).split(' ').filter(Boolean);
/* Benign repeats: the same English once case, punctuation, plurality and word order are set aside. Anything else is a
   value that was copied from a neighbour and lost its meaning. */
function sameEnglish(a, b) {
  if (norm(a) === norm(b)) return true;
  const wa = words(a).map((w) => w.replace(/s$/, '')), wb = words(b).map((w) => w.replace(/s$/, ''));
  if (wa.join(' ') === wb.join(' ')) return true;
  if (wa.slice().sort().join(' ') === wb.slice().sort().join(' ')) return true;
  return false;
}

/* The pair list, built from the reference: two keys whose English differs only by a polarity word. */
const keys = Object.keys(en);
const pairs = [];
for (const [a, b] of PAIRS) {
  const reA = new RegExp('\\b' + a.replace(/ /g, '\\s+') + '\\b', 'i');
  const reB = new RegExp('\\b' + b.replace(/ /g, '\\s+') + '\\b', 'i');
  for (const k1 of keys) {
    const v1 = String(en[k1]);
    if (!reA.test(v1)) continue;
    const twin = norm(v1.replace(reA, b));
    for (const k2 of keys) {
      if (k2 === k1) continue;
      if (norm(String(en[k2])) === twin) pairs.push([k1, k2, a, b]);
    }
  }
}

const collapses = [], copied = [];
let packsRead = 0, cellsSeen = 0;
for (const f of files) {
  const code = f.slice(0, -ext.length);
  const pack = loadPack(path.join(DIR, f));
  if (!pack) continue;
  packsRead++;
  cellsSeen += Object.keys(pack).length;
  for (const [k1, k2, a, b] of pairs) {
    const v1 = pack[k1], v2 = pack[k2];
    if (v1 && v2 && norm(v1) === norm(v2)) collapses.push({ locale: code, key: k1, key_opposite: k2, value: v1, pair: a + '/' + b });
  }
  const byValue = new Map();
  for (const [k, v] of Object.entries(pack)) {
    const nv = norm(v);
    if (!nv) continue;
    if (!byValue.has(nv)) byValue.set(nv, []);
    byValue.get(nv).push(k);
  }
  for (const [nv, ks] of byValue) {
    if (ks.length < 2) continue;
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        const a1 = en[ks[i]], b1 = en[ks[j]];
        if (a1 === undefined || b1 === undefined) continue;
        if (sameEnglish(a1, b1)) continue;
        copied.push({ locale: code, key: ks[i], key_same_value: ks[j], value: pack[ks[i]], english_a: a1, english_b: b1 });
      }
    }
  }
}

const byLocale = {};
for (const c of collapses) byLocale[c.locale] = (byLocale[c.locale] || 0) + 1;
const copiedByLocale = {};
for (const c of copied) copiedByLocale[c.locale] = (copiedByLocale[c.locale] || 0) + 1;

console.log('read ' + packsRead + ' pack(s) of ' + files.length + ' found in ' + DIR + ' (' + SHAPE + ' shape), ' + cellsSeen + ' cells, ' + pairs.length + ' opposite-meaning key pair(s) built from the ' + LANG + ' reference');
console.log('collapsed polarity pairs: ' + collapses.length + ' in ' + Object.keys(byLocale).length + ' locale(s) ' + JSON.stringify(Object.entries(byLocale).sort((a, b) => b[1] - a[1]).slice(0, 8)));
console.log('copied values (same value, different English, not a synonym): ' + copied.length + ' in ' + Object.keys(copiedByLocale).length + ' locale(s) ' + JSON.stringify(Object.entries(copiedByLocale).sort((a, b) => b[1] - a[1]).slice(0, 8)));
console.log('LIMIT: this finds a reversal only when the two states collapse to the same string. A reversal spelled differently is invisible to it, and a copied value is a suspicion until a reader of that language says which of the two keys it belongs to.');
if (OUT) {
  fs.writeFileSync(OUT, JSON.stringify({ product: PRODUCT, dir: DIR, shape: SHAPE, packs_read: packsRead, packs_found: files.length, cells: cellsSeen, pairs: pairs.length, collapses, copied }, null, 1) + '\n');
  console.log('written to ' + OUT);
}
process.exit(0);
