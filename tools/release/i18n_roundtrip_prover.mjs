#!/usr/bin/env node
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
/* i18n_roundtrip_prover.mjs - prove a machine translation kept its sense before it is allowed into a pack.

Why this exists: the deployed /translate route has no back-translation gate. It returns {in, out} or
{in, out:null, rejected, message}, and nothing else, so a machine answer carries no proof that it means
what the source meant. /translate-instruct has a gate, with two holes (needsBackcheck skips a single word
under five letters, and shortLabel lets a two-word source pass on a three-word answer). The fill therefore
cannot lean on the route: it asks for the answer, then asks the route to translate the answer back to
English, and applies the worker's own comparison to decide whether the sense survived.

The comparison functions below are copied from tools/translation-worker/worker.js on purpose. A second
truth would drift, so the copy is pinned by a self-test that fails if the behaviour changes, and the day
the worker exports them this file should import them instead.

A refusal is not a drift. The first run of this measurement counted a quota refusal as a wrong
translation and reported 0 proven / 100 drift on a route that had simply run out of neurons. The
classification here has four outcomes, and --self-test proves that a rejection cannot land in `drift`:

  proven    the back-translation keeps the source's sense
  drift     it does not, so the cell stays English and is counted
  refused   the route declined (quota, model error); nothing was measured
  skipped   the cell is too short for a back-check to mean anything (the worker's own rule)

What a proof does not say. This file proves sense, not style: a source that comes back in the other
person or another tense ("Could not check for updates" answered as "Can't check for updates") is drift
here, because the comparison reads person and tense as part of the sense. So a rejection rate from this
file is not a damage estimate. On 2026-12-12 it rejected 64 of 84 values carrying one key; read one by
one, 13 were actually wrong and the other 51 differed only in tense or kept "updates" as a loanword.
Read the rejections before counting them as defects, and never quote a raw rejection rate as the number
of broken strings.

Usage
  node tools/release/i18n_roundtrip_prover.mjs --cells cells.json --target ja [--batch 20] [--json out.json]
  node tools/release/i18n_roundtrip_prover.mjs --selftest

cells.json is [{"source": "Fixture with {n} slots"}, ...] or a flat list of strings. The example is
synthetic on purpose: a real product string here would be read by a key scanner as a product key that no
pack carries, and a hygiene check would count this file's fixture as a missing translation.

Endings: 0 every measured cell proven, 1 at least one drift, 3 the route refused, so nothing was proven.
*/
/* No default host. A prover that talks to a real deployment by default is a test whose result depends on
   the internet, and its green means "the network was up" as much as "the translations are right".

   This line was decided on 11 Dec (197a9f11c) and silently reverted on 12 Dec, when this file was imported
   from a branch that had forked before that commit: the import brought the whole file back, including the
   default host, and nothing failed. It is restored here, and --selftest now runs a CLI invocation with the
   variable unset and refuses to pass unless that invocation exits 3. The refusal lives in main() rather
   than at the top of the file so that importing verdictTwo from another tool still works: a top-level exit
   would kill every importer, which is why the branch copy survived as long as it did. */
const BASE = process.env.DATUM_TR;

/* The self-test's own strings, and deliberately not a product string: a scanner that walks .mjs files for
   translatable text picked the old fixture, which read like a real product sentence, out of this file and a hygiene check
   counted it as a product key missing from every pack. A fixture that looks like a key is a key to every
   tool that cannot tell the difference. */
const FIXTURE = 'Fixture with {n} slots';
const FIXTURE_OUT = 'Fijación con {n} ranuras';

/* ---- the worker's own comparison, copied from tools/translation-worker/worker.js (~lines 270-300) ---- */
const STOP = new Set(['the', 'a', 'an', 'to', 'of', 'in', 'on', 'and', 'or', 'is', 'are', 'your', 'you', 'it',
  'this', 'that', 'for', 'with', 'as', 'at', 'by', 'be', 'from', 'not', 'has', 'have']);
export const senseWords = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w));
function near(a, b) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 3) return false;
  const k = Math.min(4, n);
  return a.slice(0, k) === b.slice(0, k) || a.startsWith(b) || b.startsWith(a);
}
function senseKept(src, back) {
  const S = senseWords(src), B = senseWords(back);
  if (!S.length) return true;
  const hit = S.filter((w) => B.some((b) => near(w, b))).length;
  if (S.length <= 3) return hit === S.length;
  return hit / S.length >= 0.5;
}
/* The comparison above is the worker's, copied on purpose, and it asks whether the back-translation
 * carries the source's WORDS. For a sentence built on a modal - "Could not check for updates." - that
 * asks the reverse reader to choose the same modal, and an idiomatic Danish "Kan ikke tjekke for
 * opdateringer" comes back as "Cannot check for updates" and is called drift. Both readers agree on it,
 * so agreement between readers does not rescue the verdict: the comparator is what condemns a correct
 * value. On 2026-12-12 that was 51 of 64 rejections on one key.
 *
 * So a second comparison decides what the first one could not, and it is deliberately narrow: every
 * content word of the source must appear in the back-translation, and the polarity must not flip. The
 * modal, the person and the tense are not part of the sense a cell has to keep. It is only consulted
 * when the word-for-word comparison fails, so it can never turn a proven cell into anything.
 */
