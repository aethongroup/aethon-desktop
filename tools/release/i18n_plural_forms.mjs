#!/usr/bin/env node
/* i18n_plural_forms.mjs - a count string is one phrase in several plural states, and the states belong to the
 * language, not to the string.
 *
 * Why this exists: a language with six plural categories (Arabic: zero, one, two, few, many, other) cannot say
 * what English says with two, and a pack can pass every key count while carrying one English-shaped form. The
 * damage is not a missing key, so no coverage number sees it.
 *
 * Three different things get called a plural family. Only the first can be refused per locale, the second is a
 * defect in the source, and the third is a defect in the source too. Getting them mixed up is how a check ends
 * up refusing correct work.
 *
 *   1. A FAMILY is one phrase carried by several keys, one key per form: "chats.one", "chats.other". A locale
 *      whose forms are all identical while the source has more than one form is a failure: that is a language
 *      with plural states carrying a single string. The forms are filled as a set, never as independent cells.
 *
 *   2. ICU plural syntax in one string ("{n, plural, one {# chat} other {# chats}}") puts the choice in the
 *      runtime, which is the better shape. It is accepted, and a locale that drops the plural for a language
 *      with more than one category is a failure.
 *
 *   3. A LITERAL COUNT SET is a set of sentences that each hardcode a number: "0 tokens", "1 tokens",
 *      "3 files", "10 files", "50 files". These are not one phrase in five states, they are five sentences, and
 *      a locale translates each as written and is right to: "1 tokens" becomes "1 Token" in German because the
 *      source said 1. The defect is the source, which can never show any language's plural forms, and it is
 *      fixed once in the source instead of ninety-six times in the packs. Measured on LUCID at 488331340 this
 *      was the whole of the count-string surface: two literal sets, zero families. Read as families it produced
 *      138 "failures" that were all correct packs.
 *
 * Endings: 0 nothing to refuse, 1 something to refuse, 3 could not run.
 * Run:
 *   node tools/release/i18n_plural_forms.mjs --dir lucid-web/i18n --en lucid-web/i18n-src.json --all
 *   node tools/release/i18n_plural_forms.mjs --dir lang --en lang/en.json --codes ar,ru,pl --packs-only
 *   node tools/release/i18n_plural_forms.mjs --selftest
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const CATS = (() => {
  try { return JSON.parse(fs.readFileSync('tools/release/cldr-plurals-cardinal.json', 'utf8')).categories; }
  catch (e) { console.error('COULD-NOT-RUN: tools/release/cldr-plurals-cardinal.json could not be read (' + e.message + ')'); process.exit(3); }
})();
const CATS_OF = (code) => {
  const lang = String(code).split(/[-_]/)[0].toLowerCase();
  const c = CATS[code] || CATS[lang];
  if (!Array.isArray(c)) return null;
  /* Italian, Spanish, Portuguese and French list `many` only for compact notation ("1 milione"). A count
     string never shows that, so the state a reader sees is one vs other, and a set carrying one form for a noun
     that does not change ("1 core", "2 core" in Italian) is right. Keeping `many` would refuse correct Italian. */
  return dropCompactMany(c);
};

/* The count marker. A digit run ends at whitespace, punctuation, or a non-ASCII letter: Japanese writes "0個"
   with no space, and an ASCII-only boundary left its count forms looking like two unrelated phrases. */
export function countShape(s) {
  return String(s)
    .replace(/\{\s*(n|count|num|number)\s*\}/gi, '\u0000N\u0000')
    .replace(/%\d*\$?[ds]/g, '\u0000N\u0000')
    .replace(/(^|\s)(\d+)(?=[\s.,:;!?%)\]-]|$|[^\x00-\x7F])/g, '$1\u0000N\u0000');
}
const hasIcu = (s) => /\{\s*\w+\s*,\s*plural\s*,/.test(String(s));
/* The categories an ICU string actually carries, read from its own syntax. */
export function icuCategories(s) {
  const body = String(s).match(/\{\s*\w+\s*,\s*plural\s*,\s*([\s\S]*)\}\s*$/);
  if (!body) return [];
  const out = [];
  const re = /(^|[\s{])(zero|one|two|few|many|other)\s*\{/g;
  let m;
  while ((m = re.exec(body[1]))) out.push(m[2]);
  return out;
}
const hasBareCount = (s) => /\{\s*(n|count|num|number)\s*\}/i.test(String(s)) || /%\d*\$?[ds]/.test(String(s));
const hasLiteralCount = (s) => /(^|\s)\d+(?=[\s.,:;!?%)\]-]|$|[^\x00-\x7F])/.test(String(s));

/* 1. key-per-form families: keys that differ only by a trailing form word. */
const FORM_WORD = /(^|[._\-])(zero|one|two|few|many|other|plural)$/i;
export function formFamilies(asked, values = {}) {
  const fam = new Map();
  for (const k of asked) {
    const m = String(k).match(FORM_WORD);
    if (!m) continue;
    const base = String(k).slice(0, m.index);
    if (!fam.has(base)) fam.set(base, []);
    fam.get(base).push(k);
  }
  const out = new Map();
  for (const [base, keys] of fam) if (keys.length > 1 && isFormSet(keys, values)) out.set(base, keys);
  return out;
}
/* A form set is a short noun phrase in each of its forms, with nothing in it but the count. Two ids that end
   in "_one" and "_many" and carry whole different sentences are not a plural family, and reading them as one
   put "Files is in {v1} with {v2}: {v3}" in the family list on the first ORION run. */
function isFormSet(keys, values) {
  return keys.every((k) => {
    const v = String(values[k] ?? '');
    const ph = (v.match(/\{[^}]*\}/g) || []).length;
    return ph <= 1 && v.split(/\s+/).filter(Boolean).length <= 5;
  });
}

