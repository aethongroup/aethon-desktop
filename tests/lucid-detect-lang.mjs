#!/usr/bin/env node
/* The language detector, proved on the sentences that decide it.
 *
 * The rule it replaced counted letters, so a mostly-English sentence quoting one Arabic word
 * ("change the title to أهلاً") came out Arabic and got an Arabic reply. These cases pin the
 * word-based rule: the Arabic instruction carrying English technical words has to stay Arabic,
 * the English instruction quoting Arabic has to stay English, and a message too short to decide
 * has to return null so the caller asks instead of guessing.
 *
 * The last check runs the OLD rule on the regression case and requires it to get it wrong - a test
 * that passes both before and after a fix is not evidence that the fix did anything.
 *
 * Usage: node tests/lucid-detect-lang.mjs
 */
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../lucid-web/app.js', import.meta.url), 'utf8');
const from = src.indexOf('const SCRIPTS = [');
const to = src.indexOf('window.__detectLang = detectLang;');
if (from < 0 || to < 0) { console.log('FAIL cannot find the detector in app.js'); process.exit(1); }
const detectLang = new Function(src.slice(from, to) + '\nreturn detectLang;')();

/* The rule as it was, kept here only to prove the new test catches the old bug. */
function detectLangOld(text) {
  const s = String(text || '');
  const letters = (s.match(/[\p{L}]/gu) || []).length;
  if (letters < 3) return null;
  let best = null, bestN = 0;
  for (const [code, re] of [['ar', /[\u0600-\u06FF]/g], ['ru', /[\u0400-\u04FF]/g], ['he', /[\u0590-\u05FF]/g]]) { const n = (s.match(re) || []).length; if (n > bestN) { best = code; bestN = n; } }
  const latin = (s.match(/[A-Za-z]/g) || []).length;
  if (best === 'ar') return bestN >= 2 && bestN >= latin * 0.2 ? 'ar' : 'en';
  if (best) return bestN >= latin ? best : 'en';
  return latin >= 2 ? 'en' : null;
}

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

const cases = [
  ['Egyptian Arabic is Arabic', 'عايز أعمل صفحة فيها زرار يفتح نافذة', 'ar'],
  ['Arabic carrying English technical words stays Arabic', 'اعمل لي component فيه useState و useEffect وخليه responsive', 'ar'],
  ['Arabic with one English word stays Arabic', 'عايز أضيف button في الصفحة', 'ar'],
  ['Plain English is English', 'Build me a landing page with a hero and a signup form', 'en'],
  ['An English instruction quoting an Arabic word stays English', 'change the title to أهلاً', 'en'],
  ['An English sentence with two Arabic words stays English', 'make the button أزرق and the text أبيض', 'en'],
  ['An English technical word in the MIDDLE of an Arabic sentence stays Arabic', 'خلي الصفحة دي component في النص وخليها سريعة', 'ar'],
  ['Egyptian dialect written roughly, as a recogniser may return it, stays Arabic', 'انا عاوز اعمل صفحه فيها زرار يفتح نافذه', 'ar'],
  ['A dialect sentence with a long English term in the middle stays Arabic', 'اعمل ال useEffect ده في أول الصفحة وخليه شغال', 'ar'],
  ['Arabizi, Arabic in Latin letters with digits, is Arabic', 'ana 3ayez a3mel safha feha zorar', 'ar'],
  ['Arabizi with an English noun is Arabic', '3ayez a3mel page', 'ar'],
  ['Arabizi with one digit-bearing word and a few short words is Arabic', 'eh el mawdo3 ya bro', 'ar'],
  ['Real technical tokens are not Arabizi: h264 and 4k stay English', 'render the h264 stream at 4k', 'en'],
  ['Real technical tokens are not Arabizi: 3d and mp3 stay English', 'add a 3d toggle to the mp3 player', 'en'],
  ['Real technical tokens are not Arabizi: s3 and 2fa stay English', 'the s3 bucket and the 2fa screen', 'en'],
  ['Real technical tokens are not Arabizi: b2b and gpt4 stay English', 'b2b pricing for gpt4', 'en'],
  ['A single stray technical token cannot flip an English sentence', 'set the export to 3d', 'en'],
  ['A single word is not a language: ask', 'طيب', null],
  ['A number is not a language: ask', '123', null],
  ['An even split is not a decision: ask', 'yes أيوه', null],
];

console.log('detector');
for (const [name, text, want] of cases) {
  const got = detectLang(text);
  ok(name, got === want, `"${text.slice(0, 46)}" -> ${JSON.stringify(got)} (want ${JSON.stringify(want)})`);
}

console.log('planted fault');
const regression = 'change the title to أهلاً';
ok('the old letter rule gets the regression case wrong, so this test can fail',
  detectLangOld(regression) === 'ar' && detectLang(regression) === 'en',
  `old -> ${JSON.stringify(detectLangOld(regression))}, new -> ${JSON.stringify(detectLang(regression))}`);

if (failed) { console.log(`${failed} detector check(s) failed`); process.exit(1); }
console.log('all detector checks passed');
