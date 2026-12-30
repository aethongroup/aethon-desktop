#!/usr/bin/env node
/* Every Arabic count takes one of four noun forms, and the helper that decides is only ever exercised with
 * whichever number happened to be on the screen someone was looking at.
 *
 * Why this exists. The template cards read "4 خطوة" for months because the expression that rendered them
 * picked between two forms and the fourth, fifth and eleventh case were never run. When that expression was
 * routed through arCount() on 2026-12-30 the plural came right as a side effect of the digits - which is the
 * shape of the bug: one expression renders both, so a helper with three untested branches sat behind a
 * screen that only ever showed 4.
 *
 * WHAT IT DOES. It reads arCount() out of the console source rather than restating it - a copy of the rules
 * in a test proves the copy - and drives it through every category: zero, one, two, three to ten, eleven and
 * above, and a hundred. Both languages, because the same helper serves the English sentence and an English
 * plural is not an Arabic one.
 *
 * Usage: node ident-console/tools/plural-check.mjs
 * Exit:  0 every category is right, 1 one is not, 3 the helper could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const src = path.join(here, '..', 'src', '063-console_default.mjs');
if (!fs.existsSync(src)) { console.log('COULD-NOT-RUN: the console source is not in this checkout'); process.exit(3); }
const text = fs.readFileSync(src, 'utf8');
const at = text.indexOf('function arCount');
if (at < 0) { console.log('COULD-NOT-RUN: the console source carries no arCount(), so nothing was tested'); process.exit(3); }
const arCount = text.slice(at, text.indexOf('\n', text.indexOf('}', at)) + 1);

/* The same call shape the app uses: the four Arabic forms in order, one and two and few and many. */
const FORMS = ['خطوة', 'خطوتين', 'خطوات', 'خطوة'];
const build = (lang) => {
  const NFN = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-GB');
  const fmtN = (n) => (Number.isFinite(Number(n)) ? NFN.format(Number(n)) : String(n));
  return new Function('fmtN', 'LANG', arCount + `
    return (n, enSing, enPlur, ar) => {
      const k = Math.abs(Math.trunc(Number(n) || 0));
      return LANG === 'ar' ? fmtN(k) + ' ' + arCount(k, ar[0], ar[1], ar[2], ar[3])
                           : fmtN(k) + ' ' + (k === 1 ? enSing : enPlur);
    };`)(fmtN, lang);
};

const AR = build('ar'), EN = build('en');
const EXPECT = [
  [0, '٠ خطوة'], [1, '١ خطوة'], [2, '٢ خطوتين'], [3, '٣ خطوات'], [4, '٤ خطوات'],
  [10, '١٠ خطوات'], [11, '١١ خطوة'], [12, '١٢ خطوة'], [100, '١٠٠ خطوة'], [102, '١٠٢ خطوة'],
];
const EN_EXPECT = [[1, '1 step'], [2, '2 steps'], [3, '3 steps'], [11, '11 steps']];

let bad = 0;
for (const [n, want] of EXPECT) {
  const got = AR(n, 'step', 'steps', FORMS);
  if (got !== want) { bad++; console.log(`FAIL ar ${n}: got "${got}", expected "${want}"`); }
}
for (const [n, want] of EN_EXPECT) {
  const got = EN(n, 'step', 'steps', FORMS);
  if (got !== want) { bad++; console.log(`FAIL en ${n}: got "${got}", expected "${want}"`); }
}
/* The control: the check must be able to fail. Feed it a helper that ignores the category and require the
   comparison to notice, so a green run says the comparison ran and not that it looked away. */
const blind = new Function('fmtN', 'LANG', 'return (n, enSing, enPlur, ar) => fmtN(n) + " " + ar[0];')((x) => String(x), 'ar');
if (blind(3, 'step', 'steps', FORMS) === EXPECT[3][1]) {
  console.log('COULD-NOT-RUN: a helper that always returns the singular was not caught, so this check proves nothing');
  process.exit(3);
}
console.log(`control: a helper that ignores the category is caught (it would read "${blind(3, 'step', 'steps', FORMS)}" where "${EXPECT[3][1]}" is right)`);
console.log(bad ? `FAIL: ${bad} of ${EXPECT.length + EN_EXPECT.length} forms are wrong` : `PASS: all ${EXPECT.length} Arabic forms and ${EN_EXPECT.length} English ones are right`);
process.exit(bad ? 1 : 0);
