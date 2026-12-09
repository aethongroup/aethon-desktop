// Build-time guard: the opening screen must have a path from the app's own report to the hide, and that
// path must not depend on animation frames. REDLINE's web page shipped with no report at all and the mark
// sat out the backstop on every visit; nothing caught it because the test supplied the report itself.
// This runs on every build and fails the build if the report path is missing.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../public/cortex-open.js', import.meta.url), 'utf8');
const need = [
  ['the app up-report line', /\[cortex\] open up now=/],
  ['the report reaching the hide', /function markPainted\(\)[\s\S]{0,3000}?root\.style\.animation = 'cortexopen-out/],
  ['a non-frame path to the report', /setInterval\(function \(\) \{ if \(!done && chromeUp\(\)\) fire\(\); \}/],
  ['the hide not gated on a frame', /function watchChrome\(\)[\s\S]{0,900}?markPainted\(\);/],
  ['a logged backstop', /\[cortex\] open backstop fired now=/],
];
const missing = need.filter(([, re]) => !re.test(src)).map(([name]) => name);
const frameGated = /requestAnimationFrame\(function \(\) \{ requestAnimationFrame\(markPainted\)/.test(src);
if (frameGated) missing.push('the hide is gated on a double rAF again');
if (missing.length) {
  console.error('opening-screen guard FAILED: ' + missing.join('; '));
  process.exit(1);
}
console.log('opening-screen guard: the app up-report reaches the hide, off the frame loop');
