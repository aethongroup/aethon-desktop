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
  {
    name: 'no keyboard, nothing focused',
    input: { innerHeight: 800, vvHeight: 800, shellIme: 0 },
    want: 0,
    why: 'a page with no keyboard must not lift anything'
  },
  {
    name: 'a real keyboard: the visual viewport is 480 of 800',
    input: { innerHeight: 800, vvHeight: 480, shellIme: 0 },
    want: 320,
    why: 'this is the case the phone measured and the CSS never applied'
  },
  {
    name: 'the shell lies low (299 under an 860px keyboard)',
    input: { innerHeight: 1920, vvHeight: 1060, shellIme: 299 },
    want: 860,
    why: 'the viewport wins when the shell under-reports; run 51042568196 line "ime=299"'
  },
  {
    name: 'the shell says 0 with the keyboard still up',
    input: { innerHeight: 1920, vvHeight: 1060, shellIme: 0 },
    want: 860,
    why: 'the same run logged "ime=0" under a keyboard that was on screen'
  },
  {
    name: 'the shell hands over an impossible number',
    input: { innerHeight: 800, vvHeight: 800, shellIme: 268079 },
    want: 0,
    why: 'an impossible value is discarded, not clamped into a lift nobody measured'
  },
  {
    name: 'the shell is plausible and the viewport says nothing',
    input: { innerHeight: 800, vvHeight: 0, shellIme: 300 },
    want: 300,
    why: 'a browser without visualViewport still lifts by what the shell claims'
  },
  {
    name: 'the window already shrank (an app that resizes itself)',
    input: { innerHeight: 480, vvHeight: 480, shellIme: 0 },
    want: 0,
    why: 'a lift on top of a resize would be counted twice and push the composer off screen'
  },
  {
    name: 'the visual viewport is scrolled down by 40',
    input: { innerHeight: 800, vvHeight: 480, vvOffsetTop: 40 },
    want: 280,
    why: 'offsetTop is part of the visible area, so it comes out of the keyboard'
  },
  {
    name: 'a few pixels of jitter (5 of 800)',
    input: { innerHeight: 800, vvHeight: 795 },
    want: 0,
    why: 'an autocomplete strip is not a keyboard and must not lift the composer'
  },
  {
    name: 'nonsense inputs',
    input: { innerHeight: NaN, vvHeight: 'x', shellIme: -5 },
    want: 0,
    why: 'a broken measurement reads as no keyboard, never as a lift'
  },
  {
    name: 'the window already shrank by the keyboard (resized shell)',
    input: { innerHeight: 1048, restingHeight: 1920, vvHeight: 1048, shellIme: 0 },
    want: 0,
    why: 'run 51049050695: the row moved 1137px for an 872px keyboard, which is the lift counted twice'
  },
  {
    name: 'the window shrank AND the visual viewport shrank with it',
    input: { innerHeight: 1048, restingHeight: 1920, vvHeight: 1048, vvOffsetTop: 0, shellIme: 872 },
    want: 0,
    why: 'the shell resized the window and also claims 872: neither is added on top of the resize'
  },
  {
    name: 'a window that is a little shorter but not by a keyboard',
    input: { innerHeight: 1800, restingHeight: 1920, vvHeight: 1800 },
    want: 0,
    why: 'a URL bar is not a keyboard and must not be treated as a resize by one'
  },
  {
    name: 'the window did not resize, so the viewport lift is real',
    input: { innerHeight: 1920, restingHeight: 1920, vvHeight: 1048 },
    want: 872,
    why: 'the normal case on this phone: 872px of keyboard, the row lifted exactly that'
  },
  {
    name: 'split-screen, the shell did not resize: the keyboard still lifts',
    input: { innerHeight: 600, restingHeight: 600, vvHeight: 400 },
    want: 200,
    why: 'a short window is not a keyboard; against the tallest-ever baseline this case lifts nothing and the composer sits under the keys'
  },
  {
    name: 'split-screen, the shell resized: nothing is added on top of the resize',
    input: { innerHeight: 400, restingHeight: 600, vvHeight: 400 },
    want: 0,
    why: 'the window shrank by exactly the keyboard, so the layout already did the work'
  },
  {
    name: 'a keyboard taller than the ceiling is clamped to it',
    input: { innerHeight: 1000, vvHeight: 60 },
    want: 850,
    why: 'the floor of the window stays: the composer cannot be lifted off the screen'
  }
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
  const a = compute({ innerHeight: 800, vvHeight: 800 });
  const b = compute({ innerHeight: 800, vvHeight: 800 });
  const k = compute({ innerHeight: 800, vvHeight: 480 });
  const k2 = compute({ innerHeight: 800, vvHeight: 480 });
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
