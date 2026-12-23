#!/usr/bin/env node
/* THE KEYBOARD LIFT, WITH BOTH WIDTHS' OWN NUMBERS IN ONE PLACE.
 *
 * The device gate measured the composer under the keyboard at 411 CSS px and on the keyboard at 360
 * (run 51226762012). The two widths differ in which signal moves: at 360 the visual viewport shrinks and
 * the page's own measurement is the lift; at 411 the visual viewport does not move and the shell's ime is
 * the only thing that knows the keyboard is up. A fix for one width that double-counts the other is worse
 * than the bug, so both cases are asserted here, with the numbers the runs actually reported.
 *
 * The numbers, verbatim from run 51226762012's logcat and insets lines:
 *   360: page "probe=kb inner=800 client=800 vv=800 lift=299 composer=491", keyboard top 501 of 800.
 *        The page reports inner=vv=800 because the shell resized the window; the lift comes from the
 *        layout box (800) against the visual viewport (501).
 *   411: shell "insets ... ime=872 imeFrame=872 decorH=1920 visBottom=1048", dpr 2.625, so the keyboard is
 *        872/2.625 = 332 CSS px of a 731 CSS px layout, and the visual viewport does not move.
 *
 * Run: node tests/lucid-keyboard-inset-cases.mjs
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const mod = require(path.join(here, '..', 'lucid-web', 'keyboard-inset.js'));
const compute = mod.compute;

let fails = 0;
const check = (name, got, want) => {
  if (got === want) { console.log(`PASS: ${name} -> ${got}`); return; }
  console.log(`FAIL: ${name} -> ${got}, expected ${want}`); fails++;
};

/* 360 CSS px, keyboard up: the layout box is 800 and the visual viewport is 501. The shell's own claim is
   the same 299 (dpr 1), and it must not be added to the viewport's movement. */
check('360 keyboard up: the viewport movement is the lift, once',
  compute({ layoutHeight: 800, innerHeight: 800, vvHeight: 501, vvOffsetTop: 0, shellIme: 299 }), 299);
check('360 keyboard up: the shell agreeing with the viewport does not double it',
  compute({ layoutHeight: 800, innerHeight: 800, vvHeight: 501, vvOffsetTop: 0, shellIme: 299 }), 299);

/* 360 with the keyboard down: nothing to lift. */
check('360 keyboard down: no lift',
  compute({ layoutHeight: 800, innerHeight: 800, vvHeight: 800, vvOffsetTop: 0, shellIme: 0 }), 0);

/* 411 CSS px, keyboard up: the visual viewport does NOT move, and the shell's 872 device px arrive as the
   332 CSS px the page compares against its 731 px layout. */
check('411 keyboard up: the shell ime is the lift when the viewport does not move',
  compute({ layoutHeight: 731, innerHeight: 731, vvHeight: 731, vvOffsetTop: 0, shellIme: 332 }), 332);

/* 411 with the shell's raw device pixels - the value the page wrote before index.html divided by dpr. It is
   above 85% of the layout, so it must be discarded rather than clamped into a lift nobody measured. */
check('411 keyboard up: raw device pixels are discarded, not clamped',
  compute({ layoutHeight: 731, innerHeight: 731, vvHeight: 731, vvOffsetTop: 0, shellIme: 872 }), 0);

/* A number from the wrong place entirely (the 268079 px that once arrived) stays discarded. */
check('411: a wild shell value is discarded',
  compute({ layoutHeight: 731, innerHeight: 731, vvHeight: 731, vvOffsetTop: 0, shellIme: 268079 }), 0);

/* The sum is never the answer: with both signals present the lift is the larger one, never both. */
check('both signals present: the larger one, never the sum',
  compute({ layoutHeight: 731, innerHeight: 731, vvHeight: 399, vvOffsetTop: 0, shellIme: 332 }), 332);

/* A few pixels of jitter are not a keyboard. */
check('a 3 px viewport change is not a keyboard',
  compute({ layoutHeight: 731, innerHeight: 731, vvHeight: 728, vvOffsetTop: 0, shellIme: 0 }), 0);

/* AND THE SETTER THAT FEEDS IT. compute() is right only if --ime arrives in CSS pixels; the shell sends
   device pixels. This asserts the page divides, because the whole 411 defect was this setter writing 872
   device pixels into a value compared against a 731 CSS px layout. */
import { readFileSync } from 'node:fs';
const html = readFileSync(path.join(here, '..', 'lucid-web', 'index.html'), 'utf8');
const at = html.indexOf('window.__aethonInsets=function');
const end = at < 0 ? 0 : html.indexOf('</script>', at);
const setter = at < 0 || end < 0 ? '' : html.slice(at, end);
if (/_d\s*=\s*window\.devicePixelRatio/.test(setter) && /i\.ime\s*\/\s*_d/.test(setter)) {
  console.log('PASS: the inset setter divides the shell\'s ime by devicePixelRatio before writing --ime');
} else {
  console.log('FAIL: the inset setter writes the shell ime without dividing by devicePixelRatio, so at 411 the value is 2.625x the keyboard and compute() discards it');
  fails++;
}

console.log();
if (fails) { console.log(`RESULT: ${fails} case(s) failed`); process.exit(1); }
console.log('RESULT: all cases passed');
