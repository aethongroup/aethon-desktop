#!/usr/bin/env node
/* Write a language census by counting the packs it describes.
 *
 * Why this exists: NUR ships assets/www/i18n/census.json whose "keys" is 0 for 92 of its 93 packs while
 * those packs hold 331 entries each, and 61 for fr where the pack holds 61 entries of which 53 are
 * translated. Measured 2026-12-24. The census beside the strings described a tree that was not the one
 * shipped, and a census that reports zero for a pack full of keys is worse than no census: it reads as a
 * measurement.
 *
 * So this reads the package itself. Every number it writes is counted from the packs it names:
 *   entries    - keys in i18n/<code>.json
 *   translated - entries whose value is a non-empty string that differs from its key
 *   blank      - entries whose value is empty or not a string
 *   missing    - keys in the union of all packs that this pack does not carry
 * A pack holding the English key in every entry is not a translation, and it is reported as translated 0.
 *
 * Usage: node tools/release/i18n-census.mjs --apk <package.apk> [--dir <unpacked dir>] [--out <path>]
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const apk = arg('apk');
const dir = arg('dir');
const out = arg('out');
if (!apk && !dir) { console.error('usage: i18n-census.mjs --apk <package.apk> [--out path] | --dir <unpacked dir>'); process.exit(2); }

function files() {
  if (dir) {
    const { readdirSync } = require('node:fs');
    return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readFileSync(`${dir}/${f}`, 'utf8')]);
  }
  // A package is read through unzip rather than a library: this has to run where only the archive is.
  const list = execFileSync('unzip', ['-Z1', apk], { encoding: 'utf8' }).split('\n');
  const packs = list.filter((n) => /assets\/www\/i18n\/[^/]+\.json$/.test(n));
  return packs.map((n) => [n.split('/').pop().slice(0, -5), execFileSync('unzip', ['-p', apk, n], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })]);
}

const SKIP = new Set(['index', 'census', 'chrome-keys']);
const packs = {};
for (const [code, text] of files()) {
  if (SKIP.has(code)) continue;
  let doc;
  try { doc = JSON.parse(text); } catch { continue; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) continue;
  let translated = 0, blank = 0;
  for (const [k, v] of Object.entries(doc)) {
    if (typeof v !== 'string' || !v.trim()) blank += 1;
    else if (v !== k) translated += 1;
  }
  packs[code] = { entries: Object.keys(doc).length, translated, blank, keys: Object.keys(doc) };
}
const union = new Set();
for (const p of Object.values(packs)) for (const k of p.keys) union.add(k);
for (const p of Object.values(packs)) { p.missing = union.size - p.entries; delete p.keys; }
const withTranslation = Object.entries(packs).filter(([, p]) => p.translated > 0).sort((a, b) => b[1].translated - a[1].translated);
const body = {
  generated_from: apk ? { package: apk.split('/').pop(), sha256: createHash('sha256').update(readFileSync(apk)).digest('hex') } : { dir },
  counted_by: 'tools/release/i18n-census.mjs, from the packs in this package',
  union_keys: union.size,
  packs: Object.fromEntries(Object.entries(packs).sort(([a], [b]) => a.localeCompare(b))),
  summary: {
    packs: Object.keys(packs).length,
    entries: Object.values(packs).reduce((n, p) => n + p.entries, 0),
    translated: Object.values(packs).reduce((n, p) => n + p.translated, 0),
    packs_with_a_translation: withTranslation.length,
    top: Object.fromEntries(withTranslation.slice(0, 10).map(([c, p]) => [c, p.translated])),
  },
};
const text = JSON.stringify(body, null, 1) + '\n';
if (out) writeFileSync(out, text);
else process.stdout.write(text);
