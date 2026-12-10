#!/usr/bin/env node
/* Arabic is cursive. Any tracking between its letters breaks the joins, and the reader sees broken text
 * while every letter is correct - the same class of defect as an English string inside an RTL page.
 *
 * A rule without a fixture that makes it fail has never been seen working, so this measures the fix twice:
 *
 *   static   every stylesheet that declares letter-spacing or word-spacing must carry the language guard,
 *            otherwise a future stylesheet reintroduces the defect in a file nobody re-reads
 *   rendered a known Arabic word, rendered by real Chrome through the product's own stylesheet, measured
 *            three ways: with tracking applied (the defect), through the guard, and with no spacing at all.
 *            The guard passes only when its width equals the unspaced width and the tracked width is wider.
 *            A screenshot cannot show this: the difference is a few pixels of gap between joined letters.
 *
 *   node tools/release/i18n_arabic_tracking.mjs            # both halves
 *   node tools/release/i18n_arabic_tracking.mjs --static   # stylesheets only (no browser)
 *   node tools/release/i18n_arabic_tracking.mjs --shot /downloads/tracking.png
 *
 * Exit 1 on any failure, and it prints the widths it measured so the numbers can be quoted.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const ONLY_STATIC = argv.includes('--static');
const SHOT = opt('shot', '');

const SHEETS = [
  ['EON', 'eon-web/eon.css'],
  ['CORTEX site', 'cortex/site-src/public/app.css'],
  ['CORTEX desk', 'cortex/desk-src/app/app.css'],
  ['LUCID', 'lucid-web/styles.css'],
  ['LUCID looks', 'lucid-web/looks.css'],
  ['LUCID redesign', 'lucid-web/redesign.css'],
];
const INLINE = [
  ['FORGE site', 'forge-site/index.html'],
  ['PRISM', 'prism/desk-src/app/index.html'],
];
const GUARD = 'html[lang^="ar"] *';
const WORD = 'السلام عليكم';

let failed = 0;
const tracks = (s) => (s.match(/(^|[;{\s])letter-spacing\s*:|(^|[;{\s])word-spacing\s*:/g) || []).length;

console.log('-- static: a stylesheet that tracks must also carry the Arabic guard');
for (const [name, rel] of SHEETS) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { console.log(`${name.padEnd(14)} MISSING ${rel}`); failed++; continue; }
  const s = fs.readFileSync(p, 'utf8');
  const n = tracks(s), guarded = s.includes(GUARD);
  const carved = s.includes(':not(.brand-mark)');
  const ok = (n === 0 || guarded) && (!guarded || carved);
  if (!ok) failed++;
  console.log(`${name.padEnd(14)} ${String(n).padStart(3)} tracking rule(s)  guard ${guarded ? 'present' : 'ABSENT'}  wordmark carve-out ${carved ? 'present' : 'ABSENT'}  ${ok ? 'ok' : 'FAIL'}`);
}
for (const [name, rel] of INLINE) {
  const p = path.join(ROOT, rel);
  /* A file that is not there is not a file with zero tracking rules: an empty string would report "0 rules, ok"
     for a stylesheet that was never read. Stop and name it, the way the sheet loop above already does. */
  if (!fs.existsSync(p)) { console.log(`${name.padEnd(14)} MISSING ${rel}`); failed++; continue; }
  const s = fs.readFileSync(p, 'utf8');
  const n = tracks(s), guarded = s.includes(GUARD);
  const ok = n === 0 || guarded;
  if (!ok) failed++;
  console.log(`${name.padEnd(14)} ${String(n).padStart(3)} tracking rule(s) inline  guard ${guarded ? 'present' : 'ABSENT'}  ${ok ? 'ok' : 'FAIL'}`);
}

