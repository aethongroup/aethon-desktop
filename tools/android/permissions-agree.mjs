#!/usr/bin/env node
/* One file decides a product's Android permissions, and the manifest is generated from it.
 *
 * Why: on 15 December 2026 EON's manifest gained REQUEST_INSTALL_PACKAGES with the feature behind it, and the
 * build gate kept its own hardcoded list that had never heard of it - every build that day failed on a
 * permission the app genuinely uses, and it took a release to find out. The same pair had drifted the other
 * way too: the gate expected POST_NOTIFICATIONS as if the app declared it, while the manifest never mentions
 * it and a plugin merges it in. Two lists that must agree, one of them moved.
 *
 * So each product has one file, `permissions.json`, holding:
 *   declared  - what the product's own AndroidManifest.xml carries, each with the feature that needs it
 *   merged    - what a library adds at build time, each with who adds it and why it is there
 *   namespace - the app's package, for the DYNAMIC_RECEIVER_NOT_EXPORTED permission AndroidX generates
 * The manifest's permission block is generated from `declared`, between two markers, and any gate that checks
 * an APK takes its expected and merged lists from the same file. A permission with no entry fails, an entry
 * with no declaration fails, and an entry whose reason is a placeholder fails.
 *
 * A reason is written for a person reading a store listing: what the app does with the permission, in plain
 * words. "needed for updater" is not a reason; "opens the installer for an update it downloaded" is.
 *
 *   node tools/android/permissions-agree.mjs --spec <permissions.json> --manifest <AndroidManifest.xml> [--write]
 *
 * Exit: 0 the file and the manifest agree, 1 they do not, 2 the inputs could not be read.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MIN_WHY = 20;
const BEGIN = '<!-- permissions:begin: generated from permissions.json by tools/android/permissions-agree.mjs -->';
const END = '<!-- permissions:end -->';

function arg(name) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : null; }
function die(why) { console.error('COULD-NOT-RUN: ' + why); process.exit(2); }

const SPEC = arg('spec');
const MANIFEST = arg('manifest');
if (!SPEC) die('no --spec: there is no permissions file to read');
if (!MANIFEST) die('no --manifest: there is no AndroidManifest.xml to compare against');
if (!existsSync(SPEC)) die('no permissions file at ' + SPEC);
if (!existsSync(MANIFEST)) die('no AndroidManifest.xml at ' + MANIFEST);

const spec = JSON.parse(readFileSync(SPEC, 'utf8'));
const manifest = readFileSync(MANIFEST, 'utf8');

const declared = (spec.declared || []).map((e) => e.permission);
const merged = (spec.merged || []).map((e) => e.permission);
const inManifest = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
/* The line's other attributes are part of the decision, not decoration: `android:maxSdkVersion="28"` says the
   app asks for this permission only on Android 9 and older. A generator that wrote the name alone would widen
   the ask on every newer phone without anyone choosing to, so the attribute is carried in the file and
   compared. Absent on both sides means no ceiling; absent on one side only is a disagreement. */
const attrsInManifest = new Map([...manifest.matchAll(/<uses-permission([^>]*)\/?>/g)].map((m) => {
  const name = /android:name="([^"]+)"/.exec(m[1]);
  const max = /android:maxSdkVersion="([^"]+)"/.exec(m[1]);
  return [name ? name[1] : '', max ? max[1] : null];
}));
const ceiling = (e) => (e && e.maxSdkVersion !== undefined && e.maxSdkVersion !== null ? String(e.maxSdkVersion) : null);

/* Both empty is the vacuous case: nothing declared, nothing to compare, and a pass would mean nothing. One side
   empty is a real disagreement, reported permission by permission below - and the write path needs it that way,
   because generating a block into a manifest that has none yet starts with one side empty. */
if (!declared.length && !inManifest.length) die(`neither ${SPEC} nor ${MANIFEST} declares a permission, so nothing would be compared`);

const thin = [...(spec.declared || []), ...(spec.merged || [])]
  .filter((e) => !e.why || String(e.why).trim().length < MIN_WHY || String(e.why).trim().toLowerCase() === String(e.permission).toLowerCase());
