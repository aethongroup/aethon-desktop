#!/usr/bin/env node
/* The bare-token lint: the class of edit that blanked production on 11 Dec 2026.
   A text replace anchored on `function ocrParseG(` also matched inside `async function ocrParseG(`,
   so a line reading `async` was left on its own. `async` is a valid identifier, the page still parsed,
   it threw while loading, and every definition after it never ran. No build step could see that.
   Two shapes are checked here, both of which a person reading the diff would have caught:
     1. a line that is only a keyword (`async`, `await`, `function`, ...) - the leftover of a replace
        that matched inside a longer token;
     2. a line at the left margin that ends on a binary operator, so it continues into nothing.
   Usage: node gate/lint-edits.mjs [file...]   (default: the app's source and built files)
   Exit 0 = no line looks like a half-finished edit. Exit 1 = at least one does, with file:line. */
import fs from 'fs';

const BARE = new Set(['async','await','function','class','const','let','var','export','import',
  'typeof','new','delete','void','instanceof','extends','yield','in','of','case','switch','if','for',
  'while','return','throw','try','catch','finally','else','do']);
const OP = new Set(['+','-','*','/','%','**','&&','||','??','=','==','===','!=','!==','<','>','<=','>=',
  '?',':','=>','|','&','^','+=','-=','*=','/=','%=','&&=','||=','??=','|','&','^','!','.']);
const ALLOW_BARE = new Set(['else','try','finally','do']); /* legal alone, and used that way */

const argv = process.argv.slice(2);
const files = argv.length ? argv : ['index.src.html','index.html','_worker.js','sw.js'];

let hits = 0, lines = 0, read = 0;
for (const f of files) {
  let text;
  try { text = fs.readFileSync(f, 'utf8'); }
  catch (e) { console.log('LINT FAIL: cannot read ' + f + ' (' + e.code + '), so it was not checked'); hits++; continue; }
  read++;
  text.split('\n').forEach((raw, i) => {
    lines++;
    const t = raw.trim();
    if (!t) return;
    const indent = raw.length - raw.replace(/^\s+/, '').length;
    /* 1. a line that is only a keyword */
    if (BARE.has(t) && !ALLOW_BARE.has(t)) {
      hits++;
      console.log('LINT FAIL: ' + f + ':' + (i + 1) + ' — a line that is only "' + t + '": the leftover of an edit that matched inside a longer token');
      return;
    }
    /* 2. a left-margin line that ends on an operator, so it continues into nothing */
    if (indent === 0 && !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*')) {
      const last = t.split(/\s+/).pop();
      if (OP.has(last) && !/[)\]}'"`]$/.test(t)) {
        hits++;
        console.log('LINT FAIL: ' + f + ':' + (i + 1) + ' — a top-level line ending on "' + last + '", so it continues into nothing');
      }
    }
  });
}
if (!read) { console.log('LINT FAIL: no file was read, so nothing was checked'); process.exit(1); }
if (hits) { console.log('LINT: ' + hits + ' line(s) look like a half-finished edit in ' + read + ' file(s)'); process.exit(1); }
console.log('LINT OK: ' + read + ' file(s), ' + lines + ' lines, no bare keyword and no top-level line ending on an operator');
process.exit(0);
