#!/usr/bin/env node
/* No technical string may reach a message the user reads.
 *
 * The abort reason reached the chat as "(Technical details: aborted)" on the simplest possible
 * prompt, and the same shape existed in three places: the failure bubble, the code-edit error and
 * the terminal save error. Fixing the one he saw would have left the other two to be found the same
 * way. This reads the strings the page can put in front of him - every literal handed to t(), and
 * every literal assigned to a message body - and fails on any that carries a provider reason, an
 * error placeholder, or the words that introduce one.
 *
 * What is allowed: console.* and diag() calls, which are the log, not the conversation.
 *
 *   node tools/release/lucid-no-tech-in-chat.mjs            # check
 *   node tools/release/lucid-no-tech-in-chat.mjs --fault     # plant one and prove it goes red
 */
import fs from 'node:fs';

const FILE = 'lucid-web/app.js';
const BAD = /\{error\}|\{err\}|\{message\}|Technical details|تفاصيل تقنية/;

/* A literal is in scope when it is an argument to t(...) or is assigned to a message body:
   .content = , .textContent = , block.textContent = , innerHTML = (text only). */
const SINKS = [
  /\bt\(\s*'((?:[^'\\]|\\.)*)'/g,
  /\bt\(\s*"((?:[^"\\]|\\.)*)"/g,
  /\.content\s*=\s*t\(\s*'((?:[^'\\]|\\.)*)'/g,
  /\.textContent\s*=\s*'((?:[^'\\]|\\.)*)'/g,
  /\.textContent\s*=\s*"((?:[^"\\]|\\.)*)"/g
];

function scan(src) {
  const hits = [];
  const lines = src.split('\n');
  for (const re of SINKS) {
    for (const m of src.matchAll(re)) {
      const lit = m[1];
      if (!BAD.test(lit)) continue;
      const line = src.slice(0, m.index).split('\n').length;
      hits.push({ line, lit: lit.slice(0, 110) });
    }
  }
  return hits.sort((a, b) => a.line - b.line);
}

const src = fs.readFileSync(FILE, 'utf8');
const hits = scan(src);
console.log('read ' + FILE + ': ' + src.split('\n').length + ' lines, ' + hits.length + ' user-visible string(s) carrying technical detail');
for (const h of hits) console.log('  line ' + h.line + ': ' + h.lit);
if (hits.length) { console.log('RED: a technical string can reach a message the user reads'); process.exit(1); }
console.log('ok: no user-visible string carries a provider reason or an error placeholder');

if (process.argv.includes('--fault')) {
  const planted = src + "\nconst __planted = t('Sorry, the call failed (Technical details: {error})');\n";
  const f = scan(planted);
  if (!f.length) { console.log('RED: the planted fault was not caught, so this check cannot see the defect it exists for'); process.exit(1); }
  console.log('ok: planted fault caught at line ' + f[0].line + ' (' + f.length + ' hit)');
}
