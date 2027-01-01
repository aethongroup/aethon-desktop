/* WHAT A CELL IS TRANSLATED FROM, AND WHEN ITS VALUE CANNOT BE AN ANSWER TO IT - one definition, two users.
 *
 * The fill asks a cell and refuses a bad answer; the slot list decides which cells a run asks for at all. Both
 * need the same rule, and a second copy of it is how a fleet ends up with a queue that disagrees with its guard.
 * So the rule lives here and both import it.
 *
 * The defect it exists for, measured 2026-12-23: ORBIT keys its packs by identifier (s3_reset_q) and the fill sent
 * the key itself as the string to translate, so 87 cells came back as the key answered in the target language
 * ("s3_reset_q weergawe", "items_hier_folders_en_bestande") while every shape check passed. A check on the shape of
 * an answer cannot tell whether the answer is to the question asked.
 */

/* The English value is the source. A key with no English value is its own source only when it is prose: cortex and
   desk-src carry English sentences as keys and an empty en value, and refusing those would stop that whole lane. */
export function sourceFor(key, en) {
  const k = String(key);
  const v = en && typeof en[key] === 'string' && en[key].trim() ? en[key] : null;
  if (v) return { src: v, from: 'english' };
  return { src: k, from: /\s/.test(k) ? 'key-prose' : 'none' };
}

/* A value that repeats its own key, or a cell with no source at all. Named, because the person who finds a cell
   still in English needs to know it was never translatable rather than that the route failed.

   THE THIRD ARGUMENT IS THE CODE'S OWN ANSWER, and it is what stops this rule refusing words. A single-token key
   whose source is the key itself is an identifier only if the product never asks for it: "s3_reset_q" is an
   identifier, "build" is the word the About panel prints. Measured 2027-01-01, the shape test alone was holding
   38 German cells in prism, 13 in ident and 57 in cortex in English - all of them copy. So when the caller has
   an asks-set (tools/release/i18n-asked.mjs) and the key is in it, the cell is translatable and gets no defect;
   when the caller has none, or the key is not in it, the refusal stands exactly as before. The rule fails closed:
   no evidence means the old answer, never a guess. */
export function sourceDefect(key, src, out, asked) {
  const k = String(key);
  if (String(src) === k && !/\s/.test(k)) {
    if (asked && typeof asked.has === 'function' && asked.has(k)) return null;
    return 'no-english-source';
  }
  if (String(src) !== k) {
    const re = new RegExp('(^|[^A-Za-z0-9_])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9_]|$)');
    if (re.test(String(out)) && !re.test(String(src))) return 'key-echo';
  }
  return null;
}

/* A value that dropped what the source carries: a placeholder the app substitutes, or a brand term that must stay
   Latin. This is the selection rule for the queue, not the write-time verdict: the fill has its own richer guards
   (brandCheck, shapeCheck, fragmentCheck) and refuses with a longer reason. What matters here is only whether the
   cell needs asking again. */
export function answerDefect(src, out) {
  const s = String(src); const o = String(out);
  const ph = (x) => (x.match(/\{[a-zA-Z0-9_]+\}|%[sd]|\$\{[a-zA-Z0-9_]+\}/g) || []).slice().sort().join('|');
  if (ph(s) && ph(s) !== ph(o)) return 'placeholder';
  for (const b of s.match(/[A-Z]{3,}/g) || []) if (!o.includes(b)) return 'brand';
  return null;
}

/* The one call both users make: the source for a cell, and the reason it cannot be written as it stands. */
export function cellVerdict(key, en, out, asked) {
  const { src, from } = sourceFor(key, en);
  if (from === 'none') return { src, from, defect: 'no-english-source' };
  return { src, from, defect: sourceDefect(key, src, out, asked) || (out == null ? null : answerDefect(src, out)) };
}
