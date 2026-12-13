#!/usr/bin/env node
/* A value that is not a translation of its key, judged only by what a machine can see.
 *
 * REPORT MODE ONLY, and it exits 0 whatever it finds. Three thresholds have never been measured against the
 * real packs, so the first run of this is a measurement, not a verdict: it prints every finding with the
 * signal that raised it and a count per signal, and a signal that fires on nothing is visible as a signal
 * that fires on nothing. Turning it into a gate means recording these findings as a baseline first, the way
 * the served-i18n debt record works, so it can only red on something new.
 *
 * What it can see, and what it cannot:
 *
 *   script    The dominant Unicode script of the value against the script the locale expects. Catches a
 *             Cyrillic or Devanagari value in a Latin locale. Cannot see anything inside one script.
 *   name      A key that carries an invariant name (PRISM, Code Canvas, DATUM ...) whose value does not carry
 *             it, and the stronger case: a value that is nothing BUT the name when the key is a sentence.
 *   ratio     The value's length against the median ratio of its own locale, not a global constant, because a
 *             language that is naturally 1.4x English must not be flagged for being 1.4x English. This is the
 *             weakest signal and its findings say so: a length alone is not evidence of a wrong translation.
 *
 * It never judges meaning. A fluent mistranslation of the right length in the right script with the name kept
 * passes here, and the hand pass is what catches it. Saying that plainly is the point: a check that pretends to
 * judge meaning is worse than one that says what it can see.
 *
 * Usage: node tools/release/i18n-translation-shape.mjs [--json out.json] [--top N]
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const outIdx = argv.indexOf('--json');
const outFile = outIdx >= 0 ? argv[outIdx + 1] : null;
const topIdx = argv.indexOf('--top');
const TOP = topIdx >= 0 ? Number(argv[topIdx + 1]) : 15;
/* The name signal is off by default, and that is a measurement rather than caution: with it on it reports 5126
   cells, which is not a believable number of dropped product names in a tree where the invariant sweep finds
   eleven. The interactions behind that - phrase tokens, inflected names, short names inside other words - need
   their own pass before this number means anything, and a tool whose headline is wrong is worse than a tool
   that says which of its signals it trusts. --names turns it on for that work. */
const WITH_NAMES = argv.includes('--names');

const INV = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
/* Only the single-word proper nouns, and the product names the token file keeps apart from the phrases.
   A phrase token like "DATUM TECHNOLOGY GROUP" is deliberately translatable word by word - "DATUM
   Tegnologiegroep" keeps the name and translates the rest - so asserting the phrase flags a correct
   translation. Measured on the first runs of this script: with phrases in, 4611 cells fired; the number
   that matters is the one below. */
/* A word the token file protects because a translation prompt must not touch it is not always a name that a
   translation must keep: "Neon" is a theme, and every locale translates it (ኒዮን, Неон, Neón) and is right to.
   Measured on this script's first runs, with Neon in the list it fired on 4488 cells; without it, on the names
   the product ruling actually protects. The exclusion is written here rather than in the token file because
   the token file's job is to protect strings from being translated, and this script's job is the opposite
   question: which words a translation must keep. */
const NOT_A_NAME = new Set(['Neon']);
const NAMES = [...(INV.tokens || []), ...(INV.product_names || [])]
  .filter(Boolean)
  .filter((t) => !NOT_A_NAME.has(String(t).trim()))
  .filter((t) => String(t).trim().split(/\s+/).length === 1 || (INV.product_names || []).includes(t));
/* A name is kept when it appears as a word, allowing a short inflection on either end: Czech writes PRISMu,
   Spanish PRISMA, Japanese DATUMアカウント, Estonian PRISMi. It must start or end at a word boundary, because a
   plain substring test made EON match inside "neon" and "pigeon" and fired on 4488 cells - every locale that
   translated the theme name Neon was reported for dropping a product name it had never carried. */
const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const has = (s, t) => {
  const e = esc(t);
  /* Suffix slack only. Prefix slack made EON match "neon" (one letter, then the name, then the end of the word)
     and the count went up instead of down, which is how it was caught. */
  /* Case-sensitive, because a product name is capitalised and "eon" inside "neon" or "pigeon" was never the
     name. The boundary plus a short suffix keeps inflections (PRISMu, PRISMi, DATUMアカウント) and loses the
     lowercase noise in one move - and that is a rule about the invariant, not a heuristic about words. */
  /* The boundary before the name is "not a Latin letter", not "not a letter": in a script written without
     spaces the name is glued to the word before it ("የDATUM Technology Group" in Amharic), and a plain
     not-a-letter rule reported DATUM missing from a value that contains it. A lowercase Latin letter before it
     still means it is inside another word, which is how "neon" stays out. */
  return new RegExp('(^|[^\\p{Script=Latin}])' + e + '\\p{L}{0,4}($|[^\\p{L}])', 'u').test(String(s));
};

