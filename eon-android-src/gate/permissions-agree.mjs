#!/usr/bin/env node
/* The permission a product declares and the permission a gate expects may not be two lists.
 *
 * Measured on EON, 15 December 2026: aa9f8423 added REQUEST_INSTALL_PACKAGES to the manifest with the
 * feature behind it (the self-updater installs the APK it downloaded), and eon-android-src/gate/apk-perms.sh
 * kept its own hardcoded list that had never heard of it. Every EON Android build that day failed on a
 * permission the app genuinely uses, and it took a release to find out. The same pair had drifted the other
 * way too: the gate expected POST_NOTIFICATIONS as if EON declared it, while the manifest never mentions it
 * and the notifications plugin merges it in.
 *
 * So there is one file - gate/permissions.json - and two readers of it: this one, which generates the
 * manifest's permission block and refuses when the two disagree, and apk-perms.sh, which takes its expected
 * and merged lists from it instead of carrying its own. A permission with no reason fails here as well,
 * because a capability nobody can explain is a dialog the person cannot act on.
 *
 *   node tools/gate/permissions-agree.mjs --check     # what CI runs: the file and the manifest must agree
 *   node tools/gate/permissions-agree.mjs --write     # rewrite the manifest's block from the file
 *
 * Exit: 0 they agree, 1 they do not, 2 the inputs could not be read.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const SPEC = path.join(here, 'permissions.json');
const MANIFEST = path.join(root, 'android/app/src/main/AndroidManifest.xml');
/* A double hyphen is illegal inside an XML comment, so the marker names the tool and the file without
   spelling the flag: the manifest has to parse, and it did not the first time this was written. */
const BEGIN = '<!-- permissions:begin: generated from gate/permissions.json by tools/gate/permissions-agree.mjs -->';
const END = '<!-- permissions:end -->';
const MIN_WHY = 20;

function die(why) { console.error('COULD-NOT-RUN: ' + why); process.exit(2); }

if (!existsSync(SPEC)) die('no permissions.json at ' + SPEC);
if (!existsSync(MANIFEST)) die('no AndroidManifest.xml at ' + MANIFEST);
const spec = JSON.parse(readFileSync(SPEC, 'utf8'));
const manifest = readFileSync(MANIFEST, 'utf8');

const declared = (spec.declared || []).map((e) => e.permission);
const merged = (spec.merged || []).map((e) => e.permission);
const inManifest = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);

if (!declared.length) die('the spec declares no permissions, so nothing would be compared');
if (!inManifest.length) die('the manifest declares no permissions, so nothing would be compared');

/* A reason, not a placeholder: a word, a link, or a copy of the permission's own name is not an account of
   what the app does with it. */
const thin = [...(spec.declared || []), ...(spec.merged || [])]
  .filter((e) => !e.why || String(e.why).trim().length < MIN_WHY || String(e.why).trim().toLowerCase() === String(e.permission).toLowerCase());

const missingReason = thin.map((e) => `${e.permission} (${e.why ? 'reason is ' + String(e.why).trim().length + ' characters' : 'no reason'})`);
const inFileNotManifest = declared.filter((p) => !inManifest.includes(p));
const inManifestNotFile = inManifest.filter((p) => !declared.includes(p));
const bothSides = [...(spec.declared || []), ...(spec.merged || [])].map((e) => e.permission);
const twice = bothSides.filter((p, i) => bothSides.indexOf(p) !== i);

const problems = [];
for (const p of inManifestNotFile) problems.push(`${p} is declared in AndroidManifest.xml and has no entry in permissions.json - so nothing says what it is for, and no gate expects it`);
for (const p of inFileNotManifest) problems.push(`${p} is in permissions.json and not in AndroidManifest.xml - the file says the app asks for it and the app does not`);
for (const p of missingReason) problems.push(`${p} has no usable reason`);
for (const p of [...new Set(twice)]) problems.push(`${p} is listed twice (declared and merged, or twice in one list)`);

if (process.argv.includes('--write')) {
  if (problems.length) { console.error('refusing to write while the file has problems:'); for (const p of problems) console.error('  ' + p); process.exit(1); }
  const block = [BEGIN,
    /* No double hyphen anywhere in this prose: it is written into an XML comment, and a comment that carries
       one makes the manifest unparseable - which is how the first version of this shipped. */
    '    <!-- The block below is generated from gate/permissions.json in write mode: edit that file and run',
    '         the tool, and both sides move together. -->',
    ...(spec.declared || []).flatMap((e) => [`    <!-- ${e.why} -->`, `    <uses-permission android:name="${e.permission}" />`]),
    END].join('\n');
  /* The block is edited between its markers and nowhere else. Guessing where a hand-written block begins and
     ends is how the first attempt at this wrote a duplicate of every permission into the manifest and left an
     unclosed comment in it; a file with no markers is refused, and the markers go in once by hand. */
  if (!manifest.includes(BEGIN) || !manifest.includes(END)) {
    console.error('refusing to write: the manifest has no permissions block markers, so there is nothing safe to replace.');
    console.error('  Add these two lines around the permission lines, once, by hand:');
    console.error('    ' + BEGIN);
    console.error('    ...the <uses-permission> lines...');
    console.error('    ' + END);
    process.exit(2);
  }
  const out = manifest.slice(0, manifest.indexOf(BEGIN)) + block + manifest.slice(manifest.indexOf(END) + END.length);
  writeFileSync(MANIFEST, out);
  console.log('wrote ' + path.relative(root, MANIFEST) + ' from ' + path.relative(root, SPEC));
}

if (problems.length) {
  console.log(`FAIL: ${problems.length} disagreement(s) between permissions.json and AndroidManifest.xml`);
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}

console.log(`PASS: ${declared.length} declared permission(s) in both the file and the manifest (${declared.join(', ')}), `
  + `${merged.length} merged by a library (${merged.join(', ')}), every one with a reason`);
process.exit(0);
