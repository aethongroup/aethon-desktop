// The hand-off from the platform splash to the page must never show a frame without the mark.
//
// On 1.9.29 the gate's frame strip read: the splash with the mark at +4289ms, nothing but the flat
// #06060d at +4959 and +6280, and the page's mark only at +7630. Two things produced that, and this
// file holds both of them shut:
//   1. the WebView painted its own background colour the moment it was attached, covering the
//      window background that carries the mark - so it stays transparent until the page reports
//      its own opening clock;
//   2. the page's mark was a CSS background, decoded when the compositor got to it - so it is an
//      <img decoding="sync">, and the decode is part of the paint that draws it.
import { readFileSync } from 'node:fs';

const ACT = readFileSync('lucid-android-src/android/app/src/main/java/com/aethon/lucid/MainActivity.java', 'utf8');
const OPEN = readFileSync('lucid-web/lucid-open.js', 'utf8');

let failed = 0;
const check = (name, fn) => {
  try { console.log('  ok   ' + name + ' - ' + fn()); } catch (e) { console.log('  FAIL ' + name + ' - ' + e.message); failed++; }
};
const assert = (c, m) => { if (!c) throw new Error(m); };

check('the window background carries the mark through the hand-off', () => {
  assert(/getWindow\(\)\.setBackgroundDrawable\(\s*new SplashMarkDrawable\(/.test(ACT),
    'the activity window no longer draws the mark - a flat fill has nothing to hand over to');
  assert(/SPLASH_BOX_DP \* SPLASH_ICON_INK/.test(ACT), 'the window mark is not sized from the platform splash box');
  return 'SplashMarkDrawable at the splash size';
});

check('the WebView does not cover that mark with its own fill before the page paints', () => {
  assert(/setBackgroundColor\(Color\.TRANSPARENT\)/.test(ACT),
    'the WebView paints an opaque background as soon as it is attached, which is the blank window the gate saw');
  assert(!/bridge\.getWebView\(\)\.setBackgroundColor\(Color\.parseColor\("#06060D"\)\);/.test(ACT.split('webOpaque')[0]),
    'the WebView is still given the flat fill at attach time');
  return 'transparent until the page reports';
});

check('it goes opaque once the page has painted, and stays that way', () => {
  const at = ACT.indexOf('if (!webOpaque)');
  assert(at > -1, 'nothing ever restores an opaque WebView - transparent for the whole session');
  const after = ACT.slice(at, at + 320);
  assert(/webOpaque = true;/.test(after), 'the restore is not guarded, so it would run on every poll');
  assert(/setBackgroundColor\(Color\.parseColor\("#06060D"\)\)/.test(after), 'the restored colour is not the app near-black');
  return 'opaque from the first page clock';
});

check('the page mark is decoded inside the paint that draws it', () => {
  assert(/createElement\('img'\)/.test(OPEN), 'the mark is not an <img> - a CSS background can be decoded after the first paint');
  assert(/setAttribute\('decoding',\s*'sync'\)/.test(OPEN), 'the mark <img> does not decode synchronously');
  assert(!/background:url\(/.test(OPEN), 'the mark is still drawn as a CSS background');
  return 'img decoding=sync';
});

check('the activity reads the overlay\'s hide line out of the page', () => {
  /* A console.log from this WebView does not reach logcat, so the overlay's own account of which
     trigger fired has to come back through evaluateJavascript. Without this the next device run
     says "hide = start + 8000" again and nothing about why. */
  assert(/ovwhy=/.test(ACT), 'the activity does not ask the page for the hide line');
  assert(/overlay hidewhy /.test(ACT), 'the activity never logs the hide line');
  assert(/hidewhy/.test(OPEN), 'the overlay never writes the hide line');
  return 'overlay hidewhy <via=...;evt=...;init=...;attr=...;frames=...;ticks=...>';
});

if (failed) { console.log(`${failed} hand-off check(s) failed`); process.exit(1); }
console.log('PASS: the mark is on screen from the platform splash to the app, with no fill-only frame');
