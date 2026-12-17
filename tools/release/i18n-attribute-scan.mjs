#!/usr/bin/env node
/* Does a translated word ever land in an attribute position?
 *
 * The defect this exists to catch: a control whose state is written by a translated string. In English the word is
 * "disabled" and the browser reads the attribute; in any other language the same slot holds a word the browser does
 * not recognise, so the control is clickable when it should be shut, or the class name is not the class name. It
 * passes every string assertion because the string is right - it is in the wrong place.
 *
 * Two positions are checked, and they are not the same:
 *   semantic  class, type, hidden, checked, selected, readonly, disabled, role, dir, style, data-*, href, src, value
 *             - a translated value here is a defect.
 *   text      title, aria-label, placeholder, alt - a translated value here is the point; counted, not reported.
 *
 *   node tools/release/i18n-attribute-scan.mjs --tree cortex/site-src/src --tree lucid-web --product CORTEX
 *
 * Exit 0 ran; 1 started and failed; 2 called wrongly; 3 read no JavaScript to judge.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const trees = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--tree') trees.push(argv[i + 1]);
const PRODUCT = (() => { const i = argv.indexOf('--product'); return i >= 0 ? argv[i + 1] : ''; })();
const fail = (c, m) => { process.stderr.write('FAIL: ' + m + '\n'); process.exit(c); };
if (!trees.length) fail(2, 'at least one --tree is required');
for (const t of trees) if (!fs.existsSync(t)) fail(2, 'not a path: ' + t);

const SEM = /^(class|className|type|hidden|checked|selected|readonly|disabled|role|dir|style|href|src|value|id|name|data-[\w-]+)$/i;
const TEXT = /^(title|aria-label|aria-description|aria-valuetext|placeholder|alt)$/i;
const CALL = /(?:^|[^\w$.])(?:l|t|c|tr|_t|i18n\.t)\s*\(/;

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'i18n') walk(p, out); }
    else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) out.push(p);
  }
  return out;
}

const files = [];
for (const t of trees) { const st = fs.statSync(t); if (st.isDirectory()) walk(t, files); else files.push(t); }
if (!files.length) fail(3, 'no JavaScript found under ' + trees.join(', '));

let semantic = 0, text = 0, read = 0;
const findings = [];
for (const f of files) {
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch (e) { fail(1, 'cannot read ' + f + ': ' + e.message); }
  read++;
  /* Attribute position, quoted: attr="${t('x')}" */
  for (const m of src.matchAll(/\b([a-zA-Z-]+)\s*=\s*(["'`])\$\{\s*([^{}]{0,140}?)\s*\}/g)) {
    const [, name, , body] = m;
    if (!CALL.test(body)) continue;
    if (SEM.test(name)) { semantic++; findings.push({ file: f, position: 'semantic', attribute: name, call: body.slice(0, 90) }); }
    else if (TEXT.test(name)) text++;
  }
  /* Attribute position, unquoted: ${cond ? '' : t('x')} inside a tag - the shape that writes an attribute name or a
     bare boolean from a string. Only a translation call counts; a literal 'disabled' is correct and common. */
  for (const tag of src.matchAll(/<[a-zA-Z][^<>]*>/g)) {
    for (const im of tag[0].matchAll(/\$\{([^{}]{0,140})\}/g)) {
      const before = tag[0].slice(Math.max(0, im.index - 2), im.index);
      if (before.endsWith('=') || before.endsWith('="') || before.endsWith("='") || before.endsWith('=`')) continue;
      if (!CALL.test(im[1])) continue;
      semantic++;
      findings.push({ file: f, position: 'semantic-unquoted', attribute: '(bare)', call: im[1].slice(0, 90) });
    }
  }
}

console.log('read ' + read + ' file(s) under ' + trees.join(', ') + (PRODUCT ? ' for ' + PRODUCT : ''));
console.log('translated values in a semantic attribute position: ' + semantic);
console.log('translated values in a text attribute (title, aria-label, placeholder, alt): ' + text + ' - counted, not a defect');
for (const x of findings.slice(0, 20)) console.log('  ' + x.position + ' ' + x.attribute + ' | ' + path.basename(x.file) + ' | ' + x.call);
console.log('LIMIT: this reads source text, so a value built by a helper it does not know (a template function of its own) is invisible to it, and it says nothing about whether a translated word is the right word.');
process.exit(0);
