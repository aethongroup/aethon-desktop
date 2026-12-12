#!/usr/bin/env node
/* Every key a pack carries, judged by the rule that actually decides whether it is served.
 *
 * PRISM's packs are keyed by the English string, not by an identifier, so a key is live when some English
 * string that reaches T() equals it - not when some call names it. That distinction is why a search for
 * T("Photo") reported "Photo" as dead while the mode bar was rendering it in 96 languages: the page assigns
 * I18N.en.navPhoto="Photo" at runtime and T("navPhoto") looks the pack up by that value. An audit written
 * from the wrong end cannot see the difference, so this one collects the English strings from three places -
 * the dictionary literal, the runtime assignments, and the L(english, arabic) call sites - and then classifies
 * each pack key as:
 *
 *   declared      in en.json, so the key list names it and the fills can reach it
 *   undeclared    served by an English string the key list does not carry: a translator could not have been
 *                 asked for it, and the gates cannot tell it from a string nobody wants
 *   no caller     no English string in the page equals it. Candidate dead weight - but check the shell before
 *                 dropping: "Minimize" is drawn by the desktop titlebar in hardcoded English and has no caller
 *                 in the page, and it becomes load-bearing the day that shell is localized.
 *
 * Run: node tools/release/prism-pack-key-audit.mjs [--json] [--gate]
 * Exit: 0 report mode; with --gate, 1 if any key is served but undeclared.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const app = 'prism/desk-src/app';
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
const en = JSON.parse(fs.readFileSync(path.join(app, 'i18n/en.json'), 'utf8'));

const english = new Set();
/* 1. the dictionary literal */
const start = html.indexOf('const I18N=');
let depth = 0, end = -1, inStr = null, esc = false;
for (let i = html.indexOf('{', start); i < html.length; i++) {
  const c = html[i];
  if (inStr) { if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
  if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
const inline = new Function('return ' + html.slice(html.indexOf('{', start), end))();
for (const v of Object.values(inline.en)) {
  if (typeof v === 'string') english.add(v);
  else if (v && typeof v === 'object') for (const kk in v) english.add(v[kk]);
}
/* 2. runtime assignments, I18N.en.<id>="<value>" - how navPhoto became "Photo" without appearing in the literal */
for (const m of html.matchAll(/I18N\.en\.([A-Za-z0-9_$]+)\s*=\s*"((?:[^"\\]|\\.)*)"/g)) english.add(m[2]);
/* 3. L(english, arabic) call sites */
for (const m of html.matchAll(/\bL\(\s*"((?:[^"\\]|\\.)*)"\s*,/g)) english.add(m[1]);

const packs = fs.readdirSync(path.join(app, 'i18n')).filter((f) => f.endsWith('.json') && f !== 'index.json');
const carriers = new Map();
for (const f of packs) {
  const pack = JSON.parse(fs.readFileSync(path.join(app, 'i18n', f), 'utf8'));
  for (const k of Object.keys(pack)) {
    if (!carriers.has(k)) carriers.set(k, []);
    carriers.get(k).push(f.replace(/\.json$/, ''));
  }
}
const declared = [], undeclared = [], noCaller = [];
for (const [k, who] of carriers) {
  if (Object.prototype.hasOwnProperty.call(en, k)) declared.push(k);
  else if (english.has(k)) undeclared.push({ key: k, packs: who.length });
  else noCaller.push({ key: k, packs: who.length });
}
if (asJson) {
  console.log(JSON.stringify({ keys: carriers.size, declared: declared.length, undeclared, noCaller }, null, 2));
} else {
  console.log(`pack keys: ${carriers.size} | declared in en.json: ${declared.length} | served but undeclared: ${undeclared.length} | no English caller: ${noCaller.length}`);
  for (const u of undeclared) console.log(`  UNDECLARED  ${u.packs} packs | ${JSON.stringify(u.key.slice(0, 80))}`);
  for (const n of noCaller) console.log(`  NO CALLER   ${n.packs} packs | ${JSON.stringify(n.key.slice(0, 80))}  (check the shell before dropping)`);
}
process.exit(argv.includes('--gate') && undeclared.length ? 1 : 0);
