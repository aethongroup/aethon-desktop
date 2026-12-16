#!/usr/bin/env node
/* A page that is stored as a template literal is resolved twice: once by the Worker's own JavaScript when it
 * builds the response, and once by resolve() in console-page-digest.mjs, which the desk copy, the digest and
 * the deploy comparison all trust. Those two must agree on every escape, and they did not.
 *
 * Measured 2026-12-16: ident-console/src wrote `/\bIDENT\b/g` inside the page literal. The Worker's JavaScript
 * made the backslash-b a backspace (0x08), so the served page matched nothing and the {product}-slot path never
 * ran; resolve() instead dropped the backslash and produced `/bIDENTb/`, so the desk copy was a different page
 * again. Two artifacts, one line, three meanings.
 *
 * This gate compares the two resolutions byte for byte, using an independent JavaScript-rules resolver rather
 * than importing the one under test, and refuses a page that carries a control character other than a newline
 * or a tab. It names the escape and the line, so the fix is the source, never the built page.
 *
 * Usage: node tools/release/guard-page-escapes.mjs [bundle]
 * Exit:  0 the two resolutions agree and the page carries no control character it should not
 *        1 they disagree, or the page carries a stray control character
 *        3 the literal could not be read (could not look, which is not a pass)
 */
import fs from 'node:fs';
import { literalOf, resolve } from './console-page-digest.mjs';

const bundle = process.argv[2] || new URL('../../ident-console/dist/worker.mjs', import.meta.url).pathname;
let source;
try { source = fs.readFileSync(bundle, 'utf8'); }
catch (e) { console.error(`page-escapes COULD NOT LOOK: ${bundle} could not be read (${e.message})`); process.exit(3); }
const lit = literalOf(source);
if (!lit.ok) { console.error(`page-escapes COULD NOT LOOK: ${lit.why}`); process.exit(3); }

/* JavaScript's own rules for the escapes a template literal can hold, written out here rather than shared,
 * so that a mistake in resolve() cannot hide behind a copy of itself. */
function jsRules(literal) {
  let out = '';
  for (let k = 0; k < literal.length; k += 1) {
    if (literal[k] !== '\\') { out += literal[k]; continue; }
    const n = literal[k + 1];
    if (n === 'u') {
      if (literal[k + 2] === '{') { const end = literal.indexOf('}', k); out += String.fromCodePoint(parseInt(literal.slice(k + 3, end), 16)); k = end; continue; }
      out += String.fromCharCode(parseInt(literal.slice(k + 2, k + 6), 16)); k += 5; continue;
    }
    if (n === 'x') { out += String.fromCharCode(parseInt(literal.slice(k + 2, k + 4), 16)); k += 3; continue; }
    if (n === '\n') { k += 1; continue; }
    const simple = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
    out += Object.hasOwn(simple, n) ? simple[n] : n; k += 1;
  }
  return out;
}

const mine = resolve(lit.literal);
const real = jsRules(lit.literal);
const problems = [];
if (mine !== real) {
  let i = 0; while (i < Math.min(mine.length, real.length) && mine[i] === real[i]) i += 1;
  problems.push(`the two resolutions differ at byte ${i}: resolve() gives ${JSON.stringify(mine.slice(Math.max(0, i - 30), i + 30))}, JavaScript gives ${JSON.stringify(real.slice(Math.max(0, i - 30), i + 30))}`);
}
const control = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
for (const m of real.matchAll(control)) {
  const at = m.index;
  const line = real.slice(real.lastIndexOf('\n', at) + 1, real.indexOf('\n', at) < 0 ? undefined : real.indexOf('\n', at));
  problems.push(`the page carries U+${m[0].codePointAt(0).toString(16).padStart(4, '0')} at byte ${at}: ${JSON.stringify(line.slice(0, 160))}`);
}
/* The one line this gate was written for, asserted by name so that a future edit cannot quietly reintroduce it
 * while every other check stays green. */
if (real.includes('IDENT') && !real.includes('/\\bIDENT\\b/')) {
  problems.push('the page has no word-boundary pattern around IDENT, so the {product} slot matcher cannot match');
}
if (problems.length) {
  console.error(`page-escapes FAILED: ${problems.length} problem(s) in ${bundle}`);
  for (const p of problems.slice(0, 10)) console.error('  ' + p);
  console.error('  fix the escape in the source literal, never the built page: a hand edit is undone by the next build');
  process.exit(1);
}
console.log(`page-escapes ok: ${real.length} bytes resolve identically by both rules, and the IDENT slot pattern survives`);
