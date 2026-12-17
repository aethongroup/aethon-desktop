#!/usr/bin/env node
/* What page would this worker build serve, and does the record name it?
 *
 * The console's HTML lives in a template literal split across the joined sources, with non-ASCII written as
 * \uXXXX. The worker resolves those escapes when it builds the response, so the only honest way to know what a
 * tree will serve is to take the literal out of the built bundle and resolve it the same way. Measured
 * 2026-12-13: doing this to the deployed v14 script gives 397676 / af22fda3, which is exactly what the host
 * answers with - so this is the same object the record holds, not an approximation of it.
 *
 * Usage: node tools/release/console-page-digest.mjs <worker.mjs> [--expect <sha256>]
 * Exit:  0 the page matches --expect (or none was given), 1 it does not, 3 the literal could not be read.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

export function literalOf(source) {
  const open = 'var console_default = `';
  const i = source.indexOf(open);
  if (i < 0) return { ok: false, why: 'the bundle has no console_default literal' };
  let k = i + open.length;
  let out = '';
  while (k < source.length) {
    const c = source[k];
    if (c === '\\') { out += source.slice(k, k + 2); k += 2; continue; }
    if (c === '`') return { ok: true, literal: out };
    out += c; k += 1;
  }
  return { ok: false, why: 'the console_default literal never closes' };
}

export function resolve(literal) {
  let out = '';
  let k = 0;
  while (k < literal.length) {
    if (literal[k] !== '\\') { out += literal[k]; k += 1; continue; }
    const n = literal[k + 1];
    if (n === 'u' && literal[k + 2] === '{') {
      const end = literal.indexOf('}', k);
      out += String.fromCodePoint(parseInt(literal.slice(k + 3, end), 16)); k = end + 1; continue;
    }
    if (n === 'u') { out += String.fromCharCode(parseInt(literal.slice(k + 2, k + 6), 16)); k += 6; continue; }
    if (n === 'x') { out += String.fromCharCode(parseInt(literal.slice(k + 2, k + 4), 16)); k += 4; continue; }
    /* The escapes a template literal can carry. b, f and v were missing, and that is the whole defect this
       file caused: the Worker's own JavaScript turned \b into a backspace while this resolver dropped the
       backslash and produced the letter b, so the desk copy and the served page were two different pages
       with two different meanings for one line. A resolver that disagrees with JavaScript is not a reader of
       the page; it is a second author of it. */
    const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '\\': '\\', '`': '`', $: '$', "'": "'", '"': '"', 0: '\0' };
    out += n in map ? map[n] : n; k += 2;
  }
  return out;
}

export function pageOf(source) {
  const lit = literalOf(source);
  if (!lit.ok) return lit;
  const page = Buffer.from(resolve(lit.literal), 'utf8');
  return { ok: true, bytes: page.length, sha256: crypto.createHash('sha256').update(page).digest('hex') };
}

function selfTest() {
  let bad = 0;
  const say = (ok, label) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
  const lit = literalOf('x\nvar console_default = `a\\u0628b`;\nmore');
  say(lit.ok && lit.literal === 'a\\u0628b', 'the literal is taken between the backticks, escapes intact');
  say(resolve('a\\u0628b') === 'a\u0628b', 'a \\uXXXX escape resolves to the character the worker sends');
  say(resolve('a\\x41') === 'aA' && resolve('a\\nb') === 'a\nb', '\\x and \\n resolve');
  say(resolve('a\\bb') === 'a\bb' && resolve('a\\fb') === 'a\fb', '\\b and \\f resolve to the control characters JavaScript makes');
  say(resolve('a\\\\bb') === 'a\\bb', 'a doubled escape resolves to the backslash the page needs');
  say(literalOf('no literal here').ok === false, 'a bundle with no literal is a refusal, not an empty page');
  const d = pageOf('var console_default = `\\u0628`;');
  say(d.ok && d.bytes === 2 && /^[0-9a-f]{64}$/.test(d.sha256), 'the digest is over the resolved bytes as UTF-8');
  console.log(bad === 0 ? `SELFTEST PASS (5 cases)` : `SELFTEST FAIL (${bad} of 5)`);
  return bad === 0 ? 0 : 1;
}

/* Only run the command line when this file is the one being run. console-page-sync.mjs imports the
 * literal reader and the resolver from here on purpose - one implementation of what the page is - and
 * without this guard the import executed this tool's own argv handling and exited 3 on the importer's
 * flags. */
const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain && process.argv.includes('--self-test')) process.exit(selfTest());
if (!isMain) { /* imported: nothing to do */ } else {

const file = process.argv[2];
const wantIdx = process.argv.indexOf('--expect');
const want = wantIdx > 0 ? process.argv[wantIdx + 1] : null;
if (!file) { console.log('COULD-NOT-MEASURE: no bundle was given'); process.exit(3); }
let source;
try { source = fs.readFileSync(file, 'utf8'); }
catch (e) { console.log(`COULD-NOT-MEASURE: ${file} could not be read (${e.message})`); process.exit(3); }
const page = pageOf(source);
if (!page.ok) { console.log(`COULD-NOT-MEASURE: ${page.why} in ${file}`); process.exit(3); }
console.log(`the page this bundle builds: ${page.bytes} bytes, sha256 ${page.sha256}`);
if (!want) process.exit(0);
if (page.sha256 === want) { console.log(`PASS: this tree builds the page the record names (${want})`); process.exit(0); }
console.log(`FAIL: this tree builds a different page from the one the record names. tree ${page.sha256}; record ${want}. Deploying would replace a page nobody chose with a page nobody asked for; port the look into the source, or correct the record deliberately, but do not deploy this tree.`);
process.exit(1);
}
