/* Selftest for the keyboard lift the page computes for itself (lucid-web/keyboard-inset.js).
   Every case is a measurement that was actually seen or a lie that was actually told:
   run 51042568196 handed the page ime=299 under an 860px keyboard, then ime=0 with the keyboard
   still up, and the composer sat under the keyboard in both frames. A guard that only passes the
   happy case is how this project keeps shipping a check that reads zero because it is broken, so
   each case below is a fault planted on purpose, and the last one proves the guard stays quiet when
   nothing is wrong.
   Run: node tools/lucid/keyboard-inset.selftest.mjs */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const mod = require(path.join(here, '..', '..', 'lucid-web', 'keyboard-inset.js'));
const compute = mod.compute;

const cases = [
  { name: 'no keyboard, nothing focused', input: { layoutHeight: 800, vvHeight: 800, shellIme: 0 }, want: 0,
    why: 'a page with no keyboard must not lift anything' },
  { name: 'a real keyboard: the visual viewport is 480 of 800', input: { layoutHeight: 800, vvHeight: 480 }, want: 320,
    why: 'this is the case the phone measured and the CSS never applied' },
  { name: 'the shell resizes the window and the layout box stays full', input: { layoutHeight: 1920, innerHeight: 1048, vvHeight: 1048 }, want: 872,
    why: 'run 51058254045 at 411: the composer sat behind the keys because the box was still 1920 tall' },
  { name: 'the layout box shrank with the window too', input: { layoutHeight: 1048, innerHeight: 1048, vvHeight: 1048 }, want: 0,
    why: 'the layout already did the work; a lift on top of it is the over-lift' },
  { name: 'the shell lies low (299 under an 860px keyboard)', input: { layoutHeight: 1920, vvHeight: 1060, shellIme: 299 }, want: 860,
    why: 'the viewport wins when the shell under-reports; run 51042568196 line "ime=299"' },
  { name: 'the shell says 0 with the keyboard still up', input: { layoutHeight: 1920, vvHeight: 1060, shellIme: 0 }, want: 860,
    why: 'the same run logged "ime=0" under a keyboard that was on screen' },
  { name: 'the shell hands over an impossible number', input: { layoutHeight: 800, vvHeight: 800, shellIme: 268079 }, want: 0,
    why: 'an impossible value is discarded, not clamped into a lift nobody measured' },
  { name: 'the shell is plausible and the viewport says nothing', input: { layoutHeight: 800, vvHeight: 0, shellIme: 300 }, want: 300,
    why: 'a browser without visualViewport still lifts by what the shell claims' },
  { name: 'the visual viewport is scrolled down by 40', input: { layoutHeight: 800, vvHeight: 480, vvOffsetTop: 40 }, want: 280,
    why: 'offsetTop is part of the visible area, so it comes out of the keyboard' },
  { name: 'a few pixels of jitter (5 of 800)', input: { layoutHeight: 800, vvHeight: 795 }, want: 0,
    why: 'an autocomplete strip is not a keyboard and must not lift the composer' },
  { name: 'nonsense inputs', input: { layoutHeight: NaN, vvHeight: 'x', shellIme: -5 }, want: 0,
    why: 'a broken measurement reads as no keyboard, never as a lift' },
  { name: 'split-screen, the shell did not resize: the keyboard still lifts', input: { layoutHeight: 600, vvHeight: 400 }, want: 200,
    why: 'a short window is not a keyboard' },
  { name: 'split-screen, the layout shrank too: nothing is added', input: { layoutHeight: 400, vvHeight: 400 }, want: 0,
    why: 'the window shrank by exactly the keyboard' },
  { name: 'the shell reports the keyboard in px, 411 shape (299dp * 2.625 = 785)', input: { layoutHeight: 1920, vvHeight: 1920, shellIme: 785 }, want: 785,
    why: 'the device measured 299dp under an 872px keyboard at 411; the shell now converts, and the page must lift by what it is given' },
  { name: 'the shell reports the keyboard in px, 360 shape (299dp * 1 = 299)', input: { layoutHeight: 800, vvHeight: 800, shellIme: 299 }, want: 299,
    why: 'at density 1 the same 299 is already pixels, which is why 360 looked right on the broken build' },
  { name: 'the visual viewport does not shrink, so the shell is the only source', input: { layoutHeight: 800, vvHeight: 800, shellIme: 299 }, want: 299,
    why: 'measured on the device: inner, client and vv were all 800 with the keyboard up' },
  { name: 'a keyboard taller than the ceiling is clamped to it', input: { layoutHeight: 1000, vvHeight: 60 }, want: 850,
    why: 'the floor of the window stays: the composer cannot be lifted off the screen' }
];

let pass = 0;
let fail = 0;
for (const c of cases) {
  const got = compute(c.input);
  if (got === c.want) {
    pass++;
    console.log(`  ok   ${c.name} -> ${got}`);
  } else {
    fail++;
    console.log(`  FAIL ${c.name} -> got ${got}, wanted ${c.want} (${c.why})`);
  }
}

/* The guard has to stay quiet when nothing is wrong: a page with no keyboard and a settled viewport
   must report 0 on every call, and a page with a keyboard must report the same number twice. */
{
  const a = compute({ layoutHeight: 800, vvHeight: 800 });
  const b = compute({ layoutHeight: 800, vvHeight: 800 });
  const k = compute({ layoutHeight: 800, vvHeight: 480 });
  const k2 = compute({ layoutHeight: 800, vvHeight: 480 });
  if (a === 0 && b === 0 && k === 320 && k2 === 320) {
    pass++;
    console.log('  ok   the guard is quiet when nothing is wrong, and steady when something is');
  } else {
    fail++;
    console.log(`  FAIL quiet-when-idle: ${a},${b},${k},${k2}`);
  }
}

console.log(`selftest: ${pass}/${pass + fail} case(s) behaved`);
if (fail) {
  console.log('SELFTEST FAIL');
  process.exit(1);
}
