#!/usr/bin/env node
/*
 * An opening screen may not eat the first click.
 *
 * REDLINE, 2026-12-07: the mark held until the app reported itself up, the gate clicked at 10 s from
 * launch, and on a 4.9 s cold launch those clicks landed while the mark was still up. The mark took
 * them as its own dismissal, the app never saw them, and the gate's screenshot shows the app sitting
 * on the wrong tab. Every overlay in this repo had the same shape - a click and a touchstart listener
 * that called its own fade - so a person who taps once and sees nothing happen concludes the app is
 * broken, and nothing in a screenshot can show it.
 *
 * The opening layer is decoration over a live app, not a gate: pointer-events is none for its whole
 * life, and there is no tap-to-dismiss anywhere to compensate. "Tap to dismiss" is the fault, not the
 * fix.
 *
 * Run: node tests/open-pointer-events.mjs
 */
import { readFileSync } from 'node:fs';

const OVERLAYS = [
  'lucid-web/lucid-open.js',
  'lucid-web/aethon-splash.js',
  'eon-android-src/www/eon-open.js',
  'eon-android-src/www/aethon-splash.js',
  'eon-android-src/android/app/src/main/assets/public/eon-open.js',
  'eon-android-src/android/app/src/main/assets/public/aethon-splash.js',
  'cortex/desk-src/app/aethon-splash.js',
  'prism/desk-src/app/prism-open.js',
  'prism/desk-src/app/aethon-splash.js',
];

/* Comments are stripped before every assertion: a source-pattern check that reads the comments can
   be satisfied by the paragraph explaining the rule it is checking. */
const strip = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:\\"'`])\/\/[^\n]*/g, '$1');

const failures = [];
const passed = [];

function check(name, fn) {
  try {
    const detail = fn();
    passed.push(`${name}${detail ? ' - ' + detail : ''}`);
  } catch (e) {
    failures.push(`${name} - ${e.message}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

for (const path of OVERLAYS) {
  const CODE = strip(readFileSync(path, 'utf8'));

  check(`${path}: the layer takes no input from its first frame`, () => {
    const at = CODE.indexOf('position:fixed;inset:0');
    assert(at >= 0, 'no fixed, full-bleed root style found - the overlay root moved and this check is blind');
    const style = CODE.slice(at, at + 400);
    assert(/pointer-events:\s*none/.test(style),
      'the root style does not set pointer-events:none, so the layer swallows the first tap');
    const appended = CODE.indexOf('appendChild(root)');
    const inert = CODE.indexOf('pointer-events:none', at);
    assert(appended < 0 || inert < appended,
      'pointer-events:none is set after the root is in the document, so the first frames still take input');
    return 'inert from creation';
  });

  check(`${path}: nothing dismisses the layer on a tap`, () => {
    assert(!/addEventListener\(\s*['"](click|touchstart|touchend|pointerdown|mousedown)['"]/.test(CODE),
      'the overlay listens for a pointer event - a tap on the mark must reach the app, not the mark');
    assert(!/onclick\s*=|ontouchstart\s*=/i.test(CODE),
      'the overlay sets an inline pointer handler');
    return 'no tap handler';
  });

  check(`${path}: the inertness is not deferred or undone`, () => {
    assert(!/setTimeout\([^)]*pointerEvents/.test(CODE) && !/setTimeout\([^)]*pointer-events/.test(CODE),
      'pointer-events is set from a timeout - the first frames would still take input');
    assert(!/pointer-events:\s*auto/.test(CODE) && !/pointerEvents\s*=\s*['"]auto/.test(CODE),
      'a child re-enables pointer events, so part of the layer still takes input');
    return 'set once, at creation';
  });
}

for (const p of passed) console.log('ok   ' + p);
for (const f of failures) console.log('FAIL ' + f);
if (failures.length) {
  console.log(`\n${failures.length} failed, ${passed.length} passed`);
  process.exit(1);
}
console.log(`\n${passed.length} passed`);