const FUNCTION_WORDS = new Set(('a an the this that these those it its is are was were be been being am ' +
  'do does did have has had will would shall should can cannot could may might must not no nor ' +
  'i you he she we they me him her us them my your his our their ' +
  'for of to in on at by with from as and or but if then than so such there here ' +
  'yet still just again please very more most all any some about into over under out up down ' +
  's t re ve ll d m').split(' '));
/* "without" belongs here: a source that says "with no setup" comes back as "without setup" and the
   negation survived - a check that only knows "no" calls that a flip. Found by sweeping the packs for
   polarity, where 165 apparent flips in 26 packs turned out to be mostly this. */
const NEGATIVE = /(\bnot\b|n['\u2019]t\b|\bno\b|\bnever\b|\bcannot\b|\bunable\b|\bnone\b|\bnothing\b|\bwithout\b|\bnor\b|\bfail)/i;
function contentWords(text) {
  return String(text == null ? '' : text).toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !FUNCTION_WORDS.has(w) && w.length > 1);
}
function contentHit(src, back) {
  const S = contentWords(src);
  const B = contentWords(back);
  return S.filter((w) => B.some((b) => near(w, b))).length;
}
/* Packs a machine may never write to, and the check that says so at the writer.
 *
 * Arabic is hand-written by rule. A machine sentence can pass every mechanical check this file can run -
 * the words, the polarity, the script, the name - and still be wrong in the register, which is the only
 * thing that matters in it. On 2026-12-12 a single m2m write reached 84 packs at once and two of them were
 * Arabic; the corruption was found by a sweep hours later. A guard at the reviewer is too late, so the
 * writers ask this before they write.
 */
export const HAND_WRITTEN = /^ar(-|$)/i;
export function machineWriteRefusal(code) {
  return HAND_WRITTEN.test(String(code)) ? 'hand-written-language: Arabic is written by hand, never by a route' : null;
}

/* A faithful rendering does not have to reuse the source's words, and it does not have to keep them in
 * the source's order. It does have to keep the same things being talked about, and it must not drop one.
 * So the content words are compared as a set, with the polarity intact, and a single substitution is
 * allowed only where there is enough of the sentence for one substitution to be a wording choice rather
 * than a lost half:
 *
 *   "Use the device setting" / "Use the configuration device"  use, device kept; setting -> configuration,
 *                                                              three content words, one substitution: kept
 *   "Follow the phone"       / "I hope for the phone"          follow -> hope, and there are only two
 *                                                              content words: refused, because one of two
 *                                                              is half the sentence
 *   "Follow the phone"       / "look at the phone"             the same, refused
 *
 * The second and third cases are the reason this is not a looser match: they are the strings that made the
 * rule exist, and they must still be refused. They are fixtures in the self-test. */
function contentKept(src, back) {
  const S = contentWords(src);
  if (!S.length) return false;
  const B = contentWords(back);
  if (!B.length) return false;
  const srcNeg = NEGATIVE.test(String(src));
  const backNeg = NEGATIVE.test(String(back));
  if (srcNeg !== backNeg) return false;
  const matched = S.filter((w) => B.some((b) => near(w, b))).length;
  if (matched === S.length) return true;
  const missing = S.length - matched;
  /* Substitutions scale with length: one per three content words, which is one in a three-word source and
     three in a nine-word one. A sentence that loses half its meaning is far above that, whatever its
     length, and a faithful rendering that chose a different word for a couple of them is below it. */
  const allowed = Math.floor(S.length / 3);
  return missing <= allowed;
}
/* The cheap proof, for a pass that cannot afford two readers: the polarity is intact and the content
 * words survived. It is one family of reader, so a pass built on it is recorded as machine-verified by a
 * single model, never as proven, and a sample of its passes is checked with the other reader before the
 * rest are trusted. Exported so the sweep and the fill use the same rule rather than two copies of it. */
export function cheapProof(source, back) {
  const b = back == null ? '' : String(back);
  if (!b.trim()) return { ok: false, why: 'no-back-translation' };
  if (NEGATIVE.test(String(source)) !== NEGATIVE.test(b)) return { ok: false, why: 'polarity-flipped' };
  if (contentKept(source, b)) return { ok: true, why: 'content-and-polarity' };
  return { ok: false, why: 'content-lost' };
}

/* kept = the words survived, or the sense survived in another tense with the polarity intact. */
/* Polarity first, at every length. The worker's word-overlap comparison proves a sentence that kept eight
 * of eleven words, so "The update could not be installed" back-translated as "The update was installed"
 * passes it: one flipped negation, eight words the same. Nothing about the sense survives a flip, so the
 * check runs before either comparison and does not care how long the string is. */
function kept(src, back) {
  if (NEGATIVE.test(String(src)) !== NEGATIVE.test(String(back))) return false;
  if (senseKept(src, back)) return true;
  return contentKept(src, back);
}

/* Length is not a reason to refuse to check a string. The old rule skipped any source over 48 characters,
 * which silently made every sentence in the product unprovable - the whole 44-cell sentence class could
 * not be attempted, and the reason on the row said "too-short-to-backcheck" for a string that was too
 * long. What replaces it scales with the string instead of refusing it: the substitutions a faithful
 * rendering is allowed grow with the number of content words (one per three), so a sentence that loses
 * half its meaning fails on the missing words while a faithful long sentence passes even if a couple of
 * words were rendered differently.
 */
function needsBackcheck(input) {
  const ws = senseWords(String(input).trim());
  if (!ws.length) return false;
  if (ws.length === 1 && ws[0].length < 5) return false;
  return true;
}
function shortLabel(input, out) {
  const src = senseWords(input).length;
  const ans = senseWords(out == null ? '' : out).length;
  return src > 0 && src <= 2 && ans > 0 && ans <= 3;
}
/* ---- end of the copied comparison ---- */

/* Placeholders are the part of a string that is not language: {v1}, {n}, {0}, %s, %d, %1$s. A translation
   may move them and may reorder the sentence around them, but it may not drop one, rename one, or add one,
   because whatever fills them reads the name, not the sentence. This is the defect no coverage count can
   see: the key is present, the value is not English, and the string is broken at runtime. So a cell whose
   placeholder set changed is not proven, whatever its back-translation says, and it is reported as a drift
   with its own reason so the record says which kind of refusal it was. */
export function placeholders(text) {
  const s = String(text == null ? '' : text);
  const out = [];
  for (const m of s.matchAll(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}|\{\s*([A-Za-z0-9_.]+)\s*\}|%(\d+\$)?[sdif]/g)) {
    out.push((m[1] || m[2] || m[0]).trim());
  }
  return out.sort();
}
export function placeholdersKept(source, out) {
  const a = placeholders(source), b = placeholders(out);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}