if (!ONLY_STATIC) {
  /* The rendered half uses the product's own stylesheet, not a copy of the rule: a guard that only works in
     a fixture that reimplements it proves nothing about the sheet the app ships. */
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
  if (!chrome) {
    console.log('rendered: UNMEASURED - no Chrome on this machine, so the widths were not read. Not a pass.');
    failed++;
  } else {
    /* Three pages, because the trap is a case a single page cannot show: :lang(ar) and [dir="rtl"] do not match
       an element that declares neither, and a bare element inside an Arabic document is exactly what the console
       showed. So page A is an Arabic document with a bare span, page B is the same span in an English document
       (the control that proves the Latin rules still work), and page C carries the tracked defect. */
    const css = path.join(ROOT, 'cortex/site-src/public/app.css');   // the sheet with body{letter-spacing:-.01em}
    const page = (lang, dir, extra) => `<!doctype html><html lang="${lang}"${dir ? ` dir="${dir}"` : ''}><head><meta charset="utf-8">
<link rel="stylesheet" href="file://${css}">
<style>#plain,#broken{font:20px system-ui,sans-serif;display:inline-block;white-space:nowrap}
#broken{letter-spacing:3px}</style></head><body>
<span id="plain">${WORD}</span><br><span id="broken">${WORD}</span><br>${extra}
<script>
 /* Measure the text, not the box: a probe carrying a real selector brings its padding and font size with it,
    and comparing boxes then compares padding, which is how a first run reported a clean element as broken. */
 const w=(id)=>{const el=document.getElementById(id);if(!el)return -1;const r=document.createRange();r.selectNodeContents(el);return r.getBoundingClientRect().width};
 const ls=(id)=>{const el=document.getElementById(id);return el?getComputedStyle(el).letterSpacing:'none'};
 document.title='MEASURED '+JSON.stringify({plain:w('plain'),broken:w('broken'),bare:w('bare'),mark:w('mark'),ls_mark:ls('mark'),ls_prose:ls('prose'),
   ls_bare:ls('bare'),ls_broken:ls('broken'),body:getComputedStyle(document.body).letterSpacing});
</script></body></html>`;
    const files = {
      /* the trap: a bare span, no lang, no dir, inside an Arabic document */
      ar: page('ar', 'rtl', '<span id="bare" style="letter-spacing:3px">' + WORD + '</span>'
        + '<span id="mark" class="brand-mark" style="letter-spacing:3px">EON</span>'
        + '<span id="prose" style="letter-spacing:3px">' + WORD + '</span>'),
      /* the control: the same bare span in an English document, where the tracking must survive */
      en: page('en', '', '<span id="bare" style="letter-spacing:3px">' + WORD + '</span>'),
    };
    const run = (html, shot) => {
      const tmp = path.join('/tmp', 'arabic-tracking-' + Math.random().toString(36).slice(2) + '.html');
      fs.writeFileSync(tmp, html);
      const args = ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--virtual-time-budget=3000', '--dump-dom', 'file://' + tmp];
      if (shot) args.push('--screenshot=' + shot);
      let dom = '';
      try { dom = execFileSync(chrome, args, { encoding: 'utf8', maxBuffer: 1 << 24 }); } catch (e) { dom = String((e && e.stdout) || ''); }
      const m = dom.match(/MEASURED (\{[^<]*\})/);
      return m ? JSON.parse(m[1].replace(/&quot;/g, '"')) : null;
    };
    const A = run(files.ar, SHOT || '');
    const B = run(files.en);   // the defect is measured here: in the Arabic document the guard covers #broken too
    if (!A || !B) { console.log('rendered: UNMEASURED - the page did not report widths, so nothing is known. Not a pass.'); failed++; }
    else {
      /* Every width compared here is the same word at the same font size, and the only difference between the
         pair is the tracking. A probe that borrows a real selector also borrows its font size, and the first
         version of this compared a 27px heading against a 20px span and called a clean element broken. The
         selector case is asserted on the computed value instead, which is exact. */
      const defectIsReal = B.broken > B.plain + 2;
      /* TRACKING_TOLERANCE_PX: how close two widths must be before the fixture calls them equal.
         It is 0.6px on purpose, and the number is written down because a tolerance that is too large
         makes every future run green. What it is measured against: the defect this guard exists for is
         3.17px wide (108.95 -> 112.13 on the same word at 3px tracking), so 0.6 is about five times
         smaller than the thing it must catch. What it must absorb: Chrome's sub-pixel layout rounding,
         seen at 0.17px on a 0.5px-tolerance badge in an earlier version of this check - which passed
         with the guard removed, which is why 0.5 was not enough and a width alone is not enough. The
         letter-spacing value is asserted exactly ('normal') as well, so the tolerance only has to
         decide the width, never the defect on its own. If the tracked/untracked gap ever narrows under
         1.2px, this number has to be re-derived rather than kept. */
      const TRACKING_TOLERANCE_PX = 0.6;
      const arabicNeutral = A.ls_broken === 'normal' && Math.abs(A.broken - A.plain) < TRACKING_TOLERANCE_PX;
      const bareCovered = A.ls_bare === 'normal';
      const latinKeepsTracking = B.ls_broken !== 'normal' && B.ls_bare !== 'normal';
      /* The carve-out is the one place the guard deliberately does not apply, so it is asserted in both
         directions in the same Arabic document: the marked wordmark keeps its 3px, the unmarked span with
         the same inline style next to it does not. A carve-out that leaked would neutralise the wordmark
         (invisible), and one that swallowed its neighbours would leave Arabic tracked (the defect). */
      const markKeeps = A.ls_mark === '3px';
      const markDoesNotLeak = A.ls_prose === 'normal';
      const ok = defectIsReal && arabicNeutral && bareCovered && latinKeepsTracking && markKeeps && markDoesNotLeak;
      if (!ok) failed++;
      console.log(`rendered (English document): plain ${B.plain}px, the same word with 3px tracking ${B.broken}px - tracking widens it by ${(B.broken - B.plain).toFixed(2)}px, letter-spacing ${B.ls_broken}`);
      console.log(`rendered (Arabic document): plain ${A.plain}px, the same word through the guard ${A.broken}px, letter-spacing ${A.ls_broken}`);
      console.log(`rendered (Arabic document): a bare element with no lang and no dir of its own resolves to letter-spacing ${A.ls_bare}; in an English document the same element keeps ${B.ls_bare}`);
      console.log(`rendered (Arabic document): a .brand-mark wordmark keeps letter-spacing ${A.ls_mark}, and an unmarked span with the same 3px next to it resolves to ${A.ls_prose}`);
      console.log(`rendered: tracking widens the word ${defectIsReal ? 'yes' : 'NO'}; Arabic neutralises it ${arabicNeutral ? 'yes' : 'NO'}; bare element covered ${bareCovered ? 'yes' : 'NO'}; Latin untouched ${latinKeepsTracking ? 'yes' : 'NO'}; wordmark carve-out ${markKeeps ? 'holds' : 'LEAKS'}; carve-out scoped ${markDoesNotLeak ? 'yes' : 'NO'}  ${ok ? 'ok' : 'FAIL'}`);
      if (SHOT) console.log('screenshot: ' + SHOT);
    }
  }
}
console.log(failed ? `FAIL: ${failed} problem(s) - the guard is not doing its job` : 'ok: no stylesheet tracks Arabic and the rendered width proves the guard');
process.exit(failed ? 1 : 0);
