#!/usr/bin/env node
// Every language a picker in this repo can offer, named in its own script, from CLDR.
//
//   node tools/i18n/gen-lang-names.mjs --cldr /path/to/cldr-localenames-full/main
//   node tools/i18n/gen-lang-names.mjs --check
//   node tools/i18n/gen-lang-names.mjs --check --cldr /path/to/cldr-localenames-full/main
//
// Why: PRISM named its languages with Intl.DisplayNames at runtime, which is right only where the
// device happens to carry ICU data for that language. Measured on headless Chrome 157, 42 of 95 codes
// came back with the English exonym, so an Armenian picker read "Armenian"; on full-ICU node all 95
// returned endonyms. A picker that asks the device to name its own languages is the same class of bug
// as a hand-typed array: correct on the machine it was tested on. The names are generated here, once,
// from CLDR (the data ICU is built from), written into a file that is checked in, and read from there.
//
// Where a name comes from is recorded per entry, because "equals the English name" is only honest when
// CLDR itself says the two are the same word: `source: "cldr"` means CLDR's own locale data gave this
// name for the language, so an entry whose native name equals the English exonym is CLDR's statement,
// not a fallback. `source: "exception"` means CLDR has no self-entry for that code and the name is
// hand-entered with a stated reference, which is the only case a person typed a name here.
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const cldr = arg('cldr', null);
const check = process.argv.includes('--check');
const OUT = 'tools/i18n/lang-names.json';
const EXC = 'tools/i18n/lang-name-exceptions.json';
const CLDR_VERSION = '49.0.0';

