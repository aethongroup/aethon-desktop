#!/usr/bin/env node
/* Arabic parity: one sentence, two sources.

   public/app.js carries the Arabic table inline (it is what the site draws), and public/i18n/ar.json is
   the pack file the APK is built from. Nothing keeps them equal, and a sentence corrected in one of them
   ships wrong in the other - in the language his students read. This check compares them in both
   directions and names the key that disagrees.

   Usage:
     node tools/release/majlis-ar-parity.mjs [--app PATH] [--pack PATH]
     node tools/release/majlis-ar-parity.mjs --self-test

   Exit: 0 agree, 1 disagree, 2 could not read the inputs (never 0, because an unread input is not a pass). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const DEFAULTS = {
  app: 'majlis-src/public/app.js',
  pack: 'majlis-src/public/i18n/ar.json',
};

function args(argv) {
  const out = { ...DEFAULTS, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--self-test') out.selfTest = true;
    else if (a === '--app') out.app = argv[++i];
    else if (a === '--pack') out.pack = argv[++i];
    else { console.error(`unknown argument ${a}`); process.exit(2); }
  }
  return out;
}

/* The Arabic table out of the site's own script: find `const I18N = {`, then walk to its matching brace,
   stepping over strings and comments so a brace inside a sentence cannot end the object early. */
function arabicTable(src, file) {
  const start = src.indexOf('const I18N = {');
  if (start < 0) throw new Error(`${file}: no 'const I18N = {' in the file`);
  let i = src.indexOf('{', start);
  let depth = 0, quote = null, line = false, block = false;
  for (let j = i; j < src.length; j++) {
    const c = src[j], n = src[j + 1];
    if (line) { if (c === '\n') line = false; continue; }
    if (block) { if (c === '*' && n === '/') { block = false; j++; } continue; }
    if (quote) {
      if (c === '\\') { j++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && n === '/') { line = true; j++; continue; }
    if (c === '/' && n === '*') { block = true; j++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { i = j; break; } }
  }
  if (depth !== 0) throw new Error(`${file}: the I18N object literal never closes`);
  const literal = src.slice(src.indexOf('{', start), i + 1);
  const obj = new Function(`return (${literal});`)();
  if (!obj || typeof obj.ar !== 'object' || obj.ar === null) throw new Error(`${file}: I18N has no ar table`);
  return obj.ar;
}

function compare(appTable, pack, appFile, packFile) {
  const problems = [];
  for (const k of Object.keys(appTable)) {
    if (!(k in pack)) problems.push(`FAIL: key ${k} is in ${appFile}'s Arabic table and missing from ${packFile}`);
    else if (pack[k] !== appTable[k]) problems.push(`FAIL: key ${k} differs: ${appFile} has ${JSON.stringify(appTable[k])}, ${packFile} has ${JSON.stringify(pack[k])}`);
  }
  for (const k of Object.keys(pack)) {
    if (!(k in appTable)) problems.push(`FAIL: key ${k} is in ${packFile} and missing from ${appFile}'s Arabic table`);
  }
  return problems;
}

function check(appFile, packFile) {
  let appTable, pack;
  try {
    appTable = arabicTable(fs.readFileSync(appFile, 'utf8'), appFile);
  } catch (e) {
    console.error(`COULD-NOT-RUN: ${e.message}`);
    return 2;
  }
  try {
    pack = JSON.parse(fs.readFileSync(packFile, 'utf8'));
  } catch (e) {
    console.error(`COULD-NOT-RUN: ${packFile}: ${e.message}`);
    return 2;
  }
  const problems = compare(appTable, pack, appFile, packFile);
  if (problems.length) {
    for (const p of problems) console.log(p);
    console.log(`FAIL: ${problems.length} disagreement(s) between ${appFile} and ${packFile}`);
    return 1;
  }
  console.log(`PASS: ${Object.keys(appTable).length} keys agree between ${appFile} and ${packFile}`);
  return 0;
}

/* The check is proved the way the others in this repository are: plant each defect it exists for and
   require it to name that defect. A checker nobody has watched fail is decoration. */
function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-parity-'));
  const app = path.join(dir, 'app.js');
  const pack = path.join(dir, 'ar.json');
  const base = {
    app: "const I18N = {\n  ar: { a: 'واحد', b: 'اتنين', c: 'داخل {n} جملة' },\n  en: { a: 'one' }\n};\n",
    pack: { a: 'واحد', b: 'اتنين', c: 'داخل {n} جملة' },
  };
  const write = (appText, packObj) => {
    fs.writeFileSync(app, appText);
    fs.writeFileSync(pack, JSON.stringify(packObj, null, 1));
  };
  const run = () => spawnSync(process.execPath, [process.argv[1], '--app', app, '--pack', pack], { encoding: 'utf8' });
  let failed = 0;
  const expect = (label, want, wantIn) => {
    const r = run();
    const out = `${r.stdout}${r.stderr}`;
    const ok = r.status === want && (!wantIn || out.includes(wantIn));
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} (exit ${r.status}${ok ? '' : `, wanted ${want}`})${ok ? '' : `\n${out}`}`);
    if (!ok) failed++;
  };

  write(base.app, base.pack);
  expect('the agreeing pair passes', 0, 'PASS: 3 keys agree');
  write(base.app, { ...base.pack, b: 'مختلف' });
  expect('a value changed in the pack is named', 1, 'key b differs');
  write(base.app, { a: base.pack.a, b: base.pack.b });
  expect('a key missing from the pack is named', 1, 'key c is in');
  write(base.app, { ...base.pack, d: 'زيادة' });
  expect('a key the site does not carry is named', 1, 'key d is in');
  write(base.app.replace("b: 'اتنين', ", ''), base.pack);
  expect('a key missing from the site is named', 1, 'key b is in');
  write('const nothing = 1;\n', base.pack);
  expect('a file with no table is COULD-NOT-RUN, not a pass', 2, 'COULD-NOT-RUN');
  fs.writeFileSync(pack, '{ not json');
  expect('a pack that does not parse is COULD-NOT-RUN', 2, 'COULD-NOT-RUN');

  fs.rmSync(dir, { recursive: true, force: true });
  if (failed) { console.log(`FAIL: ${failed} self-test case(s) did not behave`); return 1; }
  console.log('PASS: every planted defect was named, and the clean pair passed');
  return 0;
}

const a = args(process.argv.slice(2));
process.exit(a.selfTest ? selfTest() : check(a.app, a.pack));
