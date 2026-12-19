#!/usr/bin/env node
/* Generate app/i18n/index.json: the list of languages this app can actually be in.

   Why this exists. The language picker used to read a hand-kept array of 98 codes, and a code with
   no pack behind it is a language the app cannot be in: the person picks it, the pack fails to load
   and the interface stays English while the picker says otherwise. The list is a fact about the
   packs on disk, so it is generated from them rather than typed, and regenerating it is the only way
   to change it.

   Run after adding or removing a pack:  node tools/gen-lang-manifest.mjs
*/
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(process.cwd(), 'app', 'i18n');
/* A locale code, not any file that parses. PRISM's directory also holds terms.json - a glossary the
   translator reads, not a pack - and treating it as a language made this generator exit 3 on a clean
   tree with "no name for terms": a gate nobody could pass, which is how a rule stops being run. The
   same rule is written beside the daily fill (tools/release/i18n-daily-fill.mjs:146), for the same
   reason, after it counted 637 phantom cells there. */
const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const NOT_A_PACK = new Set(['index', 'terms', 'keys', 'glossary', 'meta']);
const codes = fs.readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .filter((c) => !NOT_A_PACK.has(c) && LOCALE.test(c))
  .sort();
if (!codes.length) {
  console.error('no packs in ' + dir + ': refusing to write a manifest that says the app has no languages');
  process.exit(3);
}
/* Arabic is written into app/index.html by hand, not as a pack, so it is named here and nowhere else. */
const inline = ['ar'];
const languages = [...new Set([...codes, ...inline])].sort();
/* The name of each language in its own script. It is not asked of the device: Intl.DisplayNames answers
   from whatever ICU data that runtime happens to carry, and where the data is missing it silently
   returns the English exonym, so an Armenian picker read "Armenian" on a machine without hy. The names
   come from tools/i18n/lang-names.json, which is generated from CLDR (the data ICU is built from) and
   checked in, and every picker in the repo reads that one table. */
const namesSrc = path.join(process.cwd(), '..', '..', 'tools', 'i18n', 'lang-names.json');
if (!fs.existsSync(namesSrc)) {
  console.error('missing ' + namesSrc + ': run node tools/i18n/gen-lang-names.mjs --cldr <cldr dir> first, because a picker with no names shows codes');
  process.exit(3);
}
const doc = JSON.parse(fs.readFileSync(namesSrc, 'utf8'));
const table = doc.names || {};
/* A code with a region gets the region named in its own language when the same language is offered
   twice, so zh-CN and zh-TW do not both read 中文 and leave the person guessing. */
const regional = doc.regional || {};
const names = {};
const unnamed = [];
for (const c of languages) {
  const base = String(c).toLowerCase().split('-')[0];
  const e = table[base];
  if (regional[c]) names[c] = regional[c];
  else if (e && e.native) names[c] = e.native;
  else unnamed.push(c);
}
if (unnamed.length) {
  console.error('no name for ' + unnamed.join(', ') + ': add them to tools/i18n/lang-name-exceptions.json and regenerate lang-names.json');
  process.exit(3);
}
const out = {
  generated: 'tools/gen-lang-manifest.mjs',
  note: 'Every language the app can be in: one entry per pack on disk, plus the inline dictionaries. names carries each language in its own script, from tools/i18n/lang-names.json (CLDR).',
  languages,
  inline,
  names,
};
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(out, null, 1) + '\n');
console.log('wrote app/i18n/index.json with ' + languages.length + ' languages (' + codes.length + ' packs, inline ' + inline.join(',') + ')');
