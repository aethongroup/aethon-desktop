#!/usr/bin/env node
/* A key that is really the head of a sentence is not a string to translate.
 *
 * "Fix it, then press Resume below: the " shipped as a key because it was one half of a runtime
 * concatenation, so every one of the 32 languages inherited a sentence that stops at "the". The
 * machine route cannot fix that: there was never a whole sentence to translate. A key that ends in a
 * space, or in a function word that needs something after it, is a prefix, and a prefix must never
 * become a pack key.
 */
export const TRAILING = new Set(['the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with',
  'and', 'or', 'from', 'your', 'my', 'our', 'is', 'are', 'was', 'were', 'that', 'this', 'these',
  'those', 'as', 'than', 'into', 'onto', 'about', 'after', 'before', 'because', 'while', 'which']);

export function isDanglingKey(k) {
  const s = String(k == null ? '' : k);
  if (!s.trim()) return false;
  if (s !== s.trim()) return true;                 /* trailing or leading space: a fragment */
  const words = s.replace(/[.,;:!?…]+$/, '').trim().split(/\s+/);
  const last = (words[words.length - 1] || '').toLowerCase().replace(/[^a-z']/g, '');
  if (last.length === 1) return true;              /* a bare v or n: the value is appended at runtime */
  return TRAILING.has(last);
}

if (process.argv[1] && process.argv[1].endsWith('dangling-key.mjs')) {
  const bad = ['Fix it, then press Resume below: the ', 'Restored, now v', 'Add a DNS TXT record named '];
  const good = ['Fix it, then press Resume below: {{n}} finished steps are not repeated.', 'Back', 'Read-only: squads cannot modify data', 'Connected'];
  const gotBad = bad.filter(isDanglingKey), gotGood = good.filter(isDanglingKey);
  const ok = gotBad.length === bad.length && gotGood.length === 0;
  console.log('SELFTEST ' + (ok ? 'PASS' : 'FAIL') + ': prefixes refused ' + JSON.stringify(gotBad)
    + ', whole sentences kept ' + JSON.stringify(good.filter((g) => !isDanglingKey(g))));
  process.exit(ok ? 0 : 1);
}