// Every picker in the repo, and how to read its code list out of it.
const PICKERS = [
  { product: 'prism-desk', file: 'prism/desk-src/app/i18n/index.json', read: (s) => JSON.parse(s).languages },
  { product: 'cortex-desk', file: 'cortex/desk-src/app/i18n/index.json', read: (s) => JSON.parse(s).languages },
  {
    product: 'lucid-web',
    file: 'lucid-web/i18n.js',
    read: (s) => {
      const m = /window\.LUCID_LANGS = \[([\s\S]*?)\];/.exec(s);
      if (!m) throw new Error('no LUCID_LANGS table');
      return [...m[1].matchAll(/\['([^']+)'/g)].map((x) => x[1]);
    },
  },
];

// Codes CLDR renamed, so a picker using the old tag still gets a name.
const ALIAS = { jw: 'jv', in: 'id', iw: 'he', ji: 'yi', mo: 'ro', tl: null };

const codes = new Set();
const perPicker = {};   // product -> Set of codes, because a label only has to be unique in the list it appears in
const missingPickers = [];
for (const p of PICKERS) {
  if (!fs.existsSync(p.file)) { missingPickers.push(`${p.product}: ${p.file} not found`); continue; }
  perPicker[p.product] = new Set();
  for (const c of p.read(fs.readFileSync(p.file, 'utf8'))) { codes.add(String(c).trim()); perPicker[p.product].add(String(c).trim()); }
}
if (missingPickers.length) { console.error('FAIL: pickers that could not be read:\n  ' + missingPickers.join('\n  ')); process.exit(1); }
if (!codes.size) { console.error('FAIL: no language codes found in any picker'); process.exit(1); }

const base = (c) => String(c).toLowerCase().split('-')[0];
// The exceptions file grants a pass, so it may be absent - absent means nothing is excused and every
// code must have a CLDR name of its own, which is the stricter reading. It says so rather than
// defaulting in silence.
let exceptions = {};
if (fs.existsSync(EXC)) exceptions = JSON.parse(fs.readFileSync(EXC, 'utf8')).entries || {};
else console.log(`note: no exceptions file at ${EXC}, so no language code is excused`);

const selfName = (dir, loc) => {
  const p = path.join(dir, loc, 'languages.json');
  if (!fs.existsSync(p)) return null;
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const k = Object.keys(d.main)[0];
  return (d.main[k].localeDisplayNames.languages || {})[loc] || null;
};
const enName = (dir, loc) => {
  const p = path.join(dir, 'en', 'languages.json');
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const k = Object.keys(d.main)[0];
  return (d.main[k].localeDisplayNames.languages || {})[loc] || null;
};

const territoryName = (dir, loc, region) => {
  const p = path.join(dir, loc, 'territories.json');
  if (!fs.existsSync(p)) return null;
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const k = Object.keys(d.main)[0];
  return (d.main[k].localeDisplayNames.territories || {})[region] || null;
};
/* The most specific CLDR locale directory that exists for a tag, so zh-CN reads 中国 with the
   Simplified forms and zh-TW reads 台灣 with the Traditional ones. */
const dirFor = (dir, tag) => {
  const parts = tag.split('-');
  const cands = [tag, parts[0] + '-' + (parts[1] || ''), parts[0]].filter(Boolean);
  return cands.find((c) => fs.existsSync(path.join(dir, c, 'languages.json'))) || null;
};

const bases = [...new Set([...codes].map(base))].sort();
const names = {};
const unresolved = [];
for (const b of bases) {
  const loc = ALIAS[b] || b;
  const nat = cldr ? (loc ? selfName(cldr, loc) : null) : null;
  const en = cldr ? enName(cldr, loc || b) : null;
  if (nat) {
    names[b] = { native: nat, en: en || '', same: nat === en, source: 'cldr', locale: loc };
  } else if (exceptions[b]) {
    names[b] = { native: exceptions[b].native, en: exceptions[b].en, same: exceptions[b].native === exceptions[b].en, source: 'exception', note: exceptions[b].note };
  } else {
    unresolved.push(b);
  }
}

/* Two codes that share a language need two different labels, or the picker shows the same word twice
   and the person cannot tell which they are picking. The region is named in that language, from CLDR:
   zh-CN and zh-TW both read 中文 on their own. */
const regional = {};
if (cldr) {
  const perBase = {};
  for (const c of [...codes].sort()) { const k = ALIAS[base(c)] || base(c); (perBase[k] = perBase[k] || []).push(c); }
  for (const [b, list] of Object.entries(perBase)) {
    if (list.length < 2) continue;
    for (const c of list) {
      const parts = c.split('-');
      if (parts.length < 2 || !/^[A-Za-z]{2}$/.test(parts[1])) continue;
      const loc = dirFor(cldr, c) || ALIAS[b] || b;
      const terr = territoryName(cldr, loc, parts[1].toUpperCase());
      const nat = (names[b] && names[b].native) || selfName(cldr, loc);
      if (!terr || !nat) continue;
      regional[c] = `${nat} (${terr})`;
    }
  }
}

if (cldr && unresolved.length) {
  console.error('FAIL: no name for ' + unresolved.length + ' code(s), and guessing is not allowed.\n'
    + '  Add each one to ' + EXC + ' with its native name and the reference it came from:\n  ' + unresolved.join(' '));
  process.exit(1);
}
if (!cldr && !check) { console.error('usage: gen-lang-names.mjs --cldr <cldr-localenames-full/main> | --check [--cldr ...]'); process.exit(2); }

if (!check) {
  const body = {
    generated: 'tools/i18n/gen-lang-names.mjs',
    cldr: `cldr-localenames-full@${CLDR_VERSION}`,
    note: 'One entry per base language tag any picker in this repo offers. source "cldr" means the name came from that language\'s own CLDR locale data, so a native name that equals the English exonym is CLDR saying the two are the same word. source "exception" means CLDR has no self-entry and the name is hand-entered with a reference in lang-name-exceptions.json.',
    names,
    regional,
  };
  fs.writeFileSync(OUT, JSON.stringify(body, null, 1) + '\n');
  const exc = Object.keys(names).filter((k) => names[k].source === 'exception');
  console.log(`wrote ${OUT}: ${Object.keys(names).length} languages from ${codes.size} picker codes (${exc.length} from exceptions: ${exc.join(', ') || 'none'}), ${Object.keys(regional).length} region-labelled variants`);
  process.exit(0);
}

// --check: no CLDR needed. Verifies the checked-in table still covers every picker and that no entry
// is empty or a silent fallback. With --cldr it also re-derives and fails on drift.
if (!fs.existsSync(OUT)) { console.error(`FAIL: ${OUT} is missing; run with --cldr`); process.exit(1); }
const have = JSON.parse(fs.readFileSync(OUT, 'utf8')).names || {};
const problems = [];
for (const b of bases) {
  const e = have[b];
  if (!e) { problems.push(`${b}: offered by a picker but has no name (a picker would show the raw code)`); continue; }
  if (!e.native) problems.push(`${b}: empty native name`);
  if (!e.en) problems.push(`${b}: no English name recorded, so "same as English" cannot be judged`);
  if (e.same !== (e.native === e.en)) problems.push(`${b}: the same flag disagrees with its own two names`);
  if (e.source !== 'cldr' && e.source !== 'exception') problems.push(`${b}: source "${e.source}" is neither cldr nor exception`);
  if (e.source === 'exception' && !e.note) problems.push(`${b}: exception with no reference`);
}
for (const b of Object.keys(have)) if (!bases.includes(b)) problems.push(`${b}: named in the table but no picker offers it any more`);
const reg = JSON.parse(fs.readFileSync(OUT, 'utf8')).regional || {};
for (const [c, n] of Object.entries(reg)) {
  if (!codes.has(c)) problems.push(`${c}: region label in the table but no picker offers that code any more`);
  if (!n) problems.push(`${c}: empty region label`);
}
/* Two codes in the same picker with the same label are indistinguishable there. The comparison is per
   picker, not across the repo: one product offering Kreyòl ayisyen as ht and another as ht-HT is not a
   collision, and each list is read on its own. */
for (const [product, list] of Object.entries(perPicker)) {
  const labels = {};
  for (const c of list) {
    const label = reg[c] || (have[base(c)] && have[base(c)].native);
    if (!label) continue;
    (labels[label] = labels[label] || []).push(c);
  }
  for (const [label, cs] of Object.entries(labels)) if (cs.length > 1) problems.push(`${product}: ${cs.join(' and ')} would both draw as ${JSON.stringify(label)}`);
}
if (cldr) for (const b of bases) {
  const loc = ALIAS[b] || b;
  const nat = loc ? selfName(cldr, loc) : null;
  if (nat && have[b] && have[b].native !== nat) problems.push(`${b}: CLDR says ${JSON.stringify(nat)}, the table says ${JSON.stringify(have[b].native)}`);
}
if (problems.length) { console.error('FAIL: ' + OUT + '\n  ' + problems.join('\n  ')); process.exit(1); }
const same = Object.keys(have).filter((k) => have[k].same);
console.log(`ok: ${OUT} covers ${bases.length} languages from ${codes.size} picker codes; ${same.length} are the same word in their own language and in English (${same.join(', ')})`);