/* 3. literal count sets: sentences with a number written into them, grouped by the rest of the sentence. */
export function literalCountSets(asked) {
  const fam = new Map();
  for (const k of asked) {
    if (hasIcu(k) || hasBareCount(k)) continue;
    if (!hasLiteralCount(k)) continue;
    const shape = countShape(k);
    if (!fam.has(shape)) fam.set(shape, []);
    fam.get(shape).push(k);
  }
  const out = new Map();
  for (const [shape, keys] of fam) if (new Set(keys).size > 1) out.set(shape, keys);
  return out;
}

/* A family's values in one locale: a finding when every form carries the same words and the source has more
   than one form, a note when the locale has fewer distinct forms than its language has categories. */
export function checkFamily(code, values, forms) {
  const need = CATS_OF(code) || ['other'];
  const vals = forms.map((f) => String(values[f] ?? '')).filter(Boolean);
  const distinct = new Set(vals.map(countShape));
  const findings = [];
  if (!vals.length) return { code, findings, need, distinct: 0, cells: 0 };
  /* A language with two categories may carry one form and be right: German says "ein Zeichen" and "zwei
     Zeichen", and "Fenster" does not change at all. A language with three or more categories carrying one form
     for every one of them is a form set that never got filled. */
  if (distinct.size === 1 && need.length >= 3 && vals.length > 1) {
    findings.push({ code, kind: 'one-form-for-many', forms: distinct.size, cells: vals.length, needed: need.length, example: vals[0].slice(0, 40) });
  }
  return { code, findings, need, distinct: distinct.size, cells: vals.length };
}

/* 2. ICU: the source picks the form at runtime, so the locale must keep that choice, unless its language has a
   single category and a plain string is the whole truth for it. */
export function checkIcu(code, sourceValue, localeValue) {
  const need = CATS_OF(code) || ['other'];
  if (!hasIcu(sourceValue)) return null;
  /* AN ABSENT KEY IS NOT A DROPPED PLURAL. Measured 2026-12-24 on ident-web: converting one source sentence to an
     ICU template made 83 locales report "dropped-icu" when not one of them carries that key at all - the packs
     split the sentence into fragments. A missing cell is a coverage gap and is counted as one; naming it a
     dropped plural names a cause this check cannot see. */
  if (localeValue === undefined || localeValue === null) return null;
  if (hasIcu(localeValue)) return null;
  if (need.length <= 1) return null;
  return { code, kind: 'dropped-icu', needed: need.length, example: String(localeValue).slice(0, 40) };
}

/* The selector, as a reference every runtime can copy. Six lines, no state, no cache: given the pack, the base
 * key, the locale and the number, return the form. The base key IS the `other` form, so a language with no form
 * for a category falls back to exactly what ships today rather than to a blank.
 *
 * This is the contract in tools/release/i18n-plural-format.md, made executable so the three runtimes cannot
 * each invent their own reading of it. */
export function selectForm(pack, baseKey, locale, n, pluralRules) {
  const PR = pluralRules || (typeof Intl !== 'undefined' && Intl.PluralRules);
  let cat = 'other';
  try { cat = PR ? new PR(locale, { type: 'cardinal' }).select(Number(n)) : 'other'; } catch (e) { cat = 'other'; }
  if (cat !== 'other') {
    const v = pack[baseKey + '_' + cat];
    if (typeof v === 'string' && v.trim()) return v;
  }
  const base = pack[baseKey];
  return typeof base === 'string' && base.trim() ? base : null;
}

/* Everything wrong with the count strings on the SOURCE side, in one place, because the gate prints it and the
 * census counts it and two copies of this rule would disagree within a week. Takes the source entries and the
 * locale codes the product ships, and returns the defects with the reason each one is a defect. */