/* A name is only kept when it appears as its own word. "PRISMu", "DATUMi", "Code Canvasis" and "PRISMን"
   all contain the letters, so a substring test calls them clean - and 358 cells on main are exactly that,
   in 94 locales, with Spanish "PRISMA" the worst of them. This is the check the writers call before they
   write, and it is the same rule the sweep reports: Latin, the company's capitals, its own word. */
export const INVARIANT_NAMES = (() => {
  try {
    const d = JSON.parse(fs.readFileSync(new URL('./i18n-invariant-tokens.json', import.meta.url), 'utf8'));
    return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
  } catch (e) { return []; }
})();
const nameRe = (n) => new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u');
export function nameGlued(source, out) {
  for (const n of INVARIANT_NAMES) {
    if (!nameRe(n).test(String(source))) continue;
    if (nameRe(n).test(String(out))) continue;
    if (String(out).toLowerCase().includes(n.toLowerCase())) return n;  // letters present, not as a word
  }
  return null;
}
/* A product name keeps its Latin letters and takes the target language's grammar - that is the owner's rule, not
   a preference. Estonian, Finnish, Hungarian and Basque have no separate preposition for "in", so the ending is
   attached to the word: "Code Canvas-is", "Code Canvas:ssa", "Code Canvas-ban", "Code Canvasen". Refusing those
   was the guard being too strict: a name that will not take an ending is the thing that reads as foreign.

   So the guard's rule is now: the Latin stem must survive intact, and an ending the language actually requires may
   be attached, with or without a separator. Anything else attached is a changed word and stays drift - "PRISMA"
   for PRISM is the case this must keep catching, and no Spanish or Italian ending list exists for it to slip
   through.

   The lists hold case endings, not letter sequences: fi -ssa/-ssä is the inessive, et -s, hu -ban/-ben, eu -(e)n
   with the epenthetic vowel Basque inserts after a consonant. Sources are recorded in the commit that added this. */
export const NAME_ENDINGS = {
  fi: ['ssa', 'ssä', 'sta', 'stä', 'lla', 'llä', 'lta', 'ltä', 'lle', 'ksi', 'tta', 'ttä', 'han', 'hän', 'ssa', 'ssä'],
  /* "is" as well as "s": Estonian puts an -i- between a foreign name and the case ending, so the inessive of a
     Latin name is written "Canvas-is", not "Canvas-s". */
  et: ['s', 'is', 'st', 'ist', 'le', 'lt', 'ks', 'ni', 'ga', 'ta', 'sse'],
  hu: ['ban', 'ben', 'ba', 'be', 'ból', 'ből', 'nak', 'nek', 'val', 'vel', 'hoz', 'hez', 'höz', 'nál', 'nél', 'tól', 'től', 'ként', 'ig'],
  eu: ['n', 'en', 'an', 'ean', 'ren', 'ri', 'ra', 'tik', 'ko', 'arekin', 'ekin'],
};
/* The suffix a name carries, with or without a separator, and whether the target language has it as an ending. */
export function nameEndingInfo(out, name, target) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(?<!\\p{L})' + esc + '(\\s?[-:’\']?)([\\p{L}]{1,8})(?![\\p{L}])', 'u');
  const m = re.exec(String(out));
  if (!m) return null;
  const suffix = m[2].toLowerCase();
  const lang = String(target).split('-')[0];
  const list = NAME_ENDINGS[lang] || [];
  let allowed = list.includes(suffix);
  /* Basque inserts an epenthetic -e- between a consonant-final name and the inessive -n: "Madrilen", not
     "Madriln". So for eu the ending depends on the last letter of the name, and that is mechanical:
     a vowel-final name takes -n, a consonant-final one takes -en. Reference: Euskaltzaindia's grammar and the
     LibreLingo course both give the proper-name inessive as -(E)N, the capital marking the epenthetic vowel. */
  if (lang === 'eu' && allowed) {
    const lastLetter = (name.match(/\p{L}/gu) || []).pop() || '';
    const vowel = /[aeiou]/i.test(lastLetter);
    allowed = vowel ? suffix === 'n' : suffix === 'en';
  }
  return { name, separator: m[1] || '', suffix, allowed };
}
/* A case ending can also be attached with a separator, which is how Finnish, Estonian and Basque inflect a
   foreign proper noun: "PRISM:in", "PRISM-i", "PRISM-ra". That is not the same defect as "PRISMu" - the
   letters are untouched and the convention is deliberate - but it is also not the name as the company
   writes it, and whether it is acceptable is the owner's call about his own brand, not a writer's. So it is
   its own state: refused here, reported apart, and waiting on a rule rather than repaired by guess. */