/* The script each locale is expected to be written in. Anything not named here is expected in Latin: a locale
   missing from this table is a locale whose script nobody has decided, and that is worth seeing rather than
   guessing. */
const SCRIPT_OF = [
  [/^(ar|fa|ur|ps|sd|ug|ckb)(-|$)/i, 'Arabic'],
  [/^(he|yi)(-|$)/i, 'Hebrew'],
  [/^(ru|uk|bg|sr|mk|be|kk|ky|tg|mn|ab|av|ba|ce|cv|os|tt|udm|sah)(-|$)/i, 'Cyrillic'],
  [/^(el)(-|$)/i, 'Greek'],
  [/^(hi|mr|ne|sa|kok|mai)(-|$)/i, 'Devanagari'],
  [/^(bn|as)(-|$)/i, 'Bengali'],
  [/^(pa)(-|$)/i, 'Gurmukhi'],
  [/^(gu)(-|$)/i, 'Gujarati'],
  [/^(ta)(-|$)/i, 'Tamil'],
  [/^(te)(-|$)/i, 'Telugu'],
  [/^(kn)(-|$)/i, 'Kannada'],
  [/^(ml)(-|$)/i, 'Malayalam'],
  [/^(si)(-|$)/i, 'Sinhala'],
  [/^(th)(-|$)/i, 'Thai'],
  [/^(lo)(-|$)/i, 'Lao'],
  [/^(my)(-|$)/i, 'Myanmar'],
  [/^(km)(-|$)/i, 'Khmer'],
  [/^(ka)(-|$)/i, 'Georgian'],
  [/^(hy)(-|$)/i, 'Armenian'],
  [/^(am|ti)(-|$)/i, 'Ethiopic'],
  [/^(zh|ja)(-|$)/i, 'Han'],
  [/^(ko)(-|$)/i, 'Hangul'],
  [/^(bo|dz)(-|$)/i, 'Tibetan'],
];
const expectedScript = (code) => (SCRIPT_OF.find(([re]) => re.test(code)) || [null, 'Latin'])[1];

const SCRIPT_RES = {
  Latin: /\p{Script=Latin}/u, Cyrillic: /\p{Script=Cyrillic}/u, Greek: /\p{Script=Greek}/u, Arabic: /\p{Script=Arabic}/u,
  Hebrew: /\p{Script=Hebrew}/u, Devanagari: /\p{Script=Devanagari}/u, Bengali: /\p{Script=Bengali}/u,
  Gurmukhi: /\p{Script=Gurmukhi}/u, Gujarati: /\p{Script=Gujarati}/u, Tamil: /\p{Script=Tamil}/u, Telugu: /\p{Script=Telugu}/u,
  Kannada: /\p{Script=Kannada}/u, Malayalam: /\p{Script=Malayalam}/u, Sinhala: /\p{Script=Sinhala}/u, Thai: /\p{Script=Thai}/u,
  Lao: /\p{Script=Lao}/u, Myanmar: /\p{Script=Myanmar}/u, Khmer: /\p{Script=Khmer}/u, Georgian: /\p{Script=Georgian}/u,
  Armenian: /\p{Script=Armenian}/u, Ethiopic: /\p{Script=Ethiopic}/u, Han: /\p{Script=Han}/u, Hangul: /\p{Script=Hangul}/u,
  Tibetan: /\p{Script=Tibetan}/u,
};
const lettersOf = (s) => (String(s).match(/\p{L}/gu) || []).length;
const dominantScript = (s) => {
  let best = null, n = -1;
  for (const [name, re] of Object.entries(SCRIPT_RES)) {
    const m = (String(s).match(new RegExp(re.source, 'gu')) || []).length;
    if (m > n) { n = m; best = name; }
  }
  return n > 0 ? best : null;
};

const PRODUCTS = [
  ['PRISM', 'prism/desk-src/app/i18n'],
  ['CORTEX desk', 'cortex/desk-src/app/i18n'],
  ['CORTEX site', 'cortex/site-src/public/i18n'],
  ['FORGE site', 'forge-site/i18n'],
];
const entries = [];
for (const [product, dir] of PRODUCTS) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || ['index.json', 'notice.json', 'origin.json'].includes(f)) continue;
    try { entries.push({ product, code: f.replace(/\.json$/, ''), pack: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }); } catch {}
  }
}
for (const f of (fs.existsSync('lucid-web/i18n') ? fs.readdirSync('lucid-web/i18n').sort() : [])) {
  if (!f.endsWith('.js')) continue;
  const src = fs.readFileSync(path.join('lucid-web/i18n', f), 'utf8');
  const m = src.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) continue;
  try { entries.push({ product: 'LUCID', code: f.replace(/\.js$/, ''), pack: JSON.parse(m[1]) }); } catch {}
}

