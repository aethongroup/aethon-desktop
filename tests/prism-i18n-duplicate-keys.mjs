#!/usr/bin/env node
/* One key, one meaning. The inline I18N dictionary is a single object literal, and JavaScript lets a
 * second `key:"value"` inside that literal overwrite the first without a word. Nothing in the app
 * notices, no gate looks, and the value that loses is simply gone.
 *
 * This was found by hand on 2026-12-11: `permBlocked` carried the sentence that explains why a browser
 * will not ask for a camera ("This page cannot ask for access here...") on one line, and the permissions
 * badge word "BLOCKED" on another. The badge won, so every person who opened the app over plain http and
 * tapped a camera button was told "BLOCKED" with no reason, in both languages. `fit` had the same shape:
 * English was identical twice, so only Arabic lost a word, which is the quieter half of the same bug.
 *
 * A rule with no fixture that fails has never been seen working. This is that fixture. It parses the
 * literal without executing the app, and fails when one identifier appears twice inside one language
 * block with two different values. Two entries with the same value are reported but do not fail: that
 * is redundant, not wrong, and rewriting the dictionary to satisfy a style rule is not this test's job.
 *
 * Run: node tests/prism-i18n-duplicate-keys.mjs [app dir]
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2] || 'prism/desk-src/app';
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');

const start = html.indexOf('const I18N=');
if (start < 0) { console.error('FAIL: no inline I18N dictionary'); process.exit(1); }

/* Walk the literal by brace depth so a `}` inside a string cannot end it early. */
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) {
    if (esc) { esc = false; continue; }
    if (c === '\\') { esc = true; continue; }
    if (c === inStr) inStr = null;
    continue;
  }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) { console.error('FAIL: could not delimit the inline dictionary'); process.exit(1); }
const body = html.slice(html.indexOf('{', start), end);

/* Each language block is a value of the outer object: `en:{...}`, `ar:{...}`. */
const blocks = [];
for (let i = 0; i < body.length; i++) {
  const m = /([A-Za-z-]+)\s*:\s*\{/y;
  m.lastIndex = i;
  const hit = m.exec(body);
  if (!hit) continue;
  const open = body.indexOf('{', hit.index);
  let d = 0, k = open, s = null, e = false, close = -1;
  for (; k < body.length; k++) {
    const c = body[k];
    if (s) {
      if (e) { e = false; continue; }
      if (c === '\\') { e = true; continue; }
      if (c === s) s = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { s = c; continue; }
    if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) { close = k; break; } }
  }
  if (close > 0) { blocks.push({ lang: hit[1], text: body.slice(open, close + 1) }); i = close; }
}
if (!blocks.length) { console.error('FAIL: no language blocks inside the dictionary'); process.exit(1); }

/* Read the identifier/value pairs in one block. Quoted and bare keys both occur in this file. */
const pairs = (text) => {
  const out = [];
  const re = /(?:^|[,{])\s*(?:"([A-Za-z0-9_]+)"|([A-Za-z0-9_]+))\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
  let m;
  while ((m = re.exec(text))) out.push([m[1] || m[2], m[3].slice(1, -1)]);
  return out;
};

const conflicts = [];
const redundant = [];
for (const b of blocks) {
  const seen = new Map();
  for (const [key, val] of pairs(b.text)) {
    if (!seen.has(key)) { seen.set(key, val); continue; }
    if (seen.get(key) !== val) conflicts.push({ lang: b.lang, key, first: seen.get(key), second: val });
    else redundant.push({ lang: b.lang, key });
  }
}

const short = (s) => (s.length > 96 ? s.slice(0, 93) + '...' : s);
for (const r of redundant) console.log(`note: ${r.lang} repeats ${r.key} with the same value (harmless, dead weight)`);
for (const c of conflicts) {
  console.log(`FAIL: ${c.lang} carries two different values under one key: ${c.key}`);
  console.log(`   the first is discarded: ${JSON.stringify(short(c.first))}`);
  console.log(`   the value that survives: ${JSON.stringify(short(c.second))}`);
}
if (conflicts.length) {
  console.error(`FAIL: ${conflicts.length} key(s) carry two meanings in one language block - give each meaning its own key`);
  process.exit(1);
}
console.log(`PASS: no key carries two different values in any of ${blocks.length} language block(s)`);
