#!/usr/bin/env node
/*
 * The app's opening mark is drawn at the size the platform splash draws it.
 *
 * Measured on an API 34 emulator, 412dp wide, in one run: the platform splash drew the mark at
 * 114.0dp and the page's own opening screen at 122.0dp, because the page used 0.296 of the short
 * side while the platform draws its splash icon in a fixed 288dp box. The mark then grew 1.52x on
 * top of the step, so the hand-over read as the mark shrinking and then swelling.
 *
 * The size is therefore a constant on both sides, and this test exists to keep the two sides equal:
 * the activity's constants and the page's rule must not drift apart, and the asset the constant
 * describes must still be the asset on disk.
 *
 * The ink fraction below was measured from the PNGs (>8 alpha, PIL): 346px of 864px at xxhdpi,
 * 115 of 288 at mdpi. This test checks the canvas of every bucket, not the pixels, so a swapped
 * asset with the same canvas would not be caught here - the numbers are recorded in the comment so
 * that whoever swaps it recomputes them.
 *
 * Run: node tests/lucid-splash-size.mjs
 */
import { readFileSync } from 'node:fs';

const JAVA = readFileSync('lucid-android-src/android/app/src/main/java/com/aethon/lucid/MainActivity.java', 'utf8');
const OPEN = readFileSync('lucid-web/lucid-open.js', 'utf8');

const BUCKETS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const INK = 346 / 864;      /* measured */
const MARK_DP = 320 / 3;    /* splash_mark.png intrinsic, xxhdpi */

const failures = [];
function check(name, fn) {
  try { console.log('  ok   ' + name + ' - ' + fn()); }
  catch (e) { failures.push(name); console.log('  FAIL ' + name + ' - ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

function pngSize(path) {
  const b = readFileSync(path);
  assert(b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), path + ' is not a PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

check('the splash icon is a 288dp canvas in every density bucket', () => {
  for (const [bucket, factor] of Object.entries(BUCKETS)) {
    const [w, h] = pngSize(`lucid-android-src/android/app/src/main/res/drawable-${bucket}/splash_icon.png`);
    assert(w === h, `${bucket}: splash_icon is ${w}x${h}, not square`);
    const dp = w / factor;
    assert(Math.abs(dp - 288) < 0.6, `${bucket}: splash_icon is ${dp.toFixed(1)}dp, not 288dp`);
  }
  return '288dp in all five buckets';
});

check('the activity and the page use the same two sizes', () => {
  const box = JAVA.match(/SPLASH_BOX_DP = ([\d.]+)f/);
  const ink = JAVA.match(/SPLASH_ICON_INK = ([\d.]+)f/);
  assert(box && ink, 'MainActivity has no SPLASH_BOX_DP / SPLASH_ICON_INK');
  assert(Number(box[1]) === 288, `the activity's box is ${box[1]}dp, not 288dp`);
  assert(Math.abs(Number(ink[1]) - INK) < 0.003,
    `the activity's ink is ${ink[1]}, the asset measures ${INK.toFixed(4)}`);
  assert(OPEN.includes(`Math.round(${box[1]} * ${ink[1]})`),
    `the page does not compute the splash size from the activity's own numbers (288 * ${ink[1]})`);
  assert(OPEN.includes('Math.round(320 / 3)'),
    'the page has no below-Android-12 size: the starting window draws splash_mark at 320px/3');
  return `288dp x ${ink[1]} = ${Math.round(288 * Number(ink[1]))}dp, or ${Math.round(MARK_DP)}dp below Android 12`;
});

check('the page uses the splash size when it knows it, and only then the screen fraction', () => {
  assert(/var S0 = SPLASH_DP \|\| Math\.round\(Math\.min\(innerWidth, innerHeight\) \* 0\.296\)/.test(OPEN),
    'the page no longer prefers the splash size over the fraction of the short side');
  assert(/Android\\s\+\(\\d\+\)/.test(OPEN), 'the page no longer reads the Android version out of the user agent');
  return 'splash size first, fraction only where there is no splash';
});

check('nothing in the animation draws the mark smaller than its first frame', () => {
  /* The gate caught the mark at 107.3dp on a frame taken mid-pulse against the splash's 114.0dp: the
     pulse scaled the mark to 0.925 of its box. The first frame is the splash's size and the animation
     may only grow from it. */
  const bad = OPEN.match(/scale\(\(1 - [\d.]+ \* dip\)\)/);
  assert(!bad, 'the pulse still scales the mark below 1.0: ' + (bad && bad[0]));
  assert(/scale\(' \+ \(1 \+ 0\.06 \* dip\) \+ '\)'/.test(OPEN), 'the pulse no longer swells the mark');
  return 'pulse swells from 1.0, never under it';
});

console.log('\n' + (failures.length ? failures.length + ' failed' : '4 passed, 0 failed'));
process.exit(failures.length ? 1 : 0);
