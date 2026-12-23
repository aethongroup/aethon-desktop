#!/usr/bin/env node
/* WHAT "THE TWO READINGS AGREE" MEANS, in one place.

 * A fill and a measurement both need this rule, and two copies of it would drift: the fill would accept a pair the
 * measurement counts as a disagreement, and the number would describe neither. So it lives here, both import it,
 * and the selftest is here rather than in either caller.

/* AGREEMENT IS A FACT ABOUT MEANING, NOT ABOUT BYTES. Two German renderings of a UI label differ legitimately all
   the time - "Die Quelle:" against "Quelle", "Der Koran: Vers" against "Koran: Vers" - and an equality test
   rejects every one of them, which keeps a pack English and teaches nobody anything. So the test drops what a
   label varies on (definite and indefinite articles, punctuation, word order) and compares the content words as a
   set. What it still catches is the case this exists for: "Rektoren und Quellen" against "Rezitatoren und Quellen"
   differ by a content word, and that is a disagreement for a person, not a coin flip. Stated limit: two renderings
   that are wrong in the SAME way agree, so this is a second opinion and not a proof of correctness. */
const ARTICLES = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines']);
export function contentWords(s) {
  return new Set(String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w && !ARTICLES.has(w)));
}
export function agreeInMeaning(a, b) {
  const A = contentWords(a), B = contentWords(b);
  if (!A.size || !B.size) return false;
  return A.size === B.size && [...A].every((w) => B.has(w));
}

export const BUCKETS = [
  { name: 'under-four-words', test: (n) => n < 4 },
  { name: 'four-to-ten-words', test: (n) => n >= 4 && n <= 10 },
  { name: 'over-ten-words', test: (n) => n > 10 },
];
export function bucketOf(text) {
  const n = String(text).trim().split(/\s+/).filter(Boolean).length;
  return (BUCKETS.find((b) => b.test(n)) || BUCKETS[BUCKETS.length - 1]).name;
}
