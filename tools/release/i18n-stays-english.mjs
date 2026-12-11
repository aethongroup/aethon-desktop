#!/usr/bin/env node
/* i18n-stays-english.mjs - check the rule file that says what stays English on purpose.
 *
 * The rule file is prose plus three small lists, and prose cannot be checked. What can be checked is the
 * shape of each list, and the shape is where the mistake happens: a token that contains a space or a
 * placeholder is not a token, it is a sentence, and allowlisting it as one would ship a broken string that
 * no coverage count can see. On ORION at 7383196 the shape rule alone put "Battery is {v1}." and six other
 * sentences in the technical bucket; seven of the nine strings there were sentences. So this refuses:
 *
 *   - a brand list that is missing, empty, or has no names in it (a source path that points nowhere would
 *     otherwise read as "no brands", which silently exempts nothing and quietly breaks the rule)
 *   - an identifier that is not a single token: whitespace, a placeholder, or sentence punctuation
 *   - a placeholder example that carries no placeholder
 *   - a string that appears in two classes, because then the file does not say which rule applies
 *
 * Run: node tools/release/i18n-stays-english.mjs [--json]
 * Endings: 0 the rule file is checkable and checks out, 1 it does not, 3 it could not be read.
 */
import { readFileSync, existsSync } from 'node:fs';

const RULE = 'tools/release/i18n-stays-english.json';
const json = process.argv.includes('--json');
const problems = [];
const bad = (m) => problems.push(m);

let rule;
try { rule = JSON.parse(readFileSync(RULE, 'utf8')); }
catch (e) { console.error('COULD-NOT-RUN: ' + RULE + ' could not be read (' + e.message + ')'); process.exit(3); }

/* ---- brands: the list must exist, and it must be a list of names ---- */
let brandNames = [];
const brandSrc = rule.brands && rule.brands.source;
if (!brandSrc) bad('brands.source is missing, so nothing says which names are exempt');
else if (!existsSync(brandSrc)) bad('brands.source ' + brandSrc + ' does not exist, so the brand rule exempts nothing');
else {
  try {
    const src = JSON.parse(readFileSync(brandSrc, 'utf8'));
    for (const k of (rule.brands.source_keys || [])) {
      const v = src[k];
      if (Array.isArray(v)) brandNames.push(...v.filter((x) => typeof x === 'string'));
      else bad('brands.source ' + brandSrc + ' has no array at ' + JSON.stringify(k));
    }
    if (!brandNames.length) bad('brands.source ' + brandSrc + ' yields no names, so the brand rule exempts nothing');
  } catch (e) { bad('brands.source ' + brandSrc + ' does not parse (' + e.message + ')'); }
}

/* ---- feature names: a name is a name, listed where the ruling is ---- */
const featureNames = ((rule.feature_names && rule.feature_names.names) || []).filter((x) => typeof x === 'string' && x.trim());
if (rule.feature_names && !featureNames.length) bad('feature_names is present but lists no names; remove the section rather than leaving it blank');

/* ---- identifiers: a token is a token ---- */
const hasPlaceholder = (s) => /\{\s*[A-Za-z0-9_.]+\s*\}|%\d*\$?[sdif]/.test(s);
const tokens = (rule.identifiers && rule.identifiers.tokens) || [];
if (!tokens.length) bad('identifiers.tokens is empty; if nothing is an identifier, remove the class rather than leaving it blank');
for (const t of tokens) {
  if (typeof t !== 'string' || !t.trim()) { bad('an identifier entry is not a non-empty string: ' + JSON.stringify(t)); continue; }
  if (/\s/.test(t)) bad('identifier ' + JSON.stringify(t) + ' contains whitespace, so it is a sentence rather than a token');
  if (hasPlaceholder(t)) bad('identifier ' + JSON.stringify(t) + ' contains a placeholder, so it is a sentence that needs translating, not a token');
  if (/[.!?]$/.test(t) && !/^[A-Z]{1,3}[.!?]$/.test(t)) bad('identifier ' + JSON.stringify(t) + ' ends like a sentence');
}

/* ---- placeholders: an example that carries none teaches nothing ---- */
const examples = (rule.placeholders && rule.placeholders.examples) || [];
if (!examples.length) bad('placeholders.examples is empty, so the rule has no example of the thing it governs');
for (const e of examples) if (!hasPlaceholder(e)) bad('placeholder example ' + JSON.stringify(e) + ' carries no placeholder');

/* ---- one string, one rule ---- */
const seen = new Map();
const claim = (s, where) => {
  const key = String(s).trim().toLowerCase();
  if (seen.has(key) && seen.get(key) !== where) bad(JSON.stringify(s) + ' is listed as both ' + seen.get(key) + ' and ' + where + ', so the file does not say which rule applies');
  else seen.set(key, where);
};
brandNames.forEach((n) => claim(n, 'a brand'));
featureNames.forEach((n) => claim(n, 'a feature name'));
tokens.forEach((t) => claim(t, 'an identifier'));
examples.forEach((e) => claim(e, 'a placeholder sentence'));

/* A brand and a token that are the same string is a real ambiguity: "OK" as a brand would exempt the word
   everywhere. The check above catches it by name. This one catches the other direction: a token that is a
   brand name with different casing is the same word. */
for (const t of tokens) {
  const hit = [...brandNames, ...featureNames].find((b) => b.toLowerCase() === t.toLowerCase());
  if (hit) bad(JSON.stringify(t) + ' is both an identifier and the name ' + JSON.stringify(hit));
}

if (json) {
  console.log(JSON.stringify({ ok: problems.length === 0, brands: brandNames.length, feature_names: featureNames.length, identifiers: tokens.length, placeholder_examples: examples.length, problems }, null, 1));
} else {
  console.log('rule file: ' + RULE);
  console.log('  brands from ' + brandSrc + ': ' + brandNames.length + ' name(s)');
  console.log('  feature names: ' + featureNames.length + (featureNames.length ? ' (' + featureNames.join(', ') + ')' : ''));
  console.log('  identifiers: ' + tokens.length + ' (' + tokens.join(', ') + ')');
  console.log('  placeholder examples: ' + examples.length);
  for (const p of problems) console.log('  FAIL ' + p);
  if (!problems.length) console.log('PASS: every class is explicit, every identifier is a token, and no string is claimed by two rules');
}
process.exit(problems.length ? 1 : 0);