const RULED = (() => {
  try { return JSON.parse(fs.readFileSync('tools/release/i18n-count-strings-ruled.json', 'utf8')).ruled || {}; }
  catch (e) { return {}; }
})();
/* The census names a product 'CORTEX desk' and the gate may be told 'CORTEX', so the lookup falls back to the
   first word and then to a case-insensitive match. Two spellings of one product must not read as two products
   with different rulings: that is how a ruled string reappears in the number it was ruled out of. */
export function ruledReason(product, key) {
  const names = [product, String(product).split(/\s+/)[0]];
  const hit = names.map((n) => Object.keys(RULED).find((k) => k.toLowerCase() === String(n).toLowerCase())).find(Boolean);
  for (const r of (hit ? RULED[hit] : [])) if (r.key === key) return r;
  return null;
}
export function sourceCountDefects(entries, localeCodes, product) {
  const en = Object.fromEntries(entries.map((e) => [e.key, e.value]));
  const keys = entries.map((e) => e.key);
  const values = entries.map((e) => e.value);
  const out = [];
  for (const [shape, vals] of literalCountSets(values)) {
    const reasons = vals.map((v) => ruledReason(product, v));
    const allRuled = reasons.every(Boolean);
    out.push({ kind: 'literal-count-set', shape: shape.replace(/\u0000N\u0000/g, '#'), strings: vals,
      ruled: allRuled ? reasons.map((r) => r.what).join(', ') : null });
  }
  for (const e of entries) {
    if (hasBareCount(e.value) && !hasIcu(e.value)) {
      const r = ruledReason(product, e.key);
      out.push({ kind: 'bare-count-template', key: e.key, value: String(e.value).slice(0, 60), ruled: r ? r.what : null });
    }
  }
  const needed = new Set();
  for (const c of localeCodes) { const n = CATS_OF(c); if (n) n.forEach((x) => needed.add(x)); }
  for (const e of entries) {
    if (!hasIcu(e.value)) continue;
    const has = new Set(icuCategories(e.value));
    const missing = [...needed].filter((c) => !has.has(c));
    if (missing.length) out.push({ kind: 'icu-missing-categories', shape: e.key + ' [' + [...has].join(',') + ']', strings: missing, note: 'the template carries no form for these categories, which the locales it ships to need' });
  }
  for (const [base, fkeys] of formFamilies(keys, en)) {
    const names = new Set(fkeys.map((k) => String(k).match(FORM_WORD)[2].toLowerCase()).filter((n) => n !== 'plural'));
    const short = [];
    for (const c of localeCodes) {
      const need = CATS_OF(c);
      if (!need) continue;
      const missing = need.filter((x) => !names.has(x));
      if (missing.length) short.push(c + ' (' + missing.join(',') + ')');
    }
    if (short.length) out.push({ kind: 'form-set-missing-categories', shape: base + ' [' + [...names].join(',') + ']', strings: short });
  }
  return out;
}

/* What a fill must not do, asked per cell before any request is built. A count string filled on its own
 * produces a value that is right for the number in it and wrong for every other number the language
 * distinguishes, and the damage is invisible to a key count and to a round-trip proof: "2 ядер" translates
 * back to "2 cores" perfectly. So the fill asks this first, keeps the English, counts the cell, and names
 * what the source needs instead.
 *
 * A literal count sentence ("0 tokens") is not refused: translating it as written is right, and its defect
 * is that the source has no template at all, which is the source fix, not this cell's.
 */
