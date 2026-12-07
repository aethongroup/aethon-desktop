#!/usr/bin/env node
// Two faults from one night, turned into a test so neither can come back quietly.
//
// 1. The opening screen was up with nothing on it, because the mark's background was assigned inside an
//    image load callback. Inlining the file does not fix that: inline plus a callback is still blank.
//    So this asserts the background is assigned in the same block that creates the layer.
// 2. The embedded mark can drift from the mark file. tools/make-open-mark.py writes both the base64 and
//    the source's sha256; this fails when either is stale.
//
// Run: node tests/prism-open-mark.mjs   (also run by .github/workflows/prism-open-mark.yml)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'prism', 'desk-src', 'app');
const fail = (m) => { console.error('FAIL: ' + m); process.exit(1); };

const open = fs.readFileSync(path.join(app, 'prism-open.js'), 'utf8');
const inlinePath = path.join(app, 'prism-mark-inline.js');
if (!fs.existsSync(inlinePath)) fail('prism-mark-inline.js is missing');
const inline = fs.readFileSync(inlinePath, 'utf8');

// 1. the mark is a data URI
if (!/window\.PRISM_MARK\s*=\s*"data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"/.test(inline)) {
  fail('window.PRISM_MARK is not a data URI of the mark');
}

// 2. the background is assigned where the layer is created, not inside a load callback
const create = open.indexOf('var whole = layer(');
if (create < 0) fail('the settled mark layer is not created in prism-open.js');
const after = open.slice(create, create + 400);
if (!/backgroundImage\s*=\s*'url\(' \+ mark \+ '\)'/.test(after)) {
  fail('the settled layer does not get its background in the statement that creates it');
}
const onloadBlock = open.slice(open.indexOf('full.onload'), open.indexOf('full.src'));
if (/backgroundImage/.test(onloadBlock)) {
  fail('the mark background is still assigned inside an image load callback');
}
if (!/window\.PRISM_MARK/.test(open)) fail('prism-open.js does not use the embedded mark');

// 3. the embed and the hash are not stale
const src = fs.readFileSync(path.join(app, 'prism-mark.png'));
const digest = crypto.createHash('sha256').update(src).digest('hex');
const recorded = fs.readFileSync(path.join(root, 'tools', 'prism-open-mark.hash'), 'utf8').trim();
if (recorded !== digest) {
  fail('tools/prism-open-mark.hash is not the hash of prism-mark.png - run tools/prism-open-mark.py');
}
const expected = Buffer.from(src).toString('base64');
if (!inline.includes(expected)) {
  fail('the embedded mark is not prism-mark.png - run tools/prism-open-mark.py');
}


// 4. the page itself paints the mark, before any script runs
const index = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
if (!/#prismBoot\{[^}]*background:[^;]*url\(data:image\/png;base64,/.test(index)) {
  fail('index.html has no static #prismBoot rule with the mark as a data URI');
}
if (!/<div id="prismBoot"/.test(index)) fail('index.html has no static #prismBoot element');
const bootAt = index.indexOf('id="prismBoot"');
const scriptAt = index.indexOf('prism-open.js');
if (!(bootAt > 0 && scriptAt > 0 && bootAt < scriptAt)) {
  fail('the static mark is not in the markup before the scripts');
}
if (!/getElementById\('prismBoot'\)/.test(open) || !/removeChild\(boot\)/.test(open)) {
  fail('prism-open.js does not take over from the static boot screen');
}
if ((index.match(/PRISM-BOOT-START/g) || []).length !== 1) fail('the static boot block is not exactly one block');


// 5. the overlay must use the embedded mark, not a path to the file
if (/PRISMOpen\.play\(\s*\{[^}]*mark\s*:/.test(index)) {
  fail('index.html hands play() a mark path, so the overlay fetches the file instead of using window.PRISM_MARK');
}
if (!/PRISMOpen\.play\(\{\}\)/.test(index)) fail('index.html does not call play() with no mark path');
if (!/PRISMCLOCK/.test(index) || !/PRISMCLOCK/.test(open)) {
  fail('the page and the overlay do not log PRISMCLOCK marks for the launch gate');
}


// 6. the policy on every surface must allow data: images, or the embedded mark cannot render at all
//    (REDLINE's desktop app had default-src 'self' with no img-src: their embedded thumbnail could
//    never draw, and what the frames showed was the fetched PNG - a code path they believed in for an
//    hour that could not run). Checked where a policy exists; a surface with no policy allows data:.
const headersPath = path.join(app, '_headers');
if (fs.existsSync(headersPath)) {
  const headers = fs.readFileSync(headersPath, 'utf8');
  const cspLine = (headers.split('\n').find((l) => /^\s*Content-Security-Policy:/i.test(l)) || '');
  if (!cspLine) fail('the served _headers has no Content-Security-Policy line');
  const img = (cspLine.match(/img-src([^;]*)/i) || [])[1];
  if (img === undefined) {
    // no img-src: it inherits default-src, which must then allow data:
    const def = (cspLine.match(/default-src([^;]*)/i) || [])[1] || '';
    if (!/\bdata:/.test(def)) fail("the served CSP has no img-src and its default-src does not allow data:, so the embedded mark cannot render");
  } else if (!/\bdata:/.test(img)) {
    fail('the served CSP img-src does not allow data:, so the embedded mark cannot render');
  }
}
const metaCsp = (index.match(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/i) || [''])[0];
if (metaCsp) {
  const img = (metaCsp.match(/img-src([^;"]*)/i) || [])[1];
  const def = (metaCsp.match(/default-src([^;"]*)/i) || [])[1] || '';
  if (img === undefined ? !/\bdata:/.test(def) : !/\bdata:/.test(img)) {
    fail('the page meta CSP does not allow data: images, so the embedded mark cannot render');
  }
}


// 7. the timing rule: grace after the app's paint, an absolute backstop, a floor against flashing
const openSrc = fs.readFileSync(path.join(app, 'prism-open.js'), 'utf8');
const grab = (name) => { const m = openSrc.match(new RegExp('var ' + name + ' = (\\d+)')); return m ? Number(m[1]) : null; };
if (grab('CEIL') !== 2500) fail('the grace after the app paint is not 2500 ms');
if (grab('BACKSTOP') !== 8000) fail('the absolute backstop is not 8000 ms');
if (grab('FLOOR') !== 650) fail('the floor against flashing is not 650 ms');
if (!/overlay-hide-backstop/.test(openSrc) && !/finish\('backstop'\)/.test(openSrc)) fail('nothing ends the overlay at the backstop');
// Assert the behaviour, not a label: the floor has to be *used* in a hold path, so renaming the
// finish reason cannot fail a test while the property still holds (and vice versa).
if (!/held\s*>=\s*FLOOR/.test(openSrc) || !/FLOOR\s*-\s*held/.test(openSrc)) {
  fail('the overlay does not hold to the floor when the app paints fast');
}


// 8. the opening screen must never eat the first click
if (!/pointer-events:none/.test(open)) fail('the overlay does not set pointer-events:none on itself');
if (/addEventListener\('(click|touchstart|pointerdown)'/.test(open)) {
  fail('the overlay listens for taps - a first tap that only dismisses the mark looks like a broken app');
}
if (/finish\('tap'\)/.test(open)) fail('the overlay still has tap-to-dismiss logic');

console.log('PASS: the mark is in the page first frame and every policy allows it and matches prism-mark.png (' + digest.slice(0, 16) + ')');