export function nameInflected(source, out) {
  for (const n of INVARIANT_NAMES) {
    if (!nameRe(n).test(String(source))) continue;
    const re = new RegExp('(?<!\\p{L})' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s?[-:][\\p{L}]{1,4}(?!\\p{L})', 'u');
    const m = re.exec(String(out));
    if (m) return { name: n, form: m[0] };
  }
  return null;
}
export function nameMissing(source, out) {
  for (const n of INVARIANT_NAMES) {
    if (nameRe(n).test(String(source)) && !String(out).includes(n)) return n;
  }
  return null;
}

/* Everything a verdict can decide before any reader is consulted: the answer itself, the placeholders it
   carries, and whether a back-check can mean anything at this length. Shared by the one-reader and
   two-reader verdicts so the two can never disagree about the easy cases. */
function precheck(source, answer, target) {
  if (answer && answer.rejected) return { state: 'refused', why: answer.rejected, message: answer.message || '' };
  if (answer && (answer.out == null || String(answer.out).trim() === '')) return { state: 'refused', why: 'empty', message: answer.message || '' };
  const out = String(answer.out);
  /* Before the sense check and before the short-label skip: a two-word source with a placeholder is exactly
     the shape shortLabel lets through, and it is the shape a dropped placeholder hides in. */
  if (!placeholdersKept(source, out)) {
    return { state: 'drift', why: 'placeholder', out, placeholders: { source: placeholders(source), answer: placeholders(out) } };
  }
  /* Before the skips: a two-word cell is exactly what shortLabel waves through, and "PRISMA" for PRISM is a
     two-word cell. A name that is not its own word is drift, whichever reader would have said what. */
  /* A name that vanished entirely is the case the writers check by hand and this function did not: an
     Amharic repair came back with CORTEX transliterated as ኮርቴክስ, which keeps no name at all, and it passed
     because only the glued shape was checked here. */
  let nameEnding = null;
  const missing = nameMissing(source, out);
  if (missing) return { state: 'drift', why: 'name-dropped:' + missing, out };
  const glued = nameGlued(source, out);
  if (glued) {
    const end = nameEndingInfo(out, glued, target);
    if (!end || !end.allowed) return { state: 'drift', why: 'name-not-its-own-word:' + glued, out };
    /* Allowed: the stem is intact and the ending is one this language requires. It does not decide the cell -
       the readers still judge the sense - it is recorded on the result so the ending is visible. */
    nameEnding = { name: end.name, form: end.name + end.separator + end.suffix, separator: end.separator, suffix: end.suffix };
  }
  const inflected = nameInflected(source, out);
  if (inflected) {
    const end = nameEndingInfo(out, inflected.name, target);
    if (!end || !end.allowed) return { state: 'drift', why: 'name-inflected-not-an-ending:' + inflected.form, out };
    nameEnding = { name: end.name, form: end.name + end.separator + end.suffix, separator: end.separator, suffix: end.suffix };
  }
  if (shortLabel(source, out)) return { state: 'skipped', why: 'short-label', out };
  /* Two different skips, said apart. needsBackcheck refuses a source over 48 characters, and until
     2026-12-12 both refusals reported "too-short-to-backcheck": a long sentence was skipped for being
     too long while the reason on the row said the opposite, which is how two EON sentences were counted
     as proven-by-skip. A skip is not a proof either way, and the reason has to name the right one. */
  if (!needsBackcheck(source)) return { state: 'skipped', why: 'too-short-to-backcheck', out };
  return nameEnding ? { out, ending: nameEnding } : { out };
}

/* One cell's verdict, from the answer and one back-translation. A rejection is checked before anything
   else, because that is the bug the first run had. Kept for the cases where only one reader answered, and
   for the self-test that pins the comparison itself. */
export function verdict(source, target, answer, back) {
  const pre = precheck(source, answer, target);
  if (pre.state) return pre;
  const { out } = pre;
  const b = back && back.out != null ? String(back.out) : '';
  /* A MISSING READING IS NOT A CONDEMNATION. This said 'refused', which the fill reads as "the route would not
     translate this cell" and keeps the English - so a truncated or failed back-translation call threw away a
     translation that had already been paid for. verdictTwo says it properly: a reader with nothing to say leaves
     the cell "neither proved nor condemned". A cell whose proof never arrived is written and marked unproven, and a
     later pass can prove or replace it. Only evidence that the sense was lost (drift) replaces a value with English. */
  if (!b) return { state: 'unproven', why: 'no-back-translation', message: (back && back.message) || '', out };
  return kept(source, b) ? { state: 'proven', out, back: b } : { state: 'drift', out, back: b };
}

/* The verdict that a fill should use: two readers, and only one of them is a verdict.
 *
 * m2m100 alone was the reader until 2026-12-12, and the editor lane then showed it is not a judge: four
 * of four of its cells came back drifted, it refused a plain Kannada sentence as an untranslated fragment,
 * and 102 of 120 cells in a stratified sample came back model_error. A reader that refuses or mangles the
 * reverse direction turns a correct value into a drift, and a drift here means "replace with English".
 *
 * So: the instruct route reads back first, m2m100 answers as a second opinion. Both keep the sense ->
 * proven. Both lose it -> drift, and only that goes to English. They disagree, or the instruct route has
 * nothing to say -> unproven: the cell is neither proved nor condemned, it goes to the queue and stays
 * exactly as it is. An uncertain reader never produces a verdict on its own.
 */
export function verdictTwo(source, target, answer, backs) {
  const pre = precheck(source, answer, target);
  if (pre.state) return pre;
  const { out } = pre;
  /* A name that took an ending the language requires is not a defect, but it is a fact about the value, so it
     travels with every verdict this cell can reach. */
  const withEnding = (r) => (pre.ending ? { ...r, ending: pre.ending } : r);
  const say = (b) => (b && b.out != null && String(b.out).trim() ? String(b.out) : null);
  const ins = say(backs && backs.instruct);
  const m2 = say(backs && backs.m2m);
  const insKept = ins ? kept(source, ins) : null;
  const m2Kept = m2 ? kept(source, m2) : null;
  const both = { instruct: ins, m2m: m2 };
  if (!ins) {
    /* The reader that is allowed a verdict did not answer. That is a hold: a refusal is not a drift - and a hold is
       'unproven', not 'refused', because the caller that reads this verdict now writes an unproven cell and holds
       only on evidence. Both readers silent is the same fact twice, not a condemnation. */
    if (!m2) return withEnding({ state: 'unproven', why: 'no-back-translation', out, backs: both });
    return withEnding({ state: 'unproven', why: 'instruct-silent', out, backs: both });
  }
  if (insKept && (m2Kept === true || m2 === null)) return withEnding({ state: 'proven', out, back: ins, backs: both });
  if (insKept === false && m2Kept === false) {
    /* Both readers say the sense did not survive. That still does not make the cell wrong: a synonym the
       comparison cannot see ("Cannot verify the updates") is condemned by both readers for the same reason
       it is condemned by one. Wrong means the answer is about something else, and the test for that is
       whether it shares a single content word with its key. No overlap at all, from both readers, is a
       value that says something else - that is the only state that replaces a string with English.
       Partial overlap is a wording question, and it is held. */
    const overlapIns = contentHit(source, ins);
    const overlapM2 = m2 ? contentHit(source, m2) : 0;
    if (overlapIns === 0 && overlapM2 === 0) return withEnding({ state: 'drift', out, back: ins, backs: both });
    return withEnding({ state: 'unproven', why: 'partial-overlap', out, backs: both });
  }
  if (insKept === false && m2 === null) return withEnding({ state: 'unproven', why: 'one-reader-only', out, backs: both });
  return withEnding({ state: 'unproven', why: 'readers-disagree', out, backs: both });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* A prover spends the door on strings it did not author. It names the product it is proving when the caller says
   which one, and says door-measurement when nobody does, rather than borrowing a product name it cannot check. */
const PROVER_PRODUCT = String(process.env.AETHON_PRODUCT || 'door-measurement').toLowerCase();
const DOOR_LABEL = { 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop/' + PROVER_PRODUCT };
async function post(path, body, tries = 3) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...DOOR_LABEL }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => null);
      if (j) return j;
      last = new Error('HTTP ' + r.status + ' with no JSON body');
    } catch (e) { last = e; }
    await sleep(1200 * (i + 1));
  }
  throw last;
}