export function fillRefusal(sourceText, allSources, targetCode, queueKeys = null) {
  const need = CATS_OF(targetCode) || ['other'];
  const src = String(sourceText);
  const vals = Object.fromEntries(allSources.map((x) => [String(x), String(x)]));
  for (const [base, keys] of formFamilies(allSources, vals)) {
    if (!keys.includes(src)) continue;
    /* A SET IS WHOLE WHEN THE QUEUE HOLDS EVERY FORM THIS LANGUAGE HAS. The rule is that the forms of one phrase
       are filled as a set rather than as separate cells, and for a language with one category the whole set is one
       form - so a queue that holds exactly that form IS the set, and refusing it left Indonesian's fourteen plural
       forms unwritable while the count went on calling them owed. The same test covers the other direction: a
       language with four categories whose queue holds two of them is still a partial set and is still refused, so
       nothing is written that is right for the number in it and wrong for the rest. */
    const catOf = (k) => { const t = String(k); const i = Math.max(t.lastIndexOf('_'), t.lastIndexOf('.')); return i < 0 ? '' : t.slice(i + 1); };
    /* A FORM THE LANGUAGE DOES NOT HAVE IS NEVER WRITTEN, whatever the queue says: filling it would put a cell in
       the pack that the runtime can never select, and a key count would call it done. */
    if (!need.includes(catOf(src))) return { why: 'not-a-category', family: base, category: catOf(src), need, note: 'this language has no ' + catOf(src) + ' form, so the cell cannot be drawn and is not filled' };
    const wanted = keys.filter((k) => need.includes(catOf(k)));
    const covered = need.filter((c) => keys.some((k) => catOf(k) === c));
    const queued = queueKeys ? wanted.filter((k) => queueKeys.includes(k)) : [];
    const stray = queueKeys ? keys.filter((k) => !need.includes(catOf(k)) && queueKeys.includes(k)) : [];
    /* WHOLE MEANS EVERY CATEGORY THE LANGUAGE HAS, NOT EVERY FORM THE SOURCE HAPPENS TO CARRY. A four-category
       language whose source defines only one and other is a source defect, and filling those two writes a value
       that is right for one and other and wrong for few and many - so the family has to cover the language before
       a queue holding its members counts as a whole set. */
    if (queueKeys && !stray.length && covered.length === need.length && wanted.length && queued.length === wanted.length) continue;
    return { why: 'form-set', family: base, forms: keys.length, need: need.length, queued: queued.length, note: 'the forms of one phrase are filled as a set, never as separate cells' + (queueKeys ? `: this language needs ${wanted.length} of them and the queue holds ${queued.length}` : '') };
  }
  if (hasBareCount(src) && !hasIcu(src) && need.length >= 3) {
    return { why: 'needs-icu', categories: need.length, note: 'this language distinguishes ' + need.length + ' plural categories and one string cannot carry them: the source needs one ICU template ("{n, plural, one {…} other {…}}") and the runtime picks the form' };
  }
  return null;
}

/* The card is a cache of Intl, not a source of truth: Intl.PluralRules is authoritative at runtime, and the
 * card exists so a build can work without a runtime. A cache nobody compares to its source is how two
 * languages went missing from it (ht and la), so this compares them on every code it is given and reports
 * both sides. Called by --check-card and by the pre-push runner.
 */
export function checkCard(codes) {
  const card = (() => { try { return JSON.parse(fs.readFileSync('tools/release/cldr-plurals-cardinal.json', 'utf8')).categories; } catch (e) { return null; } })();
  if (!card) return { error: 'tools/release/cldr-plurals-cardinal.json could not be read' };
  const diffs = [];
  const all = [...new Set([...Object.keys(card), ...codes])].sort();
  for (const code of all) {
    let intl = null;
    try { intl = [...new Intl.PluralRules(code, { type: 'cardinal' }).resolvedOptions().pluralCategories].sort(); } catch (e) { intl = null; }
    if (!intl) continue;                       /* Intl does not know this code either: nothing to compare */
    const mine = CATS_OF(code);                /* the card, with the compact-many rule applied, as the gates read it */
    const a = mine ? [...mine].sort().join(',') : null;
    const b = [...dropCompactMany(intl)].sort().join(',');
    if (a !== b) diffs.push({ code, card: a, intl: b, raw_card: card[code] || null });
  }
  return { diffs, compared: all.length };
}
/* `many` for a language whose whole set is one/many/other is compact notation only ("1 milione"), and a count
   string never shows that, so the state a reader sees is one vs other. Structural, not a list of languages: a
   list is how a language added tomorrow gets the wrong rule, and the set is the thing CLDR actually means. */
export const dropCompactMany = (cats) => (cats.length === 3 && cats.includes('many') && cats.includes('one') && cats.includes('other')
  ? cats.filter((c) => c !== 'many') : cats);

/* ---- readers -------------------------------------------------------------------------------------------- */
/* A pack is not always JSON. STASH's Android packs are .properties, and the instrument used to throw "no object
   in <file>" on them - which reads as "nothing to see" in a log and left the product that raised this subject
   unmeasurable. The reader follows the file's own shape. */
