/* LUCID's Arabic register gate: the app's Arabic is Modern Standard Arabic, hand-written, and the
 * Egyptian dialect pack is a separate, deliberately labelled option. This fails if dialect leaks into
 * the fusha pack or into the strings baked into app.js, and it proves itself by planting a dialect
 * sentence first - a green run without that proves only that the regex compiles.
 *
 * The marker list is the fleet's (from the EON gate) and is deliberately short: words with an
 * ordinary fusha reading are left out on purpose. "حاجة" means "need", "بقى" means "remained",
 * "فيه" means "in it". Adding a marker needs that question answered first.
 *
 * Usage: node tools/arabic-register-gate.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARKERS = ['دلوقتي','دلوقت','عايز','عاوز','كده','اللي','بتاع','بتاعة','بتاعك','بتاعتك','خليك','لسه','أوي','اوي','ازاي','عشان','علشان','مفيش','برضه','معاك','ليك','هتعمل','هتكون','هيحصل','بتشتغل','امتى','إمتى','جوه','بره','شوية','كتير','خالص','مش','عندك','منين','هيكون'];
const B = '[\\s،؛:.!؟()"\'–—\\-]';
const DIALECT = new RegExp('(^|' + B + ')(' + MARKERS.join('|') + ')(?=$|' + B + ')');

/* every Arabic string in the bundle: single- and double-quoted literals that contain Arabic letters */
export function arabicLiterals(src) {
  const re = /['"]([^'"\\]*[\u0600-\u06FF][^'"\\]*)['"]/g;
  const out = []; let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return [...new Set(out)];
}
export function dialectHits(strings) {
  return strings.filter(s => DIALECT.test(s));
}

const KEYS = JSON.parse(fs.readFileSync(path.join(root, 'lucid-web/i18n-src.json'), 'utf8')).keys;

function readPack(file, code) {
  const w = {};
  new Function('window', fs.readFileSync(file, 'utf8'))(w);
  const t = (w.LUCIDTR || {})[code];
  if (!t) throw new Error(`${file} does not export LUCIDTR['${code}']`);
  return t;
}

const fails = [];
const fusha = readPack(path.join(root, 'lucid-web/i18n/ar-SA.js'), 'ar-SA');
const fushaValues = Object.values(fusha);
if (fushaValues.length < KEYS.length) fails.push(`the fusha pack carries ${fushaValues.length} values - expected ${KEYS.length}`);
const missing = KEYS.filter(k => !(k in fusha));
if (missing.length) fails.push(`the fusha pack is missing ${missing.length} key(s), first: ${missing[0]}`);

const bundle = fs.readFileSync(path.join(root, 'lucid-web/app.js'), 'utf8');
const inline = arabicLiterals(bundle);
/* A count floor was the wrong control: it was set when app.js held ~160 literals and it fires on
   success, not on failure. A sentinel is a real control - a string that must be in this file, so a
   scanner pointed at the wrong file cannot pass by finding nothing wrong with nothing. */
const SENTINEL = 'العربية'; /* deliberately kept: a language name stays in its own script */
if (!inline.includes(SENTINEL)) fails.push(`the scanner did not find the sentinel ${SENTINEL} in app.js - it is looking at the wrong file`);
if (!inline.length) fails.push('no Arabic literals found in app.js at all - the scanner is looking at the wrong file');

/* the planted control: the dialect pack is real Egyptian Arabic, so the same scanner must reject it */
const dialect = Object.values(readPack(path.join(root, 'lucid-web/i18n/ar-EG.js'), 'ar-EG'));
const planted = path.join(os.tmpdir(), 'lucid-register-planted.json');
fs.writeFileSync(planted, JSON.stringify(['معلش، رسم الصور مشغول دلوقتي. جرّب تاني بعد شوية.']));
const control = dialectHits(JSON.parse(fs.readFileSync(planted, 'utf8')));
fs.unlinkSync(planted);
if (!control.length) fails.push('the planted dialect sentence was NOT flagged - the scanner is broken, not the pack clean');

const dialectInPack = dialectHits(dialect);
console.log(`control: planted dialect sentence flagged ${control.length ? 'yes' : 'NO'}`);
console.log(`dialect pack ar-EG: ${dialectInPack.length} of ${dialect.length} values carry a dialect marker (expected: many)`);
const fushaHits = dialectHits(fushaValues);
console.log(`fusha pack ar-SA: ${fushaHits.length} dialect value(s)` + (fushaHits.length ? ', first: ' + fushaHits[0] : ''));
const inlineHits = dialectHits(inline);
console.log(`app.js inline Arabic: ${inline.length} literals, ${inlineHits.length} dialect` + (inlineHits.length ? ', first: ' + inlineHits[0] : ''));
if (fushaHits.length) fails.push(`the fusha pack has ${fushaHits.length} dialect value(s), first: ${fushaHits[0]}`);
if (inlineHits.length) fails.push(`app.js carries ${inlineHits.length} dialect literal(s) that no pack can override, first: ${inlineHits[0]}`);
if (fails.length) { for (const f of fails) console.log('FAIL ' + f); process.exit(1); }
console.log('PASS: fusha pack and app.js are free of dialect markers, and the scanner was proven on a planted sentence');