const bothSides = [...declared, ...merged];
const twice = bothSides.filter((p, i) => bothSides.indexOf(p) !== i);

/* Two kinds of disagreement, because the write may fix one and must not paper over the other.
   'toGenerate' is a permission the file declares and the manifest does not - exactly what writing the block
   produces, so it is not a reason to refuse a write. 'blocking' is everything else: a permission in the
   manifest with no entry (writing would delete a line nobody explained), a reason too thin to read, or a
   permission listed twice. */
const toGenerate = declared.filter((p) => !inManifest.includes(p));
const blocking = [];
for (const p of inManifest) if (!declared.includes(p)) blocking.push(`${p} is declared in ${MANIFEST} and has no entry in ${SPEC} - nothing says what it is for, and no gate expects it`);
for (const e of thin) blocking.push(`${e.permission} has no usable reason (${e.why ? String(e.why).trim().length + ' characters' : 'none'}) - a reason is what the feature does, in words a person could read in a store listing`);
for (const p of [...new Set(twice)]) blocking.push(`${p} is listed twice`);
/* A ceiling that lives on only one side is the same drift as a permission that lives on only one side. */
for (const e of spec.declared || []) {
  if (!inManifest.includes(e.permission)) continue;
  const want = ceiling(e), got = attrsInManifest.has(e.permission) ? attrsInManifest.get(e.permission) : null;
  if (want !== got) blocking.push(`${e.permission} says maxSdkVersion=${want === null ? 'none' : want} in ${SPEC} and ${got === null ? 'none' : got} in ${MANIFEST} - which Android versions are asked for this is part of the decision`);
}
const problems = [...blocking, ...toGenerate.map((p) => `${p} is in ${SPEC} and not in ${MANIFEST} - the file says the app asks for it and the app does not`)];

if (process.argv.includes('--write')) {
  if (blocking.length) { console.error('refusing to write while the file has problems:'); for (const p of blocking) console.error('  ' + p); process.exit(1); }
  if (!manifest.includes(BEGIN) || !manifest.includes(END)) {
    console.error('refusing to write: the manifest has no permissions block markers, so there is nothing safe to replace.');
    console.error('  Put these two lines around the permission lines once, by hand:');
    console.error('    ' + BEGIN);
    console.error('    ...the <uses-permission> lines...');
    console.error('    ' + END);
    process.exit(2);
  }
  /* No double hyphen in the prose below: it is written inside an XML comment, and a comment carrying one
     makes the manifest unparseable. That is not hypothetical - it is how the first version of this shipped. */
  const block = [BEGIN,
    '    <!-- Generated from permissions.json in write mode: edit that file and run the tool, and both sides',
    '         move together. Do not edit the lines below by hand. -->',
    ...(spec.declared || []).flatMap((e) => [`    <!-- ${e.why} -->`,
      `    <uses-permission android:name="${e.permission}"${ceiling(e) === null ? '' : ` android:maxSdkVersion="${ceiling(e)}"`} />`]),
    END].join('\n');
  const out = manifest.slice(0, manifest.indexOf(BEGIN)) + block + manifest.slice(manifest.indexOf(END) + END.length);
  writeFileSync(MANIFEST, out);
  console.log('wrote ' + MANIFEST + ' from ' + SPEC);
  /* The comparison above ran against the bytes that were there before the write, so it is not the answer to
     "does the file now agree with the manifest". Re-run this tool in check mode on what is on disk and exit
     with its verdict, rather than reporting a disagreement the write has already fixed. */
  const check = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--spec', SPEC, '--manifest', MANIFEST], { stdio: 'inherit' });
  process.exit(check.status === null ? 2 : check.status);
}

if (problems.length) {
  console.log(`FAIL: ${problems.length} disagreement(s) between ${SPEC} and ${MANIFEST}`);
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}

console.log(`PASS: ${declared.length} declared permission(s) in both the file and the manifest (${declared.join(', ')}), `
  + `${merged.length} merged by a library (${merged.join(', ') || 'none'}), every one with a reason a person can read`);
process.exit(0);
