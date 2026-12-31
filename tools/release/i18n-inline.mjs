/* The app's words for the two languages the product carries inline.

   public/i18n/*.json holds the translated packs - 65 files, and none of them is en.json, because English and Arabic are
   written inline in public/app.js (the site's I18N literal, line 14). An app that read only the pack files would have no
   English to fall back to and no Arabic at all, so this takes those two dictionaries out of the product's own source
   instead of inventing them.

   It reads app.js, finds the literal, and evaluates exactly that text as a JavaScript object. Anything unexpected - no
   literal, no en, no ar, a dictionary that is not an object - exits non-zero with what it saw, because a silent empty
   dictionary would ship an app whose every screen shows key names. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) {
  console.error('usage: extract-i18n.mjs <public/app.js> <out dir>');
  process.exit(2);
}

const text = readFileSync(src, 'utf8');
const start = text.indexOf('const I18N = {');
if (start < 0) {
  console.error(`FAIL: ${src} carries no 'const I18N = {' literal, so there is no inline dictionary to take`);
  process.exit(1);
}
let i = text.indexOf('{', start), depth = 0, end = -1;
for (; i < text.length; i++) {
  const c = text[i];
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) {
  console.error(`FAIL: the I18N literal starting at byte ${start} never closes`);
  process.exit(1);
}

let dict;
try {
  dict = new Function(`return (${text.slice(text.indexOf('{', start), end)});`)();
} catch (e) {
  console.error(`FAIL: the I18N literal could not be read as an object: ${e.message}`);
  process.exit(1);
}

let wrote = 0;
for (const code of ['en', 'ar']) {
  const d = dict[code];
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    console.error(`FAIL: the inline I18N literal carries no '${code}' dictionary (it carries: ${Object.keys(dict).join(' ')})`);
    process.exit(1);
  }
  const keys = Object.keys(d);
  const empty = keys.filter(k => typeof d[k] !== 'string' || d[k] === '');
  if (keys.length < 50) {
    console.error(`FAIL: I18N.${code} holds ${keys.length} keys, which is too few to be the app's words`);
    process.exit(1);
  }
  if (empty.length) {
    console.error(`FAIL: I18N.${code} has ${empty.length} non-string or empty entries: ${empty.slice(0, 5).join(', ')}`);
    process.exit(1);
  }
  const dest = `${outDir}/${code}.json`;
  /* The site prefers a language's own pack file and falls back to the inline dictionary only when there is no pack
     (public/app.js: const dict = I18N[state.lang] || I18N.en). So a pack that already landed in the output directory
     wins, and this only fills the gap. */
  if (existsSync(dest) && Object.keys(JSON.parse(readFileSync(dest, 'utf8'))).length > 0) {
    console.log(`kept ${dest}: the product's own pack is already there and it is what the site reads first`);
    continue;
  }
  writeFileSync(dest, JSON.stringify(d, null, 2) + '\n');
  console.log(`wrote ${dest}: ${keys.length} keys from I18N.${code}`);
  wrote++;
}
console.log(`extracted ${wrote} dictionaries from ${src}`);
