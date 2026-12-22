#!/usr/bin/env node
/* Write the small document a desktop release publishes beside its artifacts, so the release can be compared
 * with the site it was cut for long after the run that built it is gone.
 *
 * Why a document and not a reader: the alternative is a container reader per format - deb, exe, dmg, AppImage -
 * each of which has to unpack a different packaging to find the same one-line fact. Four readers is four things
 * to be wrong, and the release already knows what it built. So the leg that built it writes it down, in the
 * same JSON shape the Android APK carries inside assets/, and desk-behind-fleet.sh reads it with the same
 * comparison and the same verdicts as apk-behind-fleet.sh.
 *
 * The build id is not taken from an argument the caller could get wrong: it is passed in from the sw.js the leg
 * packaged, which is the file that ships. This script refuses an empty or malformed id rather than writing a
 * document that says nothing - a release with an identity document that names no build is worse than one with
 * no document, because it looks measured.
 *
 * The commit recorded is the one the artifact was BUILT FROM - the sha the build tree was checked out at,
 * which is the workflow's source_sha input - not $GITHUB_SHA. In a reusable workflow $GITHUB_SHA is the
 * commit the caller ran from, which is also where tools/ is overlaid from; on 2026-12-21 that difference
 * put the harness commit into every desktop identity document while the tree built was another sha.
 * The harness commit is kept beside it, under its own name, so neither fact is lost.
 *
 * usage:
 *   desk-identity.mjs --container mac --build vf27fe9f --version 1.10.35 \
 *                     --commit "$SOURCE_SHA" --harness-commit "$GITHUB_SHA" \
 *                     --payload lucide-payload-v909 --out build-identity-mac.json
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : dflt;
};

const container = arg('container');
const build = arg('build').trim();
const version = arg('version').trim();
const commit = arg('commit').trim();
const harness = arg('harness-commit').trim();
const payload = arg('payload').trim();
const product = arg('product', 'lucid');
const out = arg('out');
// The default note describes how the LUCID legs read their build (out of the packaged sw.js). A product that
// reads it from somewhere else passes its own sentence rather than shipping a document whose own words are
// false about where the number came from.
const noteOverride = arg('note').trim();

const die = (why) => { console.log('COULD-NOT-RUN: ' + why); process.exit(3); };

if (!container) die('no --container was given, so the document would not say which format it describes');
if (!out) die('no --out was given, so there is nowhere to write the document');
if (!build) die('no --build was given, and a document that names no build looks measured without being it');
// A build id is a v followed by hex or a stamp ending in a number; anything else is a version, a path or a
// sentence, and writing it down as the build would make every later comparison meaningless.
if (!/^v?[0-9a-zA-Z][0-9a-zA-Z._-]*$/.test(build) || /^[0-9]+\.[0-9]+/.test(build)) {
  die('"' + build + '" is not a build id - it looks like a version or a path, and a document naming a version as '
      + 'its build would compare a version against a build forever');
}
if (!version) die('no --version was given, so the document could not say which version it is');
// The commit is what every later "this build is that tree" claim rests on, so it is checked here rather than
// written down as whatever arrived: a short sha, a branch name or an empty value all reach this document and
// all of them read like a commit once written.
if (!commit) die('no --commit was given, so the document would name no commit for the tree it packaged');
if (!/^[0-9a-f]{40}$/.test(commit)) {
  die('--commit must be a full 40-character lowercase hex commit, got ' + commit.length + ' characters ('
      + commit + '). The harness commit belongs in --harness-commit.');
}
if (harness && !/^[0-9a-f]{40}$/.test(harness)) {
  die('--harness-commit must be a full 40-character lowercase hex commit, got ' + harness.length + ' characters ('
      + harness + ')');
}

const doc = {
  product,
  container,
  build,
  version,
  source_commit: commit,
  harness_commit: harness || null,
  payload: payload || null,
  cut_at: new Date().toISOString(),
  note: noteOverride || ('Written by the leg that built this container, from the sw.js it packaged. Read by '
      + 'tools/release/desk-behind-fleet.sh, which compares build with the build its site serves.')
};
fs.writeFileSync(out, JSON.stringify(doc, null, 1) + '\n');
console.log('identity: ' + out + ' -> ' + JSON.stringify({ container, build, version }));
