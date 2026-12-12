#!/usr/bin/env node
/* What tag a product publishes under, from one code path.

    node tools/release/resolve-version.mjs --product eon --family eon-desktop --version 1.12.20
      -> tag=eon-desktop-v1.12.20 version=1.12.20 source=input

    node tools/release/resolve-version.mjs --product ferry --family ferry-android --file ferry/VERSION-ORDER
      -> tag=ferry-android-v0.1.0 version=0.1.0 source=VERSION-ORDER

Two jobs, kept apart on purpose. A version answers "is this newer" and has to be ordered, so a
product that declares a VERSION-ORDER file publishes under it and nobody types it. A build id
answers "is this the same bytes" and stays a content hash, in the asset name and in the app.

A product with no VERSION-ORDER file resolves exactly as it did before: the version its caller
passed, unchanged. That is the default, and the default is what keeps every other product's tags
byte-identical.
*/
import { readFileSync, existsSync } from 'node:fs';

function arg(name, dflt = '') {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : dflt;
}

const product = arg('product');
const family = arg('family');
const file = arg('file');
const given = arg('version');
if (!product || !family) {
  console.error('usage: resolve-version.mjs --product <name> --family <tag-prefix> [--version X | --file path]');
  process.exit(2);
}

let version = given;
let source = 'input';

if (file) {
  if (!existsSync(file)) {
    console.error(`FAIL: ${product} declares ${file} but it is not there`);
    process.exit(1);
  }
  version = readFileSync(file, 'utf8').trim();
  source = file;
}

if (!version) {
  console.error(`FAIL: ${product} has no version: no --version given and no VERSION-ORDER declared`);
  process.exit(1);
}
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`FAIL: ${product}'s version '${version}' is not ordered (major.minor.patch), so nothing can say which build is newer`);
  process.exit(1);
}
const [major, minor, patch] = version.split('.').map(Number);
if (minor > 999 || patch > 999) {
  console.error(`FAIL: ${product}'s version ${version} cannot become a versionCode: minor and patch must stay under 1000 or the installer's number would wrap and an older build could install over a newer one`);
  process.exit(1);
}
const versionCode = major * 1000000 + minor * 1000 + patch;

console.log(`tag=${family}-v${version}`);
console.log(`version=${version}`);
console.log(`versionCode=${versionCode}`);
console.log(`source=${source}`);
