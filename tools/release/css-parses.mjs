#!/usr/bin/env node
/* A SHEET THE PAGE SHIPS MUST PARSE TO ITS LAST RULE, IN EVERY PRODUCT, NOT ONLY IN THE ROOM.
 *
 * 2026-12-26, the room: a comment in styles.css closed itself early. The text after it was read as a selector
 * prelude, the parser never recovered, and the built page carried 982 of 1088 rules - every rule from that line
 * to the end of the file silently absent, including the whole button block the build was cut for. Nothing
 * failed: the build printed ok, the page loaded, the buttons were simply unchanged, and two rounds of pictures
 * were taken of a build that did not contain the change. A browser does not report a dropped tail, so the build
 * has to. The room's own checker (alhayat-room/check/css-parses.mjs) caught it, and this is that checker made
 * available to every product that ships a sheet.
 *
 * What it checks, on the file it is given, with no browser:
 *   1. every comment is closed;
 *   2. every brace is balanced;
 *   3. nothing sits outside a rule, a comment or an at-rule (the shape a stray close-comment leaves behind);
 *   4. every rule named with --require is in the sheet, so a dropped tail is named rather than inferred.
 *
 * Usage: node tools/release/css-parses.mjs <file> [--require <regex>=<label>]...
 * Exit:  0 parses, 1 a failure naming the offset and what it found, 3 the file could not be read.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const files = [];
const required = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--require') {
    const spec = argv[++i] || '';
    const at = spec.indexOf('=');
    if (at < 1) {
      console.error('usage: css-parses.mjs <file> [--require <regex>=<label>]...');
      process.exit(3);
    }
    required.push([spec.slice(at + 1), new RegExp(spec.slice(0, at))]);
  } else files.push(argv[i]);
}
if (files.length !== 1) {
  console.error('usage: css-parses.mjs <file> [--require <regex>=<label>]...');
  process.exit(3);
}
const file = files[0];

let css;
try {
  css = readFileSync(file, 'utf8');
} catch (e) {
  console.error(`COULD-NOT-RUN: ${file} could not be read (${e.message}), so nothing is claimed about it`);
  process.exit(3);
}

const fails = [];
let i = 0, depth = 0, rules = 0, comments = 0;
let prelude = '';              // text since the last } or { at depth 0

while (i < css.length) {
  const c = css[i], n = css[i + 1];
  if (c === '/' && n === '*') {                        // comment
    const end = css.indexOf('*/', i + 2);
    if (end === -1) { fails.push(`a comment opened at offset ${i} is never closed - everything after it is dead`); break; }
    comments++; i = end + 2; continue;
  }
  if (c === '"' || c === "'") {                        // string
    let j = i + 1;
    while (j < css.length && css[j] !== c) { if (css[j] === '\\') j++; j++; }
    if (j >= css.length) { fails.push(`a string opened at offset ${i} is never closed`); break; }
    if (depth === 0) prelude += css.slice(i, j + 1);
    i = j + 1; continue;
  }
  if (c === '{') {
    if (depth === 0) {
      rules++;
      const sel = prelude.trim();
      if (!sel) fails.push(`a block opens at offset ${i} with no selector in front of it`);
      else if (!sel.startsWith('@') && /[;{}]/.test(sel)) fails.push(`the selector before offset ${i} carries a stray token: ${sel.slice(0, 60)}`);
      else if (sel.includes('*/')) fails.push(`the text before offset ${i} carries a close-comment with no open in front of it (${sel.slice(0, 60)}): that is what a comment closing itself early leaves behind, and the rules after it are read as part of a selector`);
      // THE PROSE TEST IS THE HALF THAT BITES. A comment closing itself early leaves the comment's own words in
      // front of the next block, so the "selector" reads as a sentence. Measured on the 1.5.244 sheet: the
      // structural checks above pass it (1088 rules read, no unbalanced brace) and only this line names it. A
      // generalised checker that dropped it would have reported the bad sheet green, which is the exact defect
      // this file exists to catch.
      else if (!sel.startsWith('@') && /\s/.test(sel) && /\s{2,}/.test(sel) && !/[,>+~:.#\[\]()"'-]/.test(sel.replace(/\s+/g, ''))) fails.push(`the selector before offset ${i} reads as prose, not a selector: ${sel.slice(0, 60)}`);
      prelude = '';
    }
    depth++; i++; continue;
  }
  if (c === '}') {
    depth--; i++;
    if (depth < 0) { fails.push(`a } at offset ${i} closes a block that was never opened`); break; }
    if (depth === 0) prelude = '';
    continue;
  }
  if (depth === 0 && !/\s/.test(c)) prelude += c;
  i++;
}
if (depth !== 0) fails.push(`${depth} block(s) are still open at the end of the file - the sheet stops mid-rule`);
if (rules === 0) fails.push('the sheet carries no rules at all');

/* THE RULES THIS PRODUCT CANNOT DO WITHOUT. Named by the caller, because only the product knows which rule it
   would notice missing; a sheet that parses and has lost its tail still fails here. */
for (const [label, re] of required) if (!re.test(css)) fails.push(`${label} is not in the shipped sheet`);

if (fails.length) {
  for (const f of fails) console.error('FAIL: ' + f);
  console.error(`  file: ${file} (${css.length} bytes, ${rules} rules read, ${comments} comments)`);
  process.exit(1);
}
console.log(`stylesheet parses: ${rules} rules, ${comments} comments, ${depth} open blocks in ${file}`);
