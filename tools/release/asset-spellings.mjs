#!/usr/bin/env node
// One product, one spelling, on every asset of a release - taken as a declared fact, not parsed out of a name.
//
// Why it exists: on 2026-12-28 the windows leg of alhayat-room 1.5.329 wrote "Al-Hayat Room-1.5.329-windows.sha256"
// while the rest of the release spelled the product "Al-Hayat.Room", and finalize asked the release for a file that
// could not exist and refused a correct cut.
//
// Why it no longer parses a version anchor: on 2027-01-02 ORION 0.6.94 was refused for carrying "more than one
// spelling" when it carried one product and two families. The old rule took everything before "-<version>" as the
// spelling, which is right for an installer and wrong for a helper, because a helper's name puts the version last:
// "orion-linux-unblock-0.6.94.sh" made "orion-linux-unblock" look like a product's name. Renaming the helpers to
// ORION changed nothing, which is the proof that the anchor was the defect and the casing was not. A release
// already knows which product it is, so the rule needs no anchor at all:
//
//   every asset begins with the product's own spelling, at position 0, case-sensitive.
//
// What is not product-named is declared, never inferred. An asset the build tooling names for itself, or a name a
// caller has decided is not the product's, goes in --allow: an exact name, or an entry ending in "*" for a declared
// prefix. Nothing is sniffed from an extension and nothing is matched case-insensitively; a tolerant rule is how
// two spellings become three.
//
// Usage: node tools/release/asset-spellings.mjs --assets assets.txt --product ORION [--tag TAG] [--allow a,b*]
// Exit 0  every asset begins with the product's spelling, or is named in the allowlist.
// Exit 1  at least one asset does neither, and the sentence names every such asset.
// Exit 3  could-not-run: no product declared, or the list unreadable or empty.
import { readFileSync } from 'node:fs';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

const assetsPath = arg('assets', 'assets.txt');
const tag = arg('tag', process.env.TAG || 'this release');
const product = String(arg('product', '') || '').trim();
const allow = String(arg('allow', '') || '')
  .split(',')
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

if (!product) {
  console.error(`COULD-NOT-RUN: no product was declared for ${tag}, so there is no spelling to compare the assets against. This check does not read the product out of a name; the release says which product it is.`);
  process.exit(3);
}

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

/* A DECLARED NAME MAY BE A PATTERN, AND THE PATTERN IS THE WHOLE NAME. A trailing star was all this understood,
 * and it could not say "build-identity-<container>.json" - the identity documents LUCID uploads under exactly
 * that shape - so the entry was written as "build-identity-*.json" and silently matched nothing. A declaration
 * that matches nothing looks like a declaration and is a hole, so the star is a star anywhere in the name and
 * every other character is literal. */
function allowed(name) {
  for (const entry of allow) {
    if (!entry.includes('*')) {
      if (name === entry) return entry;
      continue;
    }
    const rx = new RegExp('^' + entry.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    if (rx.test(name)) return entry;
  }
  return null;
}

const wrong = [];
const declared = [];
for (const name of names) {
  if (name.startsWith(product)) continue;
  const hit = allowed(name);
  if (hit) { declared.push([name, hit]); continue; }
  wrong.push(name);
}

const allowNote = allow.length ? `declared as not the product's own: ${allow.join(', ')}` : 'nothing was declared as not the product\'s own';

if (wrong.length > 0) {
  console.error(`FAIL: ${tag} carries ${wrong.length} asset(s) that do not begin with the product's own spelling "${product}", so a check that asks for one cannot find the other:`);
  for (const name of wrong) console.error(`            ${name}`);
  console.error(`      ${allowNote}`);
  process.exit(1);
}

const used = declared.length ? `; ${declared.length} asset(s) carried a declared non-product name (${[...new Set(declared.map((d) => d[1]))].join(', ')})` : '';
console.log(`PASS: every asset on ${tag} begins with the product's own spelling "${product}" (${names.length - declared.length} asset(s))${used}; ${allowNote}`);
