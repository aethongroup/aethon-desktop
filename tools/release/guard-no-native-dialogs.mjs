#!/usr/bin/env node
/* A WebView has no alert(), confirm() or prompt(). A call to one of them is not a dialog on a phone: it is
 * nothing at all, so a failed delete or a refused billing change looks like a button that worked.
 *
 * Measured 2026-12-16: the IDENT console page called alert() in 27 handlers, five of them on the Users and
 * Secrets screens. All 27 now write the same words into the page's own message element, which is the mechanism
 * the workflow editor already used. This gate is the cheap half of that fix: it reads the page the tree builds
 * and refuses a native dialog call anywhere in it, so the next one somebody adds cannot ship quietly.
 *
 * It reads the BUILT page, not the source: a call inside a string that never executes still counts, because the
 * point is that no such call reaches the shipped bytes.
 *
 * Usage: node tools/release/guard-no-native-dialogs.mjs [bundle]
 * Exit:  0 no native dialog call in the page
 *        1 one is present, named with its line
 *        3 the page could not be read (could not look is not a pass)
 */
import fs from 'node:fs';
import { literalOf, resolve } from './console-page-digest.mjs';

const bundle = process.argv[2] || new URL('../../ident-console/dist/worker.mjs', import.meta.url).pathname;
let source;
try { source = fs.readFileSync(bundle, 'utf8'); }
catch (e) { console.error(`no-native-dialogs COULD NOT LOOK: ${bundle} could not be read (${e.message})`); process.exit(3); }
const lit = literalOf(source);
if (!lit.ok) { console.error(`no-native-dialogs COULD NOT LOOK: ${lit.why}`); process.exit(3); }
const page = resolve(lit.literal);

/* Code, not prose. The page is HTML with scripts in it, and it also carries help text that mentions these names
 * in sentences - "Native confirm() draws a dialog" - which is not a call. So the scan tracks quotes and comments
 * and only reads what is left, which is code. */
function callsIn(page) {
  const hits = [];
  let i = 0, quote = null, line = 1;
  while (i < page.length) {
    const c = page[i];
    if (c === '\n') line += 1;
    if (quote) {
      if (c === '\\') { i += 2; continue; }
      if (c === quote) quote = null;
      i += 1; continue;
    }
    if (c === '/' && page[i + 1] === '/') { while (i < page.length && page[i] !== '\n') i += 1; continue; }
    if (c === '/' && page[i + 1] === '*') { const end = page.indexOf('*/', i + 2); i = end < 0 ? page.length : end + 2; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; i += 1; continue; }
    const m = /^(alert|confirm|prompt)\s*\(/.exec(page.slice(i, i + 12));
    if (m && !/[\w.$]/.test(page[i - 1] || '')) {
      hits.push(`${m[1]}( on page line ${line}`);
      i += m[0].length; continue;
    }
    i += 1;
  }
  return hits;
}
const hits = callsIn(page);
if (hits.length) {
  console.error(`no-native-dialogs FAILED: ${hits.length} native dialog call(s) in the page this tree builds`);
  for (const h of hits.slice(0, 20)) console.error('  ' + h);
  console.error('  use the page\'s own message element (flash) for a failure and a normal button state for a success');
  process.exit(1);
}
console.log(`no-native-dialogs ok: ${page.length} bytes of page, no alert(), confirm() or prompt() call in it`);
