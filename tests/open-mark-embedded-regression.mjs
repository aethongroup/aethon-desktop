// The two opening-screen faults of 2026-12-07 must not come back quietly.
//
// 1. The mark must be a data URI, not a file: a background image has to be
//    fetched and decoded before the first overlay frame can contain it, and on
//    a slow device that is an overlay up with no mark on it.
// 2. The background must be assigned in the statement that creates the layer,
//    not inside an onload. Inline plus a callback is still a blank overlay -
//    that was PRISM's actual root cause, and inlining alone did not fix it.
// 3. The mark file's sha256 must match the hash the embed was generated from,
//    or the mark was changed in one place and not the other.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const APPS = [
  { app: 'eon', overlay: 'eon-android-src/www/eon-open.js', src: 'eon-android-src/www/eon-mark.png', constant: 'THUMB' },
  { app: 'lucid', overlay: 'lucid-web/lucid-open.js', src: 'lucid-web/lucid-ball.webp', constant: 'THUMB' },
  { app: 'cortex', overlay: 'cortex/desk-src/app/aethon-splash.js', src: 'cortex/desk-src/app/icon-512.png', constant: 'DEFAULT_MARK' },
];

const hashes = new Map();
for (const line of readFileSync('tools/open-mark.hash', 'utf8').trim().split('\n')) {
  const [hash, path] = line.split(' ');
  hashes.set(path, hash);
}

let failed = 0;
const fail = (msg) => { console.log('FAIL: ' + msg); failed++; };

for (const { app, overlay, src, constant } of APPS) {
  const text = readFileSync(overlay, 'utf8');

  const embed = new RegExp(`var ${constant}\\s*=\\s*'(data:image/webp;base64,[A-Za-z0-9+/=]+)'`).exec(text);
  if (!embed) fail(`${app}: ${constant} is not an inline data URI - a mark that has to load is a blank overlay`);

  /* Two shapes are allowed, and both put the bytes in the first frame: a CSS background assigned in
     the statement that creates the layer, or an <img> whose src is set at creation with
     decoding="sync" so the decode happens in the paint that draws it. What is not allowed is a mark
     that is assigned inside a load or decode callback, which is a blank overlay until it runs. */
  const bgAtCreation = /style\.cssText\s*=[\s\S]{0,600}?background:url\(/.test(text)
    || /background:url\(/.test(text.slice(text.indexOf('cssText'), text.indexOf('cssText') + 700));
  const imgAtCreation = /decoding['"]\s*,\s*'sync'/.test(text) && /mark\.src\s*=\s*THUMB|src\s*=\s*INLINE_MARK/.test(text);
  if (!bgAtCreation && !imgAtCreation) {
    fail(`${app}: the mark is neither a background at creation nor an <img decoding="sync"> at creation`);
  }
  if (imgAtCreation && !/decoding['"]\s*,\s*'sync'/.test(text)) {
    fail(`${app}: the mark is an <img> without decoding="sync" - the decode can land after the first paint`);
  }

  // And it must not only be assigned inside a load callback.
  const inCallback = /onload\s*=\s*function[\s\S]{0,200}?backgroundImage\s*=/.test(text);
  if (inCallback && !bgAtCreation) fail(`${app}: the mark's background is only assigned inside a load callback`);

  const srcHash = createHash('sha256').update(readFileSync(src)).digest('hex');
  const recorded = hashes.get(src);
  if (!recorded) fail(`${app}: ${src} is not in tools/open-mark.hash`);
  else if (recorded !== srcHash) {
    fail(`${app}: ${src} changed since the embed was generated (${srcHash} != ${recorded}) - run tools/make-open-mark.py`);
  }
}

if (failed) { console.log(`${failed} opening-mark check(s) failed`); process.exit(1); }
console.log('PASS: every opening mark is inline, assigned at creation, and matches the file it was generated from');