/* WHICH READER BACK-CHECKS. The forward ask is /translate, which takes no model, so the only model this file
   can vary is the one that reads the answer back into English. It was hardcoded to 'llama'; a comparison
   between two readers has to be able to name the second one, or "scout proves as well as llama" is a claim
   nobody can run. Default unchanged, so every existing invocation measures what it always measured. */
async function prove(cells, target, batch, backModel = 'llama') {
  const results = [];
  for (let i = 0; i < cells.length; i += batch) {
    const slice = cells.slice(i, i + batch);
    const fwd = await post('/translate', { strings: slice.map((c) => c.source), source: 'en', target });
    const answers = (fwd && fwd.results) || [];
    /* Anything other than one answer per string is a refusal, not a result: a route that returns more or
       fewer answers than it was asked for has not answered the question. */
    if (answers.length !== slice.length) {
      for (const c of slice) results.push({ ...c, state: 'refused', why: 'answer-count', message: 'asked ' + slice.length + ', got ' + answers.length });
      continue;
    }
    const usable = slice.map((c, k) => ({ c, a: answers[k] })).filter(({ c, a }) => !a.rejected && a.out != null && String(a.out).trim() !== '');
    /* Both readers, always. The instruct route is the one allowed a verdict; m2m100 answers beside it so a
       cell the two disagree about can be held instead of condemned. Asking only one of them is how a
       correct value becomes an English one on the strength of a weak reader. */
    let ins = new Map(), m2m = new Map();
    if (usable.length) {
      const outs = usable.map(({ a }) => String(a.out));
      const bi = await post('/translate-instruct', { strings: outs, source: target, target: 'en', model: backModel, max_tokens: 512 });
      const bm = await post('/translate', { strings: outs, source: target, target: 'en' });
      for (const r of ((bi && bi.results) || [])) ins.set(String(r.in), r);
      for (const r of ((bm && bm.results) || [])) m2m.set(String(r.in), r);
    }
    for (const { c, a } of slice.map((c, k2) => ({ c, a: answers[k2] }))) {
      const outs = a && a.out != null ? String(a.out) : null;
      const backs = outs == null ? {} : { instruct: ins.get(outs) || null, m2m: m2m.get(outs) || null };
      results.push({ ...c, ...verdictTwo(c.source, target, a, backs) });
    }
    await sleep(250);
  }
  return results;
}

