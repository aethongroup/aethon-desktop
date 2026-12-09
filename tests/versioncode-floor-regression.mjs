/* The versionCode a build may ship.
 *
 * The fault this exists for: a 1.12.7 tree was handed over carrying
 * `versionCode 1127` - the dots stripped out of the versionName. 1127 is
 * smaller than 1.11.9's 11109, so a phone with any EON release installed
 * refuses it: the person taps update and gets "App not installed". Nothing in
 * the build failed; it built, signed and published, and the only place the
 * mistake could have been caught was here.
 *
 * Two assertions, because a wrong formula and a stale code are different
 * faults:
 *   1. the code matches the versionName, derived as major*10000 + minor*100 + patch
 *   2. the code rises above tools/published-versioncode.txt, the code of the
 *      release that actually went out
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

function floorFixture(value) {
  const p = join(tmp, `floor-${value}.txt`);
  writeFileSync(p, `${value}\n`);
  return p;
}

const floor = Number(readFileSync(floorFile, 'utf8').trim());
console.log(`published-versioncode.txt holds ${floor}`);

// The next release after the one that is out has to clear the floor it sits on. Derived from the
// floor file rather than written down: this case named 11208 against a 11207 floor, and the moment
// 11208 became the floor it failed - a fixture pinned to a number that moves, which is the same
// fault the floor itself exists to prevent. Run 48218637545 died here, not on the build.
const nextCode = floor + 1;
const nextVersion = `${Math.floor(nextCode / 10000)}.${Math.floor((nextCode % 10000) / 100)}.${nextCode % 100}`;
expect(`${nextVersion} -> ${nextCode} clears the ${floor} floor`,
  ['--version', nextVersion, '--code', String(nextCode), '--floor', floorFile], 0);
// The tree in main is the release that went out, so it sits exactly on the floor:
// its code must still derive from its own versionName, and a rebuild of it must not
// pass as a new release. Both are checked here rather than one standing in for the other.
expect('the committed gradle file agrees with its own versionName',
  ['--gradle', gradle, '--floor', floorFixture('0')], 0);
expect('rebuilding the version already on the floor is refused',
  ['--gradle', gradle, '--floor', floorFile], 1);

// The fault that reached a hand-off: dots stripped out of the versionName.
expect('1.12.7 with the dots stripped (1127) is refused',
  ['--gradle', gradleFixture('1.12.7', 1127), '--floor', floorFixture('0')], 1);
expect('1.12.6 (11206) is refused - the code is already out',
  ['--version', '1.12.6', '--code', '11206', '--floor', floorFixture('11206')], 1);
expect('a rollback below the floor is refused even with a matching derivation',
  ['--version', '1.12.0', '--code', '11200', '--floor', floorFile], 1);

// The formula, at the places it changes shape.
expect('1.13.0 -> 11300', ['--version', '1.13.0', '--code', '11300', '--floor', floorFixture('11207')], 0);
expect('2.0.0 -> 20000', ['--version', '2.0.0', '--code', '20000', '--floor', floorFixture('11300')], 0);
expect('1.13.0 built as 1130 is refused', ['--version', '1.13.0', '--code', '1130', '--floor', floorFixture('11207')], 1);

// A versionName the formula cannot read is a failure, not a pass.
expect('an unparseable versionName is refused', ['--version', '1.12.7-beta', '--code', '11207', '--floor', floorFile], 1);
expect('an empty floor file is refused', ['--version', '1.12.7', '--code', '11207', '--floor', floorFixture('')], 1);

rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.log(`\nFAIL: ${failures} versionCode assertion(s) failed`);
  process.exit(1);
}
console.log('\nPASS: the versionCode floor holds');