function readPropertiesPack(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t[0] === '#' || t[0] === '!') continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
function readJsonPack(file) {
  if (/\.properties$/i.test(file)) return readPropertiesPack(file);
  const s = fs.readFileSync(file, 'utf8');
  try { return JSON.parse(s); } catch (e) {}
  const i = s.search(/\]\s*=\s*\{|\{\s*\n/);
  const o = s.indexOf('{', i < 0 ? 0 : i);
  let d = 0;
  for (let k = o; k < s.length; k++) {
    if (s[k] === '{') d++;
    else if (s[k] === '}') { d--; if (!d) return new Function('return (' + s.slice(o, k + 1) + ');')(); }
  }
  throw new Error('no object in ' + file);
}
const SKIP = new Set(['folder-seeds', 'notice', 'provenance', 'index']);

/* ---- CLI ------------------------------------------------------------------------------------------------ */
function selftest() {
  let bad = 0;
  const ok = (c, m) => { if (!c) { bad++; console.log('self-test FAILED: ' + m); } };

  /* the count marker: a number is a number, an identifier is not */
  ok(countShape('0 tokens') === countShape('1 tokens'), 'two counts of one phrase must share a shape');
  ok(countShape('open_1') !== countShape('open_2'), 'digit-suffixed identifiers are not count forms');
  ok(countShape('0個') === countShape('1個'), 'a count with no space before a CJK counter must normalise');
  ok(countShape('{n} chats') === countShape('10 chats'), 'a placeholder and a literal count are the same shape');

  /* 1. key-per-form families */
  const ff = formFamilies(['chats.one', 'chats.other', 'files.one', 'Model'], { 'chats.one': '{n} chat', 'chats.other': '{n} chats', 'files.one': 'file' });
  ok(ff.size === 1 && ff.get('chats').length === 2, 'chats.one/chats.other must be one family, got ' + ff.size);
  ok(!ff.has('files'), 'a lone form is not a family');
  const notSet = formFamilies(['a_one', 'a_many'], { a_one: 'Files is in {v1} with {v2}: {v3}', a_many: 'Files is in {v1} with {v3}: {v2}' });
  ok(notSet.size === 0, 'two ids ending in a form word but carrying whole sentences are not a form set');
  const two = { 'chats.one': '{n} chat', 'chats.other': '{n} chats' };
  ok(checkFamily('en', two, ['chats.one', 'chats.other']).findings.length === 0, 'two distinct forms must pass');
  const same = { 'chats.one': '{n} chats', 'chats.other': '{n} chats' };
  const arSame = checkFamily('ar', same, ['chats.one', 'chats.other']);
  ok(arSame.findings.length === 1, 'identical forms for a six-category language must be a finding');
  ok(checkFamily('de', same, ['chats.one', 'chats.other']).findings.length === 0, 'German may carry one form for two categories and be right ("zwei Zeichen")');
  ok(checkFamily('it', same, ['chats.one', 'chats.other']).findings.length === 0, 'Italian lists many only for compact notation: one form for one/other must not be a finding');
  ok(checkFamily('sr', same, ['chats.one', 'chats.other']).findings.length === 1, 'Serbian needs one/few/other: one form must be a finding');
  ok(arSame.need.length === 6, 'Arabic must be read as six categories, got ' + arSame.need.length);
  const jaSame = checkFamily('ja', same, ['chats.one', 'chats.other']);
  ok(jaSame.findings.length === 0, 'a one-category language carrying one form must not be a finding');
  /* identical apart from the digit is one form: that is the shape a fake plural really has */
  const digitOnly = checkFamily('ar', { 'chats.one': '0 محادثة', 'chats.other': '1 محادثة' }, ['chats.one', 'chats.other']);
  ok(digitOnly.findings.length === 1, 'forms identical apart from the count must be a finding');

  /* 2. ICU */
  const icu = '{n, plural, zero {لا محادثات} one {محادثة} two {محادثتان} few {محادثات} many {محادثة} other {محادثة}}';
  ok(checkIcu('ar', icu, icu) === null, 'a locale keeping the ICU plural must pass');
  ok(checkIcu('ar', icu, '{n} محادثات')?.kind === 'dropped-icu', 'dropping the plural for Arabic must be a finding');
  ok(checkIcu('ja', icu, '{n}件') === null, 'a one-category language may write the value plainly');
  ok(checkIcu('ar', icu, undefined) === null, 'a locale that does not carry the key at all has a coverage gap, not a dropped plural');
  ok(icuCategories(icu).join(',') === 'zero,one,two,few,many,other', 'the categories an ICU string carries must be read from its own syntax, got ' + icuCategories(icu).join(','));
  ok(icuCategories('{n, plural, one {# chat} other {# chats}}').join(',') === 'one,other', 'an English-shaped ICU template carries two categories');

  /* 3. literal count sets: the LUCID case, which must NOT be read as families */
  const lucid = ['0 tokens', '1 tokens', '3 files', '10 files', '50 files', 'Model', 'Model:', 'Delete all files?'];
  const lits = literalCountSets(lucid);
  ok(lits.size === 2, 'LUCID has two literal count sets (tokens, files), got ' + lits.size);
  ok(lits.get(countShape('0 tokens')).length === 2, 'the tokens set has two sentences');
  ok(formFamilies(lucid).size === 0, 'a literal set is not a key-per-form family');
  /* and the pack that translates each sentence as written is right, so no finding may come out of it */
  const de = { '0 tokens': '0 Token', '1 tokens': '1 Token', '3 files': '3 Dateien', '10 files': '10 Dateien', '50 files': '50 Dateien' };
  ok(!Object.keys(de).some((k) => checkIcu('de', k, de[k])), 'a literal set produces no ICU finding');

  /* the selector: base is other, a missing category falls back to the base, one-category languages never look */
  const pack = { '{n} chats': '{n} Chats', '{n} chats_one': '{n} Chat', '{n} chats_few': '{n} Czaty' };
  ok(selectForm(pack, '{n} chats', 'de', 1) === '{n} Chat', 'German singular must come from the suffix');
  ok(selectForm(pack, '{n} chats', 'de', 5) === '{n} Chats', 'German plural must fall back to the base');
  ok(selectForm(pack, '{n} chats', 'cs', 3) === '{n} Czaty', 'Czech few must come from its own suffix');
  ok(selectForm(pack, '{n} chats', 'cs', 1) === '{n} Chat', 'Czech one must come from its suffix');
  ok(selectForm(pack, '{n} chats', 'ru', 1) === '{n} Chat', 'Russian one must come from its suffix');
  /* ru 2 is `few` and this pack HAS a few form, so it must be used; ru 5 is `many`, which this pack has no
     form for, and that is the fallback case. Writing the case for the wrong number is how a fallback test
     passes while proving nothing. */
  ok(selectForm(pack, '{n} chats', 'ru', 2) === '{n} Czaty', 'Russian few must come from its own suffix');
  ok(selectForm(pack, '{n} chats', 'ru', 5) === '{n} Chats', 'a missing category must fall back to the base, never to a blank');
  ok(selectForm(pack, '{n} chats', 'ja', 3) === '{n} Chats', 'a one-category language must use the base');
  ok(selectForm(pack, '{n} chats', 'ar', 2) === '{n} Chats', 'Arabic dual with no form must fall back to the base');
  ok(selectForm({}, 'x', 'de', 1) === null, 'no value at all must be null, so the caller can fall back to English');
  /* what a fill must refuse: the cell that cannot be right on its own */
  const one = ['{n} chats', 'Model', '0 tokens', '1 tokens'];
  ok(fillRefusal('{n} chats', one, 'ru')?.why === 'needs-icu', 'a bare count template for a four-category language must be refused a cell-by-cell fill');
  ok(fillRefusal('{n} chats', one, 'de') === null, 'a two-category language may take one form of a bare count template');
  ok(fillRefusal('0 tokens', one, 'ar') === null, 'a literal count sentence is translated as written: its defect is the source');
  ok(fillRefusal('chats.one', ['chats.one', 'chats.other'], 'ar')?.why === 'form-set', 'a member of a form set must not be filled on its own');
  /* THE QUEUE DECIDES WHETHER THE SET IS WHOLE. A one-category language's set is one form, and a four-category
     language needs all four in the same run; anything in between is a partial set and stays refused. */
  const six = ['k.zero', 'k.one', 'k.two', 'k.few', 'k.many', 'k.other'];
  ok(fillRefusal('k.other', six, 'id', ['k.other']) === null, 'a one-category language may fill its single form when the queue holds it');
  ok(fillRefusal('k.other', six, 'ru', ['k.one', 'k.other'])?.why === 'form-set', 'two of four categories is still a partial set');
  ok(fillRefusal('c.other', ['c.one', 'c.other'], 'ru', ['c.one', 'c.other'])?.why === 'form-set', 'a family that does not cover the language is refused even when the queue holds all of it');
  ok(fillRefusal('k.other', six, 'ru', ['k.one', 'k.few', 'k.many', 'k.other']) === null, 'all four categories in one queue is a whole set');
  ok(fillRefusal('k.one', six, 'id', ['k.other'])?.why === 'not-a-category', 'a form the language does not have is refused whatever the queue holds');
  if (bad) { console.log('self-test FAILED: ' + bad + ' case(s)'); process.exit(1); }
  console.log('self-test passed: counts group and identifiers do not, a key-per-form family is one phrase, identical forms are a finding for a six-category language and not for a one-category one, ICU is accepted and its loss is a finding, a literal count set is a source defect rather than a pack failure, the fill is refused the cells that cannot be right on their own, and the selector falls back to the base form rather than to a blank');
  process.exit(0);
}
/* This file is also imported, by the fill and by the gates, so its command line runs only when it is the
   program that was asked for. Without this the import ran this file's self-test and exited 0, which is how
   the fill's own self-test printed this file's message and passed without running a case. */
const isMain = (() => {
  try { return import.meta.url === new URL('file://' + fs.realpathSync(process.argv[1])).href; } catch (e) { return false; }
})();
if (isMain) {
if (flag('selftest')) selftest();
if (flag('write-card')) {
  const extra = (opt('codes', '') || '').split(',').filter(Boolean);
  const old = JSON.parse(fs.readFileSync('tools/release/cldr-plurals-cardinal.json', 'utf8')).categories || {};
  const codes = [...new Set([...Object.keys(old), ...extra])].sort();
  const categories = {};
  let added = 0, changed = 0, dropped = [];
  for (const code of codes) {
    let intl = null;
    try { intl = [...new Intl.PluralRules(code, { type: 'cardinal' }).resolvedOptions().pluralCategories].sort(); } catch (e) { intl = null; }
    if (!intl) { dropped.push(code); continue; }          /* Intl does not know it: keep nothing rather than a guess */
    if (!old[code]) added++;
    else if ([...old[code]].sort().join(',') !== intl.join(',')) changed++;
    categories[code] = intl;
  }
  const out = {
    why: 'A cache of Intl.PluralRules cardinal categories, not a source of truth. Intl is authoritative at runtime; this file exists so a build or a gate can work without a runtime, and any disagreement between the two is this file\'s defect. Regenerate with: node tools/release/i18n_plural_forms.mjs --write-card --codes <comma separated>. Compare with: --check-card.',
    source: 'Intl.PluralRules(locale, {type:"cardinal"}).resolvedOptions().pluralCategories',
    runtime: 'node ' + process.version + ' (ICU ' + (process.versions.icu || 'unknown') + ')',
    written: new Date().toISOString().slice(0, 10),
    count: Object.keys(categories).length,
    categories,
  };
  fs.writeFileSync('tools/release/cldr-plurals-cardinal.json', JSON.stringify(out, null, 1) + '\n');
  console.log('card written: ' + Object.keys(categories).length + ' language(s), ' + added + ' added, ' + changed + ' corrected'
    + (dropped.length ? ', ' + dropped.length + ' dropped because Intl does not know them: ' + dropped.join(' ') : ''));
  process.exit(0);
}
if (flag('check-card')) {
  const extra = (opt('codes', '') || '').split(',').filter(Boolean);
  const r = checkCard(extra);
  if (r.error) { console.log('COULD-NOT-RUN: ' + r.error); process.exit(3); }
  if (r.diffs.length) {
    console.log('FAIL [plural card]: ' + r.diffs.length + ' locale(s) where the card and Intl disagree, of ' + r.compared + ' compared');
    for (const d of r.diffs) console.log('  ' + d.code + '  card[' + (d.card || 'absent') + ']  intl[' + d.intl + ']');
    process.exit(1);
  }
  console.log('PASS [plural card]: ' + r.compared + ' locale(s) compared, the card agrees with Intl.PluralRules on every one');
  process.exit(0);
}

const dir = opt('dir'), enFile = opt('en');
if (!dir || !enFile) { console.error('usage: --dir <packs> --en <source.json> [--codes a,b] [--all] [--packs-only] [--source-only] | --selftest'); process.exit(3); }
if (!fs.existsSync(dir) || !fs.existsSync(enFile)) { console.error('COULD-NOT-RUN: ' + (!fs.existsSync(dir) ? dir : enFile) + ' does not exist'); process.exit(3); }

/* The source comes in three shapes and only one of them is a map: LUCID lists its English strings as an array
   (the English text is the key), ORION keys by id ("a_about": "About ORION"). Detection reads the VALUES either
   way, because a count string is a sentence, and the pack check reads the key. Reading an array as a map makes
   every index a "key" and produced 333 phantom literal sets on the first run. */
function sourceEntries(src) {
  if (Array.isArray(src)) return src.map((v) => ({ key: String(v), value: String(v) }));
  if (src && Array.isArray(src.keys)) return src.keys.map((v) => ({ key: String(v), value: String(v) }));
  const map = (src && (src.keys || src.strings)) && typeof (src.keys || src.strings) === 'object' ? (src.keys || src.strings) : src;
  if (!map || typeof map !== 'object') return null;
  return Object.entries(map).map(([k, v]) => ({ key: k, value: String(v) }));
}
const entries = sourceEntries(readJsonPack(enFile));
if (!entries) { console.error('COULD-NOT-RUN: no key->value object in ' + enFile); process.exit(3); }
const en = Object.fromEntries(entries.map((e) => [e.key, e.value]));
const asked = entries.map((e) => e.key);

const families = formFamilies(asked, en);
const literals = literalCountSets(entries.map((e) => e.value));
const icuKeys = entries.filter((e) => hasIcu(e.value)).map((e) => e.key);
const bareKeys = entries.filter((e) => hasBareCount(e.value) && !hasIcu(e.value)).map((e) => e.key);

const codes = (opt('codes', '') || '').split(',').filter(Boolean);
const all = flag('all') || !codes.length;
const packs = fs.readdirSync(dir).filter((f) => /\.(json|js|mjs)$/.test(f) && !SKIP.has(path.basename(f, path.extname(f))));
const chosen = all ? packs : packs.filter((f) => codes.includes(path.basename(f, path.extname(f))));

console.log('source: ' + asked.length + ' strings');
console.log('  key-per-form families : ' + families.size + (families.size ? ' (' + [...families.values()].map((k) => k.length + ' forms').join(', ') + ')' : ''));
console.log('  ICU plural strings    : ' + icuKeys.length);
console.log('  bare count templates  : ' + bareKeys.length + (bareKeys.length ? '  e.g. ' + JSON.stringify(bareKeys.slice(0, 3)) : ''));
console.log('  literal count sets    : ' + literals.size + (literals.size ? '  ' + [...literals.entries()].map(([sh, vals]) => JSON.stringify(sh.replace(/\u0000N\u0000/g, '#')) + ' x' + vals.length).join(', ') : ''));
console.log('packs read: ' + chosen.length + ' in ' + dir);

let findings = [];
let notes = 0;
for (const f of chosen) {
  const code = path.basename(f, path.extname(f));
  let pack;
  try { pack = readJsonPack(path.join(dir, f)); } catch (e) { console.log('  UNREADABLE ' + f + ': ' + e.message); findings.push({ code, kind: 'unreadable' }); continue; }
  for (const [base, keys] of families) {
    const r = checkFamily(code, pack, keys);
    if (r.findings.length) findings.push(...r.findings.map((x) => ({ ...x, family: base })));
    else if (r.cells && r.distinct < r.need.length) notes++;
  }
  for (const k of icuKeys) {
    const r = checkIcu(code, en[k], pack[k]);
    if (r) findings.push({ ...r, key: k });
  }
}

const product = opt('product') || '';
const allDefects = sourceCountDefects(entries, chosen.map((f) => path.basename(f, path.extname(f))), product);
const sourceDefects = allDefects.filter((d) => !d.ruled);
const ruledOut = allDefects.filter((d) => d.ruled);

if (ruledOut.length) {
  console.log('');
  console.log('RULED, not counted as defects (' + ruledOut.length + '): ' + ruledOut.map((d) => (d.shape || d.key) + ' [' + d.ruled + ']').join(', '));
  console.log('  These are dead keys, static defaults, names, ordinals or fixed options. The reasons are in tools/release/i18n-count-strings-ruled.json.');
}
if (!flag('packs-only') && sourceDefects.length) {
  console.log('');
  console.log('SOURCE: ' + sourceDefects.length + ' count string(s) cannot carry a language\'s plural forms:');
  for (const d of sourceDefects.slice(0, 14)) {
    console.log('  ' + d.kind + '  ' + (d.shape || d.key) + (d.strings ? '  (' + d.strings.length + (d.kind === 'form-set-missing-categories' ? ' locale(s): ' + d.strings.slice(0, 6).join(' ') : ' sentence(s)') + ')' : '  ' + JSON.stringify(d.value)));
  }
  if (sourceDefects.length > 14) console.log('  ... ' + (sourceDefects.length - 14) + ' more');
  console.log('  A language needs its own forms here; the fix is one ICU template per phrase in the source, not a translation per sentence.');
}

if (!flag('source-only')) {
  if (findings.length) {
    console.log('');
    console.log('FAIL: ' + findings.length + ' pack finding(s):');
    for (const f of findings.slice(0, 20)) console.log('  ' + f.code + '  ' + (f.family || f.key || '') + '  ' + f.kind + (f.needed ? '  ' + f.needed + ' categories' : '') + (f.example ? '  e.g. ' + JSON.stringify(f.example) : ''));
    if (findings.length > 20) console.log('  ... ' + (findings.length - 20) + ' more');
  }
  if (notes) console.log('note: ' + notes + ' family/locale pair(s) carry fewer distinct forms than the language has categories. A language may collapse a category on purpose; the number is here so the collapse is seen.');
}

const refuse = (!flag('source-only') && findings.length) || (!flag('packs-only') && sourceDefects.length);
if (refuse) { console.log(''); console.log('FAIL [i18n plural forms]: ' + (findings.length ? findings.length + ' pack finding(s)' : '') + (findings.length && sourceDefects.length ? ' + ' : '') + (sourceDefects.length ? sourceDefects.length + ' source count string(s)' : '')); process.exit(1); }
console.log('');
console.log('PASS [i18n plural forms]: no locale carries one form where its language needs several, and every count string can carry them');
process.exit(0);
}