function selftest() {
  /* Each case names the outcome it must produce. A case that lands in the wrong branch passes a weaker
     assertion than it looks like it makes -- the fill's first refusal case turned out to be a short label. */
  const bad = [];
  const ok = (cond, why) => { if (!cond) bad.push(why); };
  /* a real translation round trip keeps its sense */
  ok(verdict(FIXTURE, 'ja', { out: FIXTURE_OUT }, { out: FIXTURE }).state === 'proven',
    'a faithful round trip must be proven');
  /* a different meaning does not */
  ok(verdict('No iOS build yet - see all platforms', 'ja', { out: 'すべてのプラットフォームを見る' }, { out: 'see all platforms' }).state === 'drift',
    'a dropped half of the sentence must be drift');
  /* a refusal is never drift -- the bug the first run had */
  const q = verdict(FIXTURE, 'ja', { rejected: 'account_quota', message: '4006' }, null);
  /* The name must be its own word. These three are the shapes that passed a substring test for a whole
     day on main: a case ending, a different word that starts with the name, and a script marker. */
  const glued = [
    ['Allow PRISM to install updates.', 'cs', 'Povolit PRISMu instalovat aktualizace'],
    ['PRISM {v} is ready. You have {cur}.', 'es', 'PRISMA {v} está listo. Tienes {cur}.'],
    ['One account for every DATUM app. Optional.', 'et', 'Üks konto iga DATUMi rakenduse jaoks. Valikuline.'],
  ];
  for (const [src, code, out] of glued) {
    const v = verdictTwo(src, code, { out }, { instruct: out, m2m: out });
    ok(v.state === 'drift' && /name-not-its-own-word/.test(v.why || ''), `a name inside a longer word must drift before any reader is asked: ${code} ${JSON.stringify(out).slice(0, 30)}`);
  }
  /* And the negative control: a name as its own word must not be refused by that check, or the guard would
     refuse the correct cells and prove nothing. */
  const cleanName = verdictTwo('One account for every DATUM app. Optional.', 'et', { out: 'Üks konto iga DATUM rakenduse jaoks. Valikuline.' }, { instruct: 'One account for every DATUM app. Optional.', m2m: 'One account for every DATUM app. Optional.' });
  ok(!/name-not-its-own-word/.test(cleanName.why || ''), 'a name as its own word must not be refused by the name guard');
  ok(q.state === 'refused', 'a quota rejection must classify as refused, not drift');
  ok(verdict('The call limit could not be checked, so nothing was sent. Try again in a moment.', 'ja', { out: null, rejected: 'model_error' }, null).state === 'refused',
    'a model_error rejection must classify as refused');
  /* Calibration on one key, both directions, with two readers agreeing. Eight paraphrases that must prove
     (a modal, a person or a synonym the word-for-word comparison cannot see) and seven answers that must
     not. Without this the comparison proves whatever it happens to word-match and condemns the rest. */
  const SRC = 'Could not check for updates.';
  const both = (b) => ({ instruct: { out: b }, m2m: { out: b } });
  /* Length must not make a cell unprovable, and must not make it un-judgeable either: a long sentence that
     lost half its meaning fails, and one whose negation flipped fails, because polarity is what a set
     comparison misses if it only counts words. */
  const LONG = 'Sandbox. It reads and edits the Code Canvas project on this device, nothing else.';
  ok(verdictTwo(LONG, 'de', { out: 'Sandbox. Liest und bearbeitet das Projekt.' }, both('It reads and edits the project.')).state !== 'proven',
    'a long sentence that lost half its meaning must never be proven');
  const FLIP = 'The update could not be installed because the disk is full.';
  ok(verdictTwo(FLIP, 'de', { out: 'Das Update wurde installiert, weil die Festplatte voll ist.' }, both('The update was installed because the disk is full.')).state !== 'proven',
    'a long sentence whose negation flipped must never be proven');
  /* The German sentence that used to be this fixture read "das Code-Canvas-Projekt": a hyphenated compound,
     which is correct German and is not the name as the company writes it. The fixture now keeps the name
     whole, and the compound is its own case below - a fixture that encodes an assumption the rule forbids
     teaches the next reader the wrong thing, which is worse than no fixture. */
  ok(verdictTwo(LONG, 'de', { out: 'Sandbox. Liest und bearbeitet das Projekt Code Canvas auf diesem Gerät, sonst nichts.' }, both('Sandbox. It reads and edits the Code Canvas project on this device, nothing else.')).state === 'proven',
    'a faithful long sentence must prove');
  const compound = verdictTwo(LONG, 'de', { out: 'Sandbox. Liest und bearbeitet das Code-Canvas-Projekt auf diesem Gerät, sonst nichts.' }, both('Sandbox. It reads and edits the Code Canvas project on this device, nothing else.'));
  ok(compound.state !== 'proven' && /name-/.test(compound.why || ''), 'a hyphenated compound of the name is not the name, and must not prove');

  /* The two strings that made the rule exist must still be refused, whatever tolerance the comparison
     gains for wording. Planted here so a later loosening cannot quietly pass them. */
  ok(verdictTwo('Follow the phone', 'be', { out: 'Спадзяюся на тэлефон' }, both('I hope for the phone')).state !== 'proven',
    'be-BY "I hope for the phone" must never be proven for "Follow the phone"');
  ok(verdictTwo('Follow the phone', 'am', { out: 'ስልክ ይመልከቱ' }, both('look at the phone')).state !== 'proven',
    'am-ET "look at the phone" must never be proven for "Follow the phone"');
  /* ...while a faithful rendering that chose another word is proven. */
  ok(verdictTwo('Use the device setting', 'bg', { out: 'Използвайте устройството за настройка' }, both('Use the configuration device')).state === 'proven',
    'a rendering that substituted one word in a three-word source must prove');


  for (const b of ['Cannot check for updates.', "Can't check for updates.", 'I could not check for updates.',
    'It is not possible to check for updates.', 'Unable to check for updates.']) {
    ok(verdictTwo(SRC, 'da', { out: 'x' }, both(b)).state === 'proven', 'a paraphrase that keeps the sense must prove: ' + b);
  }
  for (const b of ['The house was completely empty.', 'How to Drink a Beer', 'It is up to date.',
    'No repairs can be found.', 'Then they gave us the', 'O\u2019Z O\u2019Z O\u2019Z']) {
    ok(verdictTwo(SRC, 'da', { out: 'x' }, both(b)).state === 'drift', 'an answer about something else must drift: ' + b);
  }
  /* partial overlap and a synonym are held, not condemned: wrong means about something else */
  ok(verdictTwo(SRC, 'da', { out: 'x' }, both('Cannot verify the updates.')).state === 'unproven', 'a synonym the comparison cannot see must be held, not condemned');
  ok(verdictTwo(SRC, 'da', { out: 'x' }, both("I can't check the news")).state === 'unproven', 'one content word surviving must be held, not condemned');
  ok(verdictTwo(SRC, 'da', { out: 'x' }, both('You can check for updates.')).state === 'unproven', 'a flipped polarity must never prove');

  /* Two readers: only agreement proves or condemns. m2m100 alone is not a judge - on 2026-12-12 it
     returned four of four cells drifted for the editor lane, refused a plain Kannada sentence as an
     untranslated fragment, and came back model_error on 102 of 120 cells of a stratified sample. */
  const twoKeep = verdictTwo('Could not check for updates.', 'da', { out: 'Kan ikke tjekke for opdateringer.' },
    { instruct: { out: 'I could not check for updates.' }, m2m: { out: 'Could not check for updates.' } });
  ok(twoKeep.state === 'proven', 'both readers keeping the sense must prove');
  const twoLose = verdictTwo('Could not check for updates.', 'ne', { out: 'तर अहिले त्यो घर पूरै खाली छ ।' },
    { instruct: { out: 'The house was completely empty.' }, m2m: { out: 'The house was completely empty.' } });
  ok(twoLose.state === 'drift', 'two readers losing the sense must be drift - the only state that writes English');
  const twoDisagree = verdictTwo('Could not check for updates.', 'tr', { out: 'Güncellemeleri kontrol edemiyordum.' },
    { instruct: { out: 'I could not check the updates.' }, m2m: { out: 'I couldn’t check the dates.' } });
  ok(twoDisagree.state === 'unproven', 'readers that disagree must leave the cell unproven, not condemn it');
  const insSilent = verdictTwo('Could not check for updates.', 'kn', { out: 'ಅಷ್ಟಕ್ಕೂ update ಮಾಡ್ತಾ ಇದ್ದೀನಿ.' },
    { instruct: { out: null, rejected: 'untranslated_fragment' }, m2m: { out: 'It is up to date.' } });
  ok(insSilent.state === 'unproven', 'an instruct refusal is a hold, never a drift');
  const noReaders = verdictTwo('Could not check for updates.', 'kn', { out: 'ಅಷ್ಟಕ್ಕೂ update ಮಾಡ್ತಾ ಇದ್ದೀನಿ.' }, {});
  ok(noReaders.state === 'refused', 'no reader at all is a refusal, not a drift');
  /* the worker's two holes, kept as skips rather than proofs */
  ok(verdict('Photo', 'ja', { out: '写真' }, { out: 'Photo' }).state === 'skipped', 'a short label must be a skip, not a proof');
  ok(verdict('Paid', 'ja', { out: '支払済' }, { out: 'Paid' }).state === 'skipped', 'a one-word short source must be a skip');
  /* an empty answer is a refusal even when the route calls it a result */
  ok(verdict('Amount due', 'ja', { out: '   ' }, null).state === 'refused', 'an empty answer must classify as refused');
  /* the comparison itself: the worker's near() must not prove unrelated words */
  /* Placeholders: a renamed one, a dropped one and an added one are broken strings, and the back-translation
     can look perfect in every case because the placeholder is not language. Each case also has its
     known-right twin, so the rule cannot pass by refusing everything. */
  ok(placeholdersKept('Battery is {v1}.', 'Batterie ist {v1}.'), 'a placeholder kept in place must pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie: {v2}.'), 'a renamed placeholder must not pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie.'), 'a dropped placeholder must not pass');
  ok(!placeholdersKept('Battery is {v1}.', 'Batterie {v1} {v2}.'), 'an added placeholder must not pass');
  const renamed = verdict('Battery is {v1}.', 'de', { out: 'Batterie: {v2}.' }, { out: 'Battery is {v2}.' });
  ok(renamed.state === 'drift' && renamed.why === 'placeholder', 'a renamed placeholder must be a drift with its own reason');
  const keptPh = verdict(FIXTURE, 'ja', { out: FIXTURE_OUT }, { out: FIXTURE });
  ok(keptPh.state === 'proven', 'a kept placeholder must still be proven');
  ok(verdict('Photo {n}', 'ja', { out: '写真 {n}' }, null).state !== 'proven', 'a short label with a placeholder is never proven on the label rule');
  ok(!near('payment', 'payslip'), 'near() must not match unrelated words that share a prefix by accident of length');
  /* The name rule: the Latin stem survives and an ending the language requires may be attached. */
  ok(nameEndingInfo('Code Canvas-is', 'Code Canvas', 'et')?.allowed === true, 'an Estonian inessive on a Latin name is allowed');
  ok(nameEndingInfo('Code Canvas:ssa', 'Code Canvas', 'fi')?.allowed === true, 'a Finnish inessive with a separator is allowed');
  ok(nameEndingInfo('Code Canvas-ban', 'Code Canvas', 'hu')?.allowed === true, 'a Hungarian inessive is allowed');
  ok(nameEndingInfo('Code Canvasen', 'Code Canvas', 'eu')?.allowed === true, 'a Basque inessive with the epenthetic vowel is allowed');
  ok(nameEndingInfo('Code Canvasn', 'Code Canvas', 'eu')?.allowed === false, 'a Basque inessive with the epenthetic vowel missing is not allowed');
  ok(nameEndingInfo('PRISMA', 'PRISM', 'es')?.allowed === false, 'a different word built on the name is still drift');
  ok(nameEndingInfo('PRISMA', 'PRISM', 'it')?.allowed === false, 'and in Italian too');
  ok(nameEndingInfo('Code Canvasx', 'Code Canvas', 'fi')?.allowed === false, 'letters that are not an ending are still drift');
  ok(senseKept('Total amount due', 'Total amount due'), 'an identical back-translation must keep sense');
  /* The guard is proved, not asserted: run this file as a CLI with DATUM_TR unset and require the refusal.
     A future import that restores a default host fails this case instead of quietly spending neurons. */
  try {
    const env = { ...process.env };
    delete env.DATUM_TR;
    const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--cells', '/dev/null', '--target', 'ja'], { env, encoding: 'utf8' });
    if (r.status !== 3) bad.push('with DATUM_TR unset the prover exited ' + r.status + ', not 3: a default host is back');
    else if (!/COULD-NOT-RUN: DATUM_TR is not set/.test(r.stdout || '')) bad.push('with DATUM_TR unset the prover exited 3 but did not say which input was missing');
  } catch (e) { bad.push('the refusal case could not be run: ' + e.message); }
  if (bad.length) { bad.forEach((b) => console.error('self-test FAILED: ' + b)); return 1; }
  console.log('self-test passed: two readers must agree to prove or to condemn, an instruct refusal is a hold and never a drift, '
    + 'a paraphrase in another modal or person proves while an answer about something else drifts, a synonym or a partly '
    + 'shared answer is held, a flipped polarity never proves, a refusal is refused and never drift, '
    + 'a short label and a one-word source are skips rather than proofs, an empty answer is a refusal, a CLI run with DATUM_TR unset refuses instead of guessing a host, a name that takes the ending its language requires is allowed while PRISMA for PRISM is not, and the comparison '
    + 'does not prove an unrelated word, a placeholder that is renamed, dropped or added is a drift with its own reason, and a name that is only part of a longer word is a drift before any reader is asked');
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
  if (argv.includes('--selftest')) return selftest();
  if (!BASE) {
    console.log('COULD-NOT-RUN: DATUM_TR is not set, so which route this proves against is unknown. Name it: DATUM_TR=https://<worker> node tools/release/i18n_roundtrip_prover.mjs ...');
    return 3;
  }
  const cellsPath = arg('cells');
  const target = arg('target');
  if (!cellsPath || !target) { console.error('COULD-NOT-RUN: --cells and --target are required'); return 3; }
  const fs = await import('node:fs');
  const raw = JSON.parse(fs.readFileSync(cellsPath, 'utf8'));
  const cells = (Array.isArray(raw) ? raw : raw.cells || []).map((c) => (typeof c === 'string' ? { source: c } : c))
    .filter((c) => c && c.source);
  if (!cells.length) { console.error('COULD-NOT-RUN: no cells in ' + cellsPath); return 3; }
  const results = await prove(cells, target, parseInt(arg('batch', '20'), 10), arg('model', 'llama'));
  const by = results.reduce((m, r) => (m[r.state] = (m[r.state] || 0) + 1, m), {});
  const out = { target, route: BASE, cells: results.length, by, results };
  const outPath = arg('json');
  if (outPath) fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ target, cells: results.length, by, drift: results.filter((r) => r.state === 'drift').slice(0, 10) }, null, 1));
  if ((by.refused || 0) === results.length) { console.error('COULD-NOT-RUN: the route refused every cell, so nothing was proven'); return 3; }
  return (by.drift || 0) > 0 ? 1 : 0;
}

/* Importable: the fill calls verdict() to decide whether a cell may be written, so this file must not
   run a measurement when it is imported. */
const invokedDirectly = process.argv[1] && /i18n_roundtrip_prover\.mjs$/.test(process.argv[1]);
if (invokedDirectly) main().then((rc) => process.exit(rc)).catch((e) => { console.error('COULD-NOT-RUN: ' + e.message); process.exit(3); });
