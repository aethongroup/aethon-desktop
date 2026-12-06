#!/usr/bin/env node
/* version-stamp.mjs - the tree being packaged must carry the version the tag says it is.
 *
 * A release tag is a claim about the bytes inside it. When the tree's package.json and the tag
 * disagree, the tag ships a number the app does not have: the updater compares against the wrong
 * version, "you are on the latest version" is decided against the wrong number, and nothing in the
 * log looks wrong. Two literals in two files is exactly how that drift happens, so this compares
 * them and refuses to publish when they differ.
 *
 * Usage:
 *   version-stamp.mjs --tag lucid-desktop-v1.9.8 --pkg rb/package.json [--pkg work/package.json]
 *                     [--intended 1.9.8] [--also rb/www/version.json]
 *
 * --pkg may repeat; the first one that exists is read, and the rest are named if none does.
 * --intended checks the tag against the version the run means to publish (the pinned constant).
 * --also reads a JSON file with a "version" field, such as the packaged www/version.json.
 * Prints every number it read before it judges, so a failure shows which side was wrong.
 */
import { readFileSync, existsSync } from 'node:fs';

const argv = process.argv.slice(2);
const all = (n) => argv.reduce((out, a, i) => (a === '--' + n ? out.concat([argv[i + 1]]) : out), []);
const one = (n, d) => { const v = all(n); return v.length ? v[v.length - 1] : d; };

const tag = one('tag');
const pkgs = all('pkg');
const also = all('also');
const intended = one('intended');

if (!tag || (!pkgs.length && !also.length)) {
  console.error('usage: version-stamp.mjs --tag <release-tag> (--pkg <package.json> | --also <version.json>) [--intended <version>]');
  process.exit(2);
}

const fail = (msg) => { console.error('FAIL ' + msg); process.exit(1); };

// A tag carries its version in its last segment: lucid-desktop-v1.9.8, prism-v1.0.60, forge-desktop-v1.0.15.
const m = tag.match(/(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$/);
if (!m) fail('the tag ' + tag + ' does not end in a version, so there is nothing to compare the tree against');
const tagVersion = m[1];
console.log('tag ' + tag + ' says version ' + tagVersion);

const readVersion = (path) => {
  let raw;
  try { raw = readFileSync(path, 'utf8'); } catch (e) { return null; }
  try {
    const j = JSON.parse(raw);
    return typeof j.version === 'string' ? j.version : null;
  } catch (e) { return null; }
};

let treeVersion = null, treeFrom = null, missing = [];
for (const p of pkgs) {
  if (!existsSync(p)) { missing.push(p); continue; }
  const v = readVersion(p);
  if (v === null) fail(p + ' exists but carries no "version" string');
  treeVersion = v; treeFrom = p;
  break;
}
if (treeVersion === null && pkgs.length) {
  if (!also.length) fail('no package.json to compare against; looked for ' + missing.join(', '));
  console.log('note: none of these exist here, so the tag is checked against the packaged version file only: ' + missing.join(', '));
}
if (treeVersion !== null) console.log('tree ' + treeFrom + ' says version ' + treeVersion);

let packaged = null;
for (const p of also) {
  if (!existsSync(p)) { console.log('note: ' + p + ' is not here, skipped'); continue; }
  const v = readVersion(p);
  if (v === null) fail(p + ' exists but carries no "version" string');
  console.log('packaged ' + p + ' says version ' + v);
  packaged = packaged === null ? v : packaged;
  if (v !== tagVersion) fail(p + ' says ' + v + ' but the tag publishes ' + tagVersion);
}
if (intended) {
  console.log('this run intends to publish ' + intended);
  if (intended !== tagVersion) fail('the run intends ' + intended + ' but the tag publishes ' + tagVersion);
}
if (treeVersion !== null && treeVersion !== tagVersion) {
  fail(treeFrom + ' says ' + treeVersion + ' but the tag publishes ' + tagVersion +
       ': bump the tree, or fix the tag, before anything is uploaded under it');
}
if (treeVersion === null && packaged === null) fail('nothing to compare the tag against');
console.log('PASS ' + tag + ' carries ' + tagVersion + ' and the tree agrees');
