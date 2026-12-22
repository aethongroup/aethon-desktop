#!/usr/bin/env node
// The proof presses each product's own update control. This holds the table it presses from to the
// product sources that draw those controls.
//
// WHY. On 2026-12-21 the sweep went red on six products and three of the six were this instrument,
// not the apps: PRISM's card is #otaCard/#otaGo with a button that says Install and the probe knew
// only LUCID's #otacard.up .ota-go; CORTEX was never pressed because its from-build keeps no log; and
// FERRY's offer is a native dialog, which the probe pressed by sending ENTER to whatever had focus -
// a press that means "Update now" only while the dialog's default button is Update now, which the
// shared shell stopped being on 2026-12-18. A control table nobody checks is a table that goes stale
// the first time a product renames a button, and the failure it produces reads exactly like a product
// that cannot update.
//
// Run: node tools/desktop/proof/update-press.test.mjs      (ROOT=<tree> to check another tree)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');
const spec = JSON.parse(fs.readFileSync(path.join(here, 'update-controls.json'), 'utf8'));

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) console.log('ok   ' + name);
  else { failures++; console.log('FAIL ' + name + (detail ? '\n     ' + detail : '')); }
};
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. Every entry in the table names a real file, and that file really draws the handle.
for (const c of spec.controls) {
  let src = '';
  try { src = read(c.source); } catch (e) { ok(c.product + ': ' + c.source + ' exists', false, String(e.message)); continue; }
  ok(c.product + ': ' + c.source + ' exists', true);
  ok(c.product + ': ' + c.source + ' draws ' + c.handle, src.includes(c.handle),
     'the table presses "' + c.selector + '" but ' + c.source + ' no longer contains ' + c.handle);
}

// 2. Every product the proof knows has somewhere for it to press, on every surface it claims.
//
// This used to read the product list out of windows-updater-sweep.yml, which named them in a matrix. On
// 2026-12-22 the sweep stopped naming products at all - it takes its pairs as an input, because a rule of
// "the newest two published builds" picked a from-build that removes the app (f0c95f9) - and this check
// went on passing an empty list. So the list lives in products.json, beside the table, where a test can
// read it and a person can add a product in one place.
const products = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));
ok('the product list names the fleet', Array.isArray(products.products) && products.products.length >= 6,
   'found: ' + (products.products || []).map((p) => p.label).join(', '));
const inTable = new Set(spec.controls.map((c) => c.product));
const nativeShell = read('tools/desktop/shell/main.js');
const shellOffersButton = /buttons:\s*\[[^\]]*'Update now'/.test(nativeShell);
for (const p of products.products) {
  if (p.surface === 'page' || p.surface === 'both') {
    ok(p.label + ' has an in-page control the proof can press', inTable.has(p.label),
       p.label + ' is declared with a page surface but has no entry in update-controls.json');
  }
  if (p.surface === 'native' || p.surface === 'both') {
    ok(p.label + ' offers a native dialog', shellOffersButton,
       p.label + ' is declared with a native surface but the shared shell draws no Update now button');
  }
}
for (const c of spec.controls) {
  ok(c.product + ' is declared in products.json', products.products.some((p) => p.label === c.product),
     c.product + ' has a control in the table but is not in the product list');
}

// 3. The generic fallback still matches the words these cards use, in both languages the apps ship.
const generic = new RegExp(spec.genericText, 'i');
for (const word of ['Update now', 'Install', 'Open the download', 'تحديث الآن']) {
  ok('the generic fallback matches "' + word + '"', generic.test(word));
}
ok('the generic fallback does not match a plain "Later"', !generic.test('Later'));

// 4. A selector that cannot parse would throw in the page and be read as "no control".
for (const c of spec.controls) {
  ok(c.product + ': selector is a simple selector', /^[#.\[]/.test(c.selector) && !/[{};]/.test(c.selector), c.selector);
}

// 5. The bridge list is not empty and names each product's own global, so a run can say which bridge
//    the page had when it found no control.
ok('the table names the bridges', Array.isArray(spec.bridges) && spec.bridges.length > 0);
for (const b of spec.bridges) {
  ok(b.product + ' bridge ' + b.global + ' is exposed somewhere in the tree',
     [...walk(root)].some((f) => /preload.*\.js$/i.test(f) && fs.readFileSync(f, 'utf8').includes(b.global.split('.')[0])));
}

function* walk(dir, depth = 0) {
  if (depth > 4) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^(node_modules|\.git|dist|build)$/.test(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p, depth + 1);
    else if (/\.js$/.test(e.name)) yield p;
  }
}

console.log(failures === 0 ? '\nPASS: the proof presses every product\'s own control' : '\n' + failures + ' failure(s)');
process.exit(failures === 0 ? 0 : 1);
