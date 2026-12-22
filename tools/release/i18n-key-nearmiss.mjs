#!/usr/bin/env node
/* Near-miss key gate for a product's web tree: a call site that asks for a string the pack does not carry
   under that name, where a case variant of it is carried - the lookup is exact, so such a call renders its
   literal in every language, and no pack-coverage number can see it because the pack is complete.

     node tools/release/i18n-key-nearmiss.mjs lucid-web
     node tools/release/i18n-key-nearmiss.mjs lucid-web --self-test

   EXIT CODES, and each one means one thing:
     0  the source was read and every call site asks for a key that exists
     1  the source was read and at least one call site asks for a near miss
     3  the source could not be read or parsed, so nothing here is a verdict - a checker that reports clean
        on a file it could not read is the failure this repository keeps meeting

   IT READS EACH FILE'S OWN TABLE TOO. notebook.js carries a lowercase table of its own, so tr('add') is
   correct there and tr('Add') would miss it and paint the literal - the opposite of the app.js case. A
   checker that only knew about the pack would have called notebook.js's two lines defects, and its "fix"
   would have broken the notebook's Add button in every language. */
import fs from 'fs';
import path from 'path';

const CALL = /\b(t|tr|TT)\(\s*'([^'\\]{1,80})'\s*\)/g;

function readKeys(dir) {
  const p = path.join(dir, 'i18n-src.json');
  let raw;
  try { raw = fs.readFileSync(p, 'utf8'); } catch (e) { return { error: 'cannot read ' + p + ': ' + e.message }; }
  let doc;
  try { doc = JSON.parse(raw); } catch (e) { return { error: 'cannot parse ' + p + ': ' + e.message }; }
  if (!doc || !Array.isArray(doc.keys)) return { error: p + ' has no keys array' };
  return { keys: new Set(doc.keys) };
}

function localTable(text) {
  const set = new Set();
  const m = text.match(/(?:const|var|let)\s+T\s*=\s*\{[\s\S]*?\n\};/);
  if (!m) return set;
  for (const k of m[0].matchAll(/([A-Za-z_][\w-]*)\s*:\s*'/g)) set.add(k[1]);
  return set;
}

export function scan(dir) {
  const src = readKeys(dir);
  if (src.error) return { error: src.error };
  let files;
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.js')); } catch (e) { return { error: 'cannot list ' + dir + ': ' + e.message }; }
  if (!files.length) return { error: 'no .js file in ' + dir + ', so there is no source to read' };
  let checked = 0; const near = []; let tables = 0;
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { return { error: 'cannot read ' + f + ': ' + e.message }; }
    const local = localTable(text);
    if (local.size) tables++;
    const known = new Set([...src.keys, ...local]);
    const lower = new Map();
    for (const k of known) lower.set(k.toLowerCase(), k);
    text.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(CALL)) {
        checked++;
        const key = m[2];
        if (known.has(key)) continue;
        const up = lower.get(key.toLowerCase());
        if (up && up !== key) near.push({ file: f, line: i + 1, call: m[1], asked: key, carries: up, where: local.has(up) ? "the file's own table" : 'the pack' });
      }
    });
  }
  return { keys: src.keys.size, files: files.length, tables, checked, near };
}

function report(r) {
  console.log('keys in the pack source: ' + r.keys + '; files: ' + r.files + '; files with their own table: ' + r.tables);
  console.log('call sites checked: ' + r.checked);
  console.log('near misses: ' + r.near.length + (r.near.length ? ' across ' + new Set(r.near.map(n => n.asked)).size + ' keys' : ''));
  for (const n of r.near) console.log('  ' + n.file + ':' + n.line + '  ' + n.call + "('" + n.asked + "')  should be  " + n.call + "('" + n.carries + "')  (in " + n.where + ')');
}

/* THE PLANTED CASES, BOTH DIRECTIONS, BEFORE THE REAL CHECK. A gate that has never been seen to fail is
   the shape this repository has been bitten by all night, and a gate that has never been seen to pass is
   no better: it would go red on a clean tree and be switched off. */
function selfTest() {
  const root = fs.mkdtempSync('/tmp/keynear-');
  const mk = (name, files) => {
    const d = path.join(root, name);
    fs.mkdirSync(d, { recursive: true });
    for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(d, f), body);
    return d;
  };
  const src = JSON.stringify({ keys: ['Copy', 'Folder', 'Add', 'UNAVAILABLE'] });
  let bad = 0;
  const check = (label, dir, want, wantCode) => {
    const r = scan(dir);
    const code = r.error ? 3 : (r.near.length ? 1 : 0);
    const ok = code === wantCode;
    console.log('self-test: ' + (ok ? 'ok  ' : 'FAIL') + ' ' + label + ' -> exit ' + code + (ok ? '' : ', wanted ' + wantCode) + (r.error ? ' (' + r.error + ')' : ''));
    if (!ok) bad++;
    return code;
  };
  check('a call that asks for a lowercase key the pack carries capitalised must fail',
    mk('nearmiss', { 'i18n-src.json': src, 'app.js': "const a = t('copy');\n" }), 1, 1);
  check('a call that asks for the key the pack carries must pass',
    mk('exact', { 'i18n-src.json': src, 'app.js': "const a = t('Copy');\n" }), 0, 0);
  check("a file's own lowercase table makes its lowercase call correct, not a near miss",
    mk('localtable', { 'i18n-src.json': src, 'notebook.js': "const T = {\n  en: {\n    add: 'Add files',\n    unavailable: 'The model did not answer.'\n  }\n};\nfunction tr(k) { return T.en[k] || k; }\nconst a = tr('add'); const b = tr('unavailable');\n" }), 0, 0);
  check('a tree with no pack source cannot be measured and must not report clean',
    mk('nopack', { 'app.js': "const a = t('Copy');\n" }), 0, 3);
  check('a tree with no source at all cannot be measured',
    mk('nosource', { 'i18n-src.json': src }), 0, 3);
  check('a pack source that does not parse cannot be measured',
    mk('badpack', { 'i18n-src.json': '{keys: [', 'app.js': "const a = t('Copy');\n" }), 0, 3);
  fs.rmSync(root, { recursive: true, force: true });
  if (bad) { console.log('self-test: ' + bad + ' planted case(s) did not behave, so the check below means nothing'); process.exit(1); }
  console.log('self-test: 6 planted cases behaved');
  return 0;
}

const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--')) || 'lucid-web';
if (args.includes('--self-test')) { const rc = selfTest(); if (rc) process.exit(rc); }
const r = scan(dir);
if (r.error) { console.log('COULD-NOT-MEASURE: ' + r.error + ', so nothing about key lookups in ' + dir + ' was measured'); process.exit(3); }
report(r);
process.exit(r.near.length ? 1 : 0);
