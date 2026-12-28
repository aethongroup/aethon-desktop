#!/usr/bin/env node
// One product, one spelling, on every asset of a release.
//
// Why it exists: on 2026-12-28 the windows leg of alhayat-room 1.5.329 wrote "Al-Hayat Room-1.5.329-windows.sha256"
// while the rest of the release spelled the product "Al-Hayat.Room", and finalize asked the release for a file that
// could not exist and refused a correct cut. The sidecar lookup asks for one name, so when the legs disagree the
// fix must not be another guess at the spelling: it must be a verdict on the names the release actually carries.
//
// What counts as a spelling: the part of an asset name before its version - "Al-Hayat.Room-1.5.318-x64.exe" spells
// the product "Al-Hayat.Room". A name that carries no version at all (latest.yml, SHA256SUMS.txt) is not a spelling
// of anything and is reported as not compared, never counted: counting them refused a correct release the first
// time this check ran inside a build leg.
//
// Usage: node tools/release/asset-spellings.mjs --assets assets.txt [--tag TAG]
// Exit 0  every versioned asset spells the product the same way.
// Exit 1  more than one spelling, and the sentence names each one with the files that use it.
// Exit 3  could-not-run: the list could not be read, was empty, or carried no versioned asset to compare.
import { readFileSync } from 'node:fs';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

const assetsPath = arg('assets', 'assets.txt');
const tag = arg('tag', process.env.TAG || 'this release');

let raw;
try {
  raw = readFileSync(assetsPath, 'utf8');
} catch (e) {
  console.error(`COULD-NOT-RUN: ${assetsPath} could not be read (${e.code || e.message}), so the spellings on ${tag} were not compared.`);
  process.exit(3);
}

const names = raw.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 0);
if (names.length === 0) {
  console.error(`COULD-NOT-RUN: ${assetsPath} lists no asset, so there is nothing on ${tag} to compare.`);
  process.exit(3);
}

// The version is the anchor: everything before "-<major>.<minor>.<patch>" is the product's name as this file spells it.
const VERSION = /^(.*?)-\d+\.\d+\.\d+/;
const bySpelling = new Map();
const unversioned = [];
for (const name of names) {
  const m = name.match(VERSION);
  if (!m || m[1].length === 0) { unversioned.push(name); continue; }
  const spelling = m[1];
  if (!bySpelling.has(spelling)) bySpelling.set(spelling, []);
  bySpelling.get(spelling).push(name);
}

const skipped = unversioned.length
  ? `not compared, they carry no version: ${unversioned.join(', ')}`
  : 'every asset carries a version';

if (bySpelling.size === 0) {
  console.error(`COULD-NOT-RUN: no asset on ${tag} carries a version, so there was no spelling to compare (${skipped}).`);
  process.exit(3);
}

if (bySpelling.size > 1) {
  console.error(`FAIL: ${tag} carries ${bySpelling.size} spellings of the product's own name, so a check that asks for one cannot find the other:`);
  for (const [spelling, files] of bySpelling) {
    console.error(`      "${spelling}" is used by ${files.length} asset(s):`);
    for (const f of files) console.error(`            ${f}`);
  }
  console.error(`      ${skipped}`);
  process.exit(1);
}

const [spelling, files] = [...bySpelling.entries()][0];
console.log(`PASS: every asset on ${tag} that carries a version spells the product the same way - "${spelling}" (${files.length} asset(s)); ${skipped}`);
