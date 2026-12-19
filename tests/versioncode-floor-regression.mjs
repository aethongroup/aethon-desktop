/* The versionCode a build may ship.
 *
 * The fault this exists for: a 1.12.7 tree was handed over carrying
 * `versionCode 1127` - the dots stripped out of the versionName. 1127 is
 * smaller than 1.11.9's 11109, so a phone with any EON release installed
 * refuses it: the person taps update and gets "App not installed". Nothing in
 * the build failed; it built, signed and published, and the only place the
 * mistake could have been caught was here.
 *
 * The second fault, which reached users on 9 Dec: Al-Mahdi shipped 1.0.18 as
 * 10018 and then 1.0.19 as 1019. A single floor for the whole repository would
 * not have caught it, because the number that matters is the code on the phone
 * being updated - a property of the package. So the floor is per applicationId,
 * and the code is never an input: it is derived from the versionName and the
 * artefact has to carry what the name derives to.
 *
 * Run: node tests/versioncode-floor-regression.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const checker = join(root, 'tools', 'check-versioncode.py');
const floorFile = join(root, 'tools', 'published-versioncode.txt');
const gradle = join(root, 'eon-android-src', 'android', 'app', 'build.gradle');

const tmp = mkdtempSync(join(tmpdir(), 'vcode-'));
let failures = 0;

function run(args) {
  try {
    const out = execFileSync('python3', [checker, ...args], { encoding: 'utf8' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status === undefined ? 1 : e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
  }
}

function expect(name, args, want) {
  const r = run(args);
  const ok = r.code === want;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (exit ${r.code}, wanted ${want})`);
  if (!ok) console.log(r.out.trim().split('\n').map((l) => `     ${l}`).join('\n'));
}

function gradleFixture(versionName, versionCode) {
  const p = join(tmp, `gradle-${versionName}-${versionCode}.gradle`);
  writeFileSync(p, [
    'android {',
    '    defaultConfig {',
    '        applicationId "com.aethon.eon"',
    `        versionCode ${versionCode}`,
    `        versionName "${versionName}"`,
    '    }',
    '}',
  ].join('\n'));
  return p;
}

function floorFixture(...lines) {
  const p = join(tmp, `floor-${lines.join('_').replace(/\s/g, '-')}.txt`);
  writeFileSync(p, `${lines.join('\n')}\n`);
  return p;
}

// The floor that matters for these cases is EON's line in the real file, not the first number in it:
// the file now holds one line per package and starts with a comment.
const floorText = readFileSync(floorFile, 'utf8');
const eonLine = floorText.split('\n')
  .map((l) => l.split('#')[0].trim())
  .filter(Boolean)
  .map((l) => l.split(/\s+/))
  .find((p) => p[0] === 'com.aethon.eon');
if (!eonLine) {
  console.log(`FAIL: ${floorFile} has no line for com.aethon.eon, so this test cannot say what EON has to clear`);
  process.exit(1);
}
const floor = Number(eonLine[1]);
console.log(`published-versioncode.txt holds ${floor} for com.aethon.eon`);

// The next release after the one that is out has to clear the floor it sits on. Derived from the
// floor file rather than written down: a fixture pinned to a number that moves is the same fault the
// floor exists to prevent. Run 48218637545 died here, not on the build.
const nextCode = floor + 1;
// The release the floor names, derived from it rather than written down for the same reason as above.
const nextVersionMinusOne = `${Math.floor(floor / 10000)}.${Math.floor((floor % 10000) / 100)}.${floor % 100}`;
const nextVersion = `${Math.floor(nextCode / 10000)}.${Math.floor((nextCode % 10000) / 100)}.${nextCode % 100}`;
expect(`${nextVersion} derives to ${nextCode}, clearing the ${floor} floor`,
  ['--package', 'com.aethon.eon', '--version', nextVersion, '--floor', floorFile], 0);

// THE FLOOR FORBIDS A REBUILD AND A STEP BACKWARDS. IT DOES NOT FORBID A CUT.
//
// Until 2026-12-19 the second assertion here read the committed tree against the floor and required a
// refusal, which is only true BETWEEN releases: the commit that cuts one moves the tree ahead of the
// floor, and the same workflow's next step requires the dispatch to agree with the tree. So every cut
// red this test before anything compiled - EON run 50497107130 died here on 2026-12-19, on a tree whose
// only fault was being one version ahead of a floor it was about to raise.
//
// What the floor is for is kept, and each half is checked against its own subject: a rebuild of the
// release that is out is refused, because its code equals the floor; a tree below the floor is refused,
// because that number is already on a phone. A tree ABOVE the floor is a cut in flight and must pass.
expect('the committed gradle file agrees with its own versionName',
  ['--gradle', gradle, '--floor', floorFixture('0', 'com.aethon.eon 0')], 0);
expect('rebuilding the release that is on the floor is refused',
  ['--version', nextVersionMinusOne, '--floor', floorFile], 1);
expect('a tree below the floor is refused',
  ['--gradle', gradleFixture(nextVersionMinusOne, floor - 1), '--floor', floorFile], 1);
expect('a tree above the floor is a cut in flight, and passes',
  ['--gradle', gradleFixture(nextVersion, nextCode), '--floor', floorFile], 0);

// The fault that reached a hand-off: dots stripped out of the versionName.
expect('1.12.7 with the dots stripped (1127) is refused',
  ['--gradle', gradleFixture('1.12.7', 1127), '--floor', floorFixture('0', 'com.aethon.eon 0')], 1);
expect('1.12.6 is refused - that code is already out',
  ['--version', '1.12.6', '--floor', floorFixture('11206')], 1);
expect('a rollback below the floor is refused even with a matching derivation',
  ['--version', '1.12.0', '--floor', floorFile], 1);

// The formula, at the places it changes shape.
expect('1.13.0 -> 11300', ['--version', '1.13.0', '--floor', floorFixture('11207')], 0);
expect('2.0.0 -> 20000', ['--version', '2.0.0', '--floor', floorFixture('11300')], 0);

// Per package, which is the fault that reached users: a code that clears another product's floor is
// still refused when this package's own floor is higher.
expect('a package floor beats a lower general floor',
  ['--package', 'com.aethon.eon', '--version', '1.12.8', '--floor', floorFixture('100', 'com.aethon.eon 11211')], 1);
// The general floor is not somebody else's floor to borrow: a package the file has never heard of is
// refused even when a general number exists, because that number was never read out of this package's
// own APK. The message says which line to add and who has to look at the artefact to write it.
expect('a package with no line of its own is refused even when a general floor exists',
  ['--package', 'com.example.other', '--version', '1.12.8', '--floor', floorFixture('100')], 1);
expect('a package with no line and no general floor is refused, not waved through',
  ['--package', 'com.example.other', '--version', '1.12.8', '--floor', floorFixture('com.aethon.eon 11211')], 1);

// A versionName the formula cannot read is a failure, not a pass, and an empty floor is not a pass.
expect('an unparseable versionName is refused', ['--version', '1.12.7-beta', '--floor', floorFile], 1);
expect('an empty floor file is refused', ['--version', '1.12.7', '--floor', floorFixture('')], 1);

// LUCID's own derivation, which the rule has to allow rather than break: its line is numbered
// major*10000 + minor*1000 + patch, so 1.9.95 is 19095, not the default formula's 10995 - which would
// sit 8100 below its own floor and make the product unpublishable.
expect('a package on the minor1000 derivation derives its own way',
  ['--package', 'com.aethon.lucid', '--version', '1.9.96', '--floor', floorFixture('com.aethon.lucid 19095 minor1000')], 0);
expect('and the same version on the default derivation is refused',
  ['--package', 'com.aethon.lucid', '--version', '1.9.96', '--floor', floorFixture('com.aethon.lucid 19095')], 1);
expect('an unknown derivation is refused rather than assumed',
  ['--package', 'com.aethon.lucid', '--version', '1.9.96', '--floor', floorFixture('com.aethon.lucid 19095 bogus')], 1);

// The code is not an input any more. If the flag comes back, this test says so.
expect('--code is not accepted', ['--version', '1.13.0', '--code', '11300', '--floor', floorFile], 2);

// The label on a red has to be the derivation that produced the number. The two formulas agree while
// the minor is 0 (1.0.62 is 10062 either way), so on a 1.0.x package the number cannot tell a reader
// which rule they are being held to - only the label can. LUCID and PRISM number minor*1000; the rest
// number minor*100. Run one of each and read the formula it printed.
const minor100 = 'major*10000 + minor*100 + patch';
const minor1000 = 'major*10000 + minor*1000 + patch';

function expectFormula(name, args, want, other) {
  const out = run(args).out;
  const ok = out.includes(want) && !out.includes(other);
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) console.log(out.trim().split('\n').map((l) => `     ${l}`).join('\n'));
  return ok;
}

expectFormula('a minor1000 package is told its own formula',
  ['--package', 'com.aethon.lucid', '--version', '1.10.0',
    '--floor', floorFixture('com.aethon.lucid 19095 minor1000')], minor1000, minor100);
expectFormula('a minor100 package is told the default formula',
  ['--package', 'com.aethon.eon', '--version', '1.10.0', '--floor', floorFixture('com.aethon.eon 10000')],
  minor100, minor1000);
expectFormula('the real floor file gives LUCID its own formula',
  ['--package', 'com.aethon.lucid', '--version', '1.10.0', '--floor', floorFile], minor1000, minor100);
expectFormula('the real floor file gives PRISM its own formula',
  ['--package', 'dev.aethongroup.prism', '--version', '1.10.0', '--floor', floorFile], minor1000, minor100);

// The mismatch branch is the one that prints a red, and its number and its formula have to agree.
expectFormula('the red on a mismatched code names the formula it used',
  ['--gradle', gradleFixture('1.10.0', 999), '--floor', floorFixture('0', 'com.aethon.eon 0')],
  minor100, minor1000);

// Planted fault: a copy of the checker whose label always comes from the default derivation, which is
// the bug this test exists for. If the assertions above cannot see that copy, they are not assertions.
const plantedSrc = readFileSync(checker, 'utf8');
if (!plantedSrc.includes('return FORMULAS[scheme]')) {
  failures++;
  console.log('FAIL the planted copy could not be made: the label lookup is no longer `return FORMULAS[scheme]`');
} else {
  const planted = join(tmp, 'check-versioncode-wrong-label.py');
  writeFileSync(planted, plantedSrc.replace('return FORMULAS[scheme]', 'return FORMULAS["minor100"]'));
  const plantedOut = (() => {
    try {
      return execFileSync('python3', [planted, '--package', 'com.aethon.lucid', '--version', '1.10.0',
        '--floor', floorFixture('com.aethon.lucid 19095 minor1000')], { encoding: 'utf8' });
    } catch (e) {
      return `${e.stdout || ''}${e.stderr || ''}`;
    }
  })();
  const caught = !(plantedOut.includes(minor1000) && !plantedOut.includes(minor100));
  if (!caught) failures++;
  console.log(`${caught ? 'ok  ' : 'FAIL'} a copy that prints the wrong formula's label is caught above`);
  if (!caught) console.log(plantedOut.trim().split('\n').map((l) => `     ${l}`).join('\n'));
}

rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.log(`\nFAIL: ${failures} versionCode assertion(s) failed`);
  process.exit(1);
}
console.log('\nPASS: the versionCode floor holds');
