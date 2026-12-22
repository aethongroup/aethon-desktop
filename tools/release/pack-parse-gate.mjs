#!/usr/bin/env node
/* Every i18n pack must parse as JSON before anything is uploaded.
 *
 * A pack that does not parse does not fall back to English: the language file throws and that
 * interface renders empty. v842 shipped 57 of them because a script appended a doubled comma, and
 * the only thing that noticed was a browser parse failing on the live site. This runs in the deploy
 * path so a syntax break cannot reach a deploy at all.
 *
 * A key beginning with _ is metadata, not interface: the packs carry _meta, the record of who wrote
 * each one. It is not a string to assert and not a key of the interface, so every count and every
 * assertion below skips it, and a pack carrying only metadata is still an empty pack.
 *
 *   node tools/release/pack-parse-gate.mjs [--dir lucid-web/i18n]
 *   node tools/release/pack-parse-gate.mjs --selftest
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const i = args.indexOf('--dir');
const DIR = i >= 0 ? args[i + 1] : 'lucid-web/i18n';

/* Only locale files are packs. A generated helper (folder-seeds.js) is skipped and named, so "not a pack"
   and "a pack with no object" stay different failures - the second is the one that ships an empty language. */
const isPack = (f) => /^[a-z]{2,3}(-[A-Za-z]{2,4})?\.js$/.test(f);
const isMeta = (k) => k.charAt(0) === '_';

/* Returns the failure message for one pack file, or null when it is a pack this gate can read. */
function packFailure(dir, f) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const m = src.match(/window\.LUCIDTR\[[^\]]*\]\s*=\s*\{([\s\S]*)\}\s*;\s*$/);
  if (!m) return 'no window.LUCIDTR object found';
  try {
    const obj = JSON.parse('{' + m[1] + '}');
    const cells = Object.entries(obj).filter(([k]) => !isMeta(k));
    /* English is the source language and carries no pack of its own; any other empty pack is the defect. */
    if (!cells.length && !/^en(-|$)/.test(f.replace(/\.js$/, ''))) return 'the pack carries no keys';
    for (const [k, v] of cells) {
      if (typeof v !== 'string') return 'value for ' + JSON.stringify(k) + ' is not a string';
    }
  } catch (e) {
    return e.message;
  }
  return null;
}

/* Planted packs, both directions: metadata must not make a pack readable and must not be asserted as a
   string, while a real key with a non-string value still fails. A check that cannot go red is decoration. */
if (args.includes('--selftest')) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-parse-'));
  const write = (code, body) => fs.writeFileSync(path.join(dir, code + '.js'),
    "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['" + code + "'] = {\n" + body + "\n};\n");
  write('aa-AA', '"Hello": "Hallo",\n"_meta": {"machine": "x", "date": "2026-12-22"}');
  write('bb-BB', '"_meta": {"machine": "x"}');
  write('cc-CC', '"Hello": {"nested": true}');
  write('dd-DD', '"Hello": "Hallo",');
  const cases = [
    ['a pack carrying _meta parses, and its metadata is not asserted as a string', 'aa-AA', false],
    ['a pack carrying only metadata is still an empty pack', 'bb-BB', true],
    ['a non-string value under a real key is still refused', 'cc-CC', true],
    ['a pack that does not parse is still refused', 'dd-DD', true],
  ];
  let bad = 0;
  for (const [name, code, expectFail] of cases) {
    const got = packFailure(dir, code + '.js');
    const ok = expectFail ? !!got : got === null;
    console.log((ok ? '  ok   ' : 'FAIL ') + name + ' - ' + (got === null ? 'no failure' : got));
    if (!ok) bad++;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  if (bad) { console.log(bad + ' gate self-check(s) failed'); process.exit(1); }
  console.log('gate self-check passed: metadata is skipped for both the string assertion and the key count, and every real defect is still refused');
  process.exit(0);
}

let bad = 0, n = 0;
const all = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort();
const skipped = all.filter(f => !isPack(f));
if (skipped.length) console.log('note: skipped ' + skipped.length + ' non-locale file(s): ' + skipped.join(', '));
for (const f of all.filter(isPack)) {
  n++;
  const why = packFailure(DIR, f);
  if (why) { console.log('FAIL ' + f + ': ' + why); bad++; }
}
console.log((bad ? 'RED' : 'ok') + ': ' + n + ' pack(s) parsed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