const findings = [];
const counts = { script: 0, name: 0, nameOnly: 0, ratio: 0 };
const ratiosByLocale = new Map();
for (const { product, code, pack } of entries) {
  const cells = [];
  for (const [key, value] of Object.entries(pack || {})) {
    if (typeof value !== 'string' || !value.trim()) continue;
    if (lettersOf(key) < 3) continue;            /* a key that is a symbol or a number has no translation to judge */
    cells.push([key, value]);
  }
  const rs = cells.map(([k, v]) => lettersOf(v) / Math.max(1, lettersOf(k))).filter((n) => Number.isFinite(n) && n > 0);
  if (!rs.length) continue;
  const sorted = rs.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  ratiosByLocale.set(product + '/' + code, median);
  const want = expectedScript(code);
  for (const [key, value] of cells) {
    const fired = [];
    /* Three exemptions, all measured on the first run of this script rather than guessed:
       - a value identical to its key is not a translation at all; an invariant string and a language's own
         name ("العربية" as the label for Arabic) both live here, and the name signal covers what matters;
       - a key already written in that script is asking for that script ("العربية" in a Latin locale);
       - one borrowed word is not a wrong script. Require three letters in it. */
    const dom = dominantScript(value);
    const inDom = (s) => (String(s).match(new RegExp((SCRIPT_RES[dom] || /$^/).source, 'gu')) || []).length;
    if (want && dom && dom !== want && value.trim() !== key.trim() && dominantScript(key) !== dom && inDom(value) >= 3) {
      counts.script++;
      fired.push(`script: written in ${dom}, ${code} is ${want}`);
    }
    const carried = WITH_NAMES ? NAMES.filter((t) => has(key, t)) : [];
    const missing = value.trim() === key.trim() ? [] : carried.filter((t) => !has(value, t));
    if (missing.length) {
      const bare = missing.length === carried.length && lettersOf(value) <= lettersOf(missing.join('')) + 2;
      if (bare) { counts.nameOnly++; fired.push(`name: the value is only "${value.trim().slice(0, 24)}" where the key is a sentence`); }
      else { counts.name++; fired.push(`name: the key carries ${missing.join(', ')} and the value does not`); }
    }
    /* A length says nothing about a four-letter key: "Case" is "Hoofletters/kleinletters" in Afrikaans and
       both are right. The ratio only speaks for keys long enough to have a shape - twelve letters - and even
       then it is the weakest signal here. */
    /* Dense scripts are legitimately short: "Notification" is "通知" in Japanese and correct. A per-locale
       median cannot save a locale whose whole pack is short, so there is also a per-script floor - a value in
       Han, Hangul, Thai, Lao, Myanmar, Khmer or Tibetan is not flagged for being below 0.2x its key. */
    const DENSE = new Set(['Han', 'Hangul', 'Thai', 'Lao', 'Myanmar', 'Khmer', 'Tibetan']);
    const floor = DENSE.has(dom || want) ? 0.2 : 1 / 3;
    const r = lettersOf(value) / Math.max(1, lettersOf(key));
    if (lettersOf(key) >= 12 && median > 0 && (r > 3 * median || r < floor * median)) {
      counts.ratio++;
      fired.push(`ratio (weakest signal, length alone): ${r.toFixed(2)}x the key against this locale's median ${median.toFixed(2)}x`);
    }
    if (fired.length) findings.push({ product, locale: code, key, value, fired, signals: fired.map((f) => f.split(':')[0]) });
  }
}
console.log(`translation shape: ${entries.length} pack(s), ${ratiosByLocale.size} locale median(s)`);
console.log(`  ${counts.script} value(s) in a script this locale does not use`);
if (WITH_NAMES) console.log(`  ${counts.name} value(s) that dropped a name the key carries, ${counts.nameOnly} of them a value that is only the name`);
else console.log('  name signal OFF (--names to enable): it reported 806 cells on 2026-12-13 and that is still too many to trust');
console.log(`  ${counts.ratio} value(s) whose length is far from their locale's median (weakest signal, a length is not evidence)`);
console.log(`  ${findings.length} cell(s) with at least one signal, out of every cell in the tree`);
for (const f of findings.slice(0, TOP)) console.log(`  ${f.product}/${f.locale} [${f.signals.join('+')}] "${f.key.slice(0, 40)}" -> "${f.value.slice(0, 44)}"`);
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ counts, findings, medians: Object.fromEntries(ratiosByLocale) }, null, 1));
console.log('report only: this exits 0 whatever it found, because no threshold here has been measured yet');
process.exit(0);
