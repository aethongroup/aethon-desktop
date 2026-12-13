#!/usr/bin/env node
// Every inline <script> in a page has to parse, and one that does not blanks the whole app.
//
// On 2026-12-13 a single missing brace in one renderer took the IDENT console back to its static
// skeleton - a Connect screen with no app behind it - and nothing in the file said so. The frame looked
// wrong, which is how it was caught; reading the code until it looked right had already missed it twice.
// This is that check as a command, so nobody has to remember it:
//
//   node tools/ci/check-inline-scripts.mjs ident-console/one-page/index.html
//
// Exit 0 every inline script parses, 1 one does not (naming the file, the script's ordinal and the
// parser's own words), 3 no file was given.
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('COULD NOT CHECK: no file was given. Usage: check-inline-scripts.mjs <file.html> [...]');
  process.exit(3);
}

let bad = 0;
for (const file of files) {
  let src;
  try { src = readFileSync(file, 'utf8'); }
  catch (e) { console.error(`COULD NOT CHECK: ${file} could not be read: ${e.message}`); bad++; continue; }
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0, skipped = 0;
  while ((m = re.exec(src))) {
    const attrs = m[1] || '';
    // A script that is not JavaScript is data, not code: the console carries its machine translations
    // as <script type="application/json">. Parsing that as a function is a false alarm about a page
    // that is fine, and a checker that cries wolf gets switched off.
    const type = (/type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1];
    if (type && !/^(text\/javascript|application\/javascript|module)$/i.test(type)) { skipped++; continue; }
    n++;
    try { new Function(m[2]); }
    catch (e) {
      bad++;
      const line = src.slice(0, m.index).split('\n').length;
      const head = (m[2].trim().split('\n')[0] || '').slice(0, 80);
      console.error(`FAIL: ${file}: inline script ${n} (starts at line ${line}) does not parse: ${e.message}`);
      console.error(`      it begins: ${head}`);
    }
  }
  console.log(`${file}: ${n} inline script(s) checked${skipped ? `, ${skipped} data block(s) skipped` : ''}`);
}
if (bad) { console.error(`FAIL: ${bad} inline script(s) do not parse. One of these blanks the whole page.`); process.exit(1); }
console.log('OK: every inline script parses');
