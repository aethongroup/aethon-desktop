#!/usr/bin/env node
// Prove what SENTRIX can actually render.
//
//   node tools/i18n/check-packs.mjs --src <index.html> --dir <i18n dir>
//
// Fails when the language picker offers a language with no pack (the picker is built from PACKS in
// the page), when a pack is missing strings the page asks for, when a pack's own key count does not
// match its strings, or when a pack is more than 10% identical to the English it claims to translate.
// Counts the way the fleet counts: a string is translated only when it is present and not
// byte-identical to the English.
import fs from 'node:fs';
import path from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };
const src = arg('src'), dir = arg('dir');
if (!src || !dir) { console.error('usage: check-packs.mjs --src <index.html> --dir <i18n dir>'); process.exit(2); }
const html = fs.readFileSync(src, 'utf8');

const m = /const PACKS=\[([^\]]*)\]/.exec(html);
if (!m) { console.log('FAIL: the page has no PACKS list, so the picker cannot be checked against the files'); process.exit(1); }
const offered = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'));
const keys = Object.keys(en.strings);
const problems = [];

for (const c of offered) if (!files.includes(c)) problems.push(`the picker offers ${c}, but i18n/${c}.json is not in the build`);
for (const f of files) if (f !== 'en' && f !== 'ar' && !offered.includes(f)) problems.push(`i18n/${f}.json ships but the picker never offers ${f}`);

let total = 0, translated = 0;
for (const c of offered) {
  const pack = JSON.parse(fs.readFileSync(path.join(dir, c + '.json'), 'utf8'));
  const strings = pack.strings || {};
  const have = keys.filter((k) => k in strings);
  const same = have.filter((k) => strings[k] === k);
  const real = have.length - same.length;
  total += keys.length; translated += real;
  const ratio = keys.length ? real / keys.length : 0;
  console.log(`${c}: ${real}/${keys.length} translated (${(ratio * 100).toFixed(1)}%), ${keys.length - have.length} missing, ${same.length} identical to English, reviewed=${!!(pack._meta || {}).reviewed}`);
  if (keys.length - have.length) problems.push(`${c} is missing ${keys.length - have.length} strings the page asks for`);
  if (ratio < 0.9) problems.push(`${c} translates only ${(ratio * 100).toFixed(1)}% of the page`);
  if (pack._meta && pack._meta.keys !== Object.keys(strings).length) problems.push(`${c}: _meta.keys says ${pack._meta.keys} but the file holds ${Object.keys(strings).length}`);
}
if (problems.length) { console.log('\nFAIL'); for (const p of problems) console.log('  -', p); process.exit(1); }
console.log(`\nPASS: the picker offers ${offered.join(', ')} and every one of them ships a pack; ${translated}/${total} strings translated across them`);
