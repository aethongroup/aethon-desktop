#!/usr/bin/env node
/* THE CARD ASKS AS A PERSON, OR IT NEVER SHOWS.
 *
 * Measured 2026-12-23, Windows self-update sweep 51281462289: IDENT's log said "offering 2.2.86" twice and the
 * proof found no visible update control for 120 seconds. The card's check was a bare check(), the app's startup
 * check had already set the updater's cooldown, and the updater answered {"skipped":true,
 * "why":"checked-recently"} - so show() was never called. A person who opened the app at the wrong moment was
 * never offered the update at all, which is worse than an update that fails, because there is nothing to press.
 *
 * The line was copied, so this gate reads every product's card and every bridge that exposes one:
 *   - a card that calls check() must pass { manual: true }, because the card exists only while a person is
 *     looking at it;
 *   - a bridge's check must forward its argument, or the card's manual flag is dropped before the main process
 *     sees it (the main processes have read opts.manual all along).
 *
 * Exit 0 pass, 1 a card or bridge that does not, 3 nothing was read (which is not a pass).
 */
import { readFileSync, existsSync } from 'node:fs';

const CARDS = [
  ['IDENT', 'sentrix-desk-src/public/ota.js'],
  ['PRISM', 'prism/desk-src/app/ota.js'],
  ['FORGE', 'forge-desk-src/ota-card.js'],
  ['CORTEX', 'cortex/site-src/src/update-launch.js'],
];
const BRIDGES = [
  ['IDENT', 'sentrix-desk-src/preload-update.js'],
  ['PRISM', 'prism/desk-src/preload.js'],
  ['FORGE', 'forge-desk-src/preload.js'],
  ['CORTEX', 'cortex/desk-src/preload.js'],
];

let bad = 0, read = 0, unjudged = 0;
for (const [product, file] of CARDS) {
  if (!existsSync(file)) { console.log('NOT READ: ' + file + ' is not in this tree'); continue; }
  read++;
  const src = readFileSync(file, 'utf8');
  // every .check( call in a card, with the text up to its first closing paren
  // `.check(...)` and `.updateCheck(...)`: CORTEX's page calls the bridge by its own name.
  const calls = [...src.matchAll(/\.(?:update)?[Cc]heck\(\s*([^)]*)\)/g)].map((m) => m[1].trim());
  if (!calls.length) { unjudged++; console.log('NOT READ: ' + product + "'s card has no check() call to judge (" + file + ')'); continue; }
  const bare = calls.filter((a) => !/manual\s*:\s*true/.test(a));
  if (bare.length) {
    bad++;
    console.log('FAIL: ' + product + "'s card calls check(" + (bare[0] || '') + ') without manual: true in ' + file +
      ' - the startup check owns the cooldown, so this card is answered "checked-recently" and never shows');
  } else {
    console.log('PASS: ' + product + "'s card asks as a manual check (" + file + ')');
  }
}
for (const [product, file] of BRIDGES) {
  if (!existsSync(file)) { console.log('NOT READ: ' + file + ' is not in this tree'); continue; }
  read++;
  const src = readFileSync(file, 'utf8');
  const m = src.match(/(?:update)?[Cc]heck:\s*(\([^)]*\))?\s*=>\s*ipcRenderer\.invoke\([^)]*\)/);
  if (!m) { unjudged++; console.log('NOT READ: ' + product + "'s bridge has no check() to judge (" + file + ')'); continue; }
  const line = m[0];
  if (!/\(opts|\(arg|\(o\)/.test(line) || !/,\s*(opts|arg|o)\b/.test(line)) {
    bad++;
    console.log('FAIL: ' + product + "'s bridge drops its argument: " + line.trim() + ' (' + file +
      ') - the card\'s manual flag never reaches the main process');
  } else {
    console.log('PASS: ' + product + "'s bridge forwards the check argument (" + file + ')');
  }
}
if (!read) { console.log('COULD-NOT-RUN: not one card or bridge was read, so nothing here is a verdict'); process.exit(3); }
if (unjudged) { console.log('COULD-NOT-RUN: ' + unjudged + ' card(s) or bridge(s) in the list could not be judged, so this is not a pass'); process.exit(3); }
if (bad) { console.log('FAIL: ' + bad + ' card or bridge would hide an offer from a person who is looking'); process.exit(1); }
console.log('PASS: every update card asks as a manual check and every bridge forwards it');
