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
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : dflt;
};

/* SELF-TEST. A writer with no failing case is a gate that answers a question it could not answer: it would
   report success for a document it never checked. Every case below runs this file as a child process, so what
   is tested is the tool a leg actually calls, not a copy of its logic. Exit 0 only when every case answers
   what it should; 1 when a case disagrees. */
if (args.includes('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const fsx = await import('node:fs');
  const osx = await import('node:os');
  const pathx = await import('node:path');
  const tmp = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'desk-identity-'));
  const good = ['--container', 'win', '--build', 'v8bb3cc8', '--version', '5.162.21',
    '--commit', '61e8942cd5c18583f272289b6966f60f1c47d2e4',
    '--harness-commit', '59a407d64c98f221f67c6e42c8a4ebe03917f3ab'];
  let bad = 0;
  // THE CHILD IS RUN FROM A FILESYSTEM PATH, NOT FROM A URL'S pathname. On Windows `new URL(import.meta.url)
  // .pathname` is "/D:/a/aethon-desktop/..." - a leading slash before the drive - and node.exe resolves that to
  // D:\D:\a\..., so every case below died with "Cannot find module" and exit 1 instead of the refusal it was
  // testing for. Measured on run 52102093978, the first Windows leg to run this self-test: three cases reported
  // "exit 1 (wanted 3)" and the good case threw ENOENT because no child ever wrote its document. A self-test
  // that only ever ran on Linux was a self-test that could not pass where it shipped.
  const self = fileURLToPath(import.meta.url);
  const run = (argv) => spawnSync(process.execPath, [self, ...argv], { encoding: 'utf8' });
  const case_ = (name, argv, wantCode, wantText, check) => {
    const out = run(argv);
    const text = (out.stdout || '') + (out.stderr || '');
    const codeOk = out.status === wantCode;
    const textOk = !wantText || text.includes(wantText);
    const extraOk = check ? check(out) : true;
    if (codeOk && textOk && extraOk) { console.log('PASS: ' + name); return; }
    bad += 1;
    console.log('FAIL: ' + name + ' -> exit ' + out.status + ' (wanted ' + wantCode + '), text ' +
      (textOk ? 'matched' : 'did not contain "' + wantText + '"') + (extraOk ? '' : ', document check failed') +
      '\n  got: ' + text.trim().split('\n').slice(0, 2).join(' | '));
  };
  // A container with no build: the document would name no build and look measured.
  case_('a container with no build is refused, by name',
    ['--container', 'win', '--version', '5.162.21', '--commit', '61e8942cd5c18583f272289b6966f60f1c47d2e4',
     '--out', pathx.join(tmp, 'a.json')], 3, 'no --build was given');
  // A build that is really a version: writing it would compare a version against a build forever.
  case_('a version offered as a build is refused, by name',
    ['--container', 'win', '--build', '5.162.21', '--version', '5.162.21',
     '--commit', '61e8942cd5c18583f272289b6966f60f1c47d2e4', '--out', pathx.join(tmp, 'b.json')],
    3, 'is not a build id');
  // A build with no source commit: the commit is what every later "this build is that tree" claim rests on.
  case_('a build with no source commit is refused, by name',
    ['--container', 'win', '--build', 'v8bb3cc8', '--version', '5.162.21', '--out', pathx.join(tmp, 'c.json')],
    3, 'no --commit was given');
  // A harness commit offered as the source commit: on 2026-12-21 this put the harness sha into every document.
  case_('a short sha offered as the source commit is refused, by name',
    ['--container', 'win', '--build', 'v8bb3cc8', '--version', '5.162.21', '--commit', '59a407d',
     '--out', pathx.join(tmp, 'd.json')], 3, 'must be a full 40-character lowercase hex commit');
  // A note that disagrees with the source: a sentence claiming provenance cannot stand in for the build itself.
  case_('a note cannot stand in for a missing build',
    ['--container', 'win', '--version', '5.162.21', '--commit', '61e8942cd5c18583f272289b6966f60f1c47d2e4',
     '--note', 'the build is in the packaged sw.js', '--out', pathx.join(tmp, 'e.json')],
    3, 'no --build was given');
  // The good call: the document says exactly what was passed, including the note it was given.
  const goodOut = pathx.join(tmp, 'good.json');
  case_('a good call writes the document the gate reads',
    [...good, '--note', 'a sentence about where this build came from', '--out', goodOut], 0, 'identity: ',
    () => {
      const d = JSON.parse(fsx.readFileSync(goodOut, 'utf8'));
      return d.container === 'win' && d.build === 'v8bb3cc8' && d.version === '5.162.21'
        && d.source_commit === '61e8942cd5c18583f272289b6966f60f1c47d2e4'
        && d.harness_commit === '59a407d64c98f221f67c6e42c8a4ebe03917f3ab'
        && d.note === 'a sentence about where this build came from';
    });
  // No note given: the default sentence is written, so a caller cannot silently leave the field empty.
  const dfltOut = pathx.join(tmp, 'dflt.json');
  case_('no note given writes the default sentence, not an empty field',
    [...good, '--out', dfltOut], 0, 'identity: ',
    () => JSON.parse(fsx.readFileSync(dfltOut, 'utf8')).note.includes('from the sw.js it packaged'));
  fsx.rmSync(tmp, { recursive: true, force: true });
  if (bad) { console.log('desk-identity self-test: FAILED (' + bad + ' case(s))'); process.exit(1); }
  console.log('desk-identity self-test: 7 passed');
  process.exit(0);
}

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
