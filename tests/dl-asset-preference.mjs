// A name that carries its version wins over one that does not, and the answer does not depend on the
// order the provider lists the assets in.
//
// On 2026-12-12 the desktop lanes started publishing IDENT-Setup-2.2.32.exe instead of IDENT-Setup.exe,
// because a name reused by every release is a name nobody can tell apart from last week's. The older
// releases keep their old names, so both shapes exist, and a lane that re-uploads to its own tag can put
// both on one release. scoreAsset() gives every .exe whose name says "setup" the same score, and
// bestAsset() kept the first of equal scores - so which file a person got was upload order. That is a
// coin toss in the one place a coin toss is least acceptable.
//
// The rule here is a tie-break only: it never overrides a real preference. An arm64 dmg still beats an
// x64 dmg even when only the x64 name carries a version, because that comparison is about the platform,
// not about the name.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const src = fs.readFileSync(SRC, 'utf8');
const shimPath = path.join(os.tmpdir(), 'dl-asset-preference-' + process.pid + '.mjs');
fs.writeFileSync(shimPath, src + '\nexport { scoreAsset, bestAsset };\n');
const R = await import(pathToFileURL(shimPath).href);
fs.rmSync(shimPath, { force: true });

let failures = 0;
function check(name, got, want) {
  if (got === want) {
    console.log('ok   ' + name + ' -> ' + got);
  } else {
    failures++;
    console.log('FAIL ' + name + ' -> ' + got + ', expected ' + want);
  }
}

// 1. The rename's own case, both orders. Before the tie-break both of these returned the unversioned
//    name in whichever position the provider happened to list it.
const winPair = ['PRISM-Setup.exe', 'PRISM-Setup-1.0.54.exe'];
check('windows, unversioned first', R.bestAsset(winPair, 'windows'), 'PRISM-Setup-1.0.54.exe');
check('windows, versioned first', R.bestAsset([...winPair].reverse(), 'windows'), 'PRISM-Setup-1.0.54.exe');

// 2. The same defect in the other desktop formats, because the rename applies to all of them.
const lin = ['PRISM-Linux-x86_64.AppImage', 'PRISM-Linux-x86_64-1.0.54.AppImage'];
check('linux, unversioned first', R.bestAsset(lin, 'linux'), 'PRISM-Linux-x86_64-1.0.54.AppImage');
check('linux, versioned first', R.bestAsset([...lin].reverse(), 'linux'), 'PRISM-Linux-x86_64-1.0.54.AppImage');
const deb = ['PRISM-Linux-amd64.deb', 'PRISM-Linux-amd64-1.0.54.deb'];
check('linux-deb, unversioned first', R.bestAsset(deb, 'linux-deb'), 'PRISM-Linux-amd64-1.0.54.deb');
check('linux-deb, versioned first', R.bestAsset([...deb].reverse(), 'linux-deb'), 'PRISM-Linux-amd64-1.0.54.deb');

// 3. A real preference outranks the name. This is the case that would break if the version check were
//    added to the score instead of being used as a tie-break: arm64 is 3 and x64 is 2 for mac, and a +1
//    for the versioned name would make them equal and hand the answer back to upload order.
check('mac keeps arm64 over a versioned x64', R.bestAsset(['IDENT-macOS-arm64.dmg', 'IDENT-macOS-x64-2.2.32.dmg'], 'mac'), 'IDENT-macOS-arm64.dmg');
check('mac keeps x64 over a versioned arm64', R.bestAsset(['IDENT-macOS-x64.dmg', 'IDENT-macOS-arm64-2.2.32.dmg'], 'mac-intel'), 'IDENT-macOS-x64.dmg');

// 4. Nothing else moves. A single name answers as it did, an installer still beats a bare exe, and a
//    sha256 sidecar is still not a candidate.
check('single setup name', R.bestAsset(['EON-1.12.11-x64.exe'], 'windows'), 'EON-1.12.11-x64.exe');
check('installer beats a bare exe', R.bestAsset(['tool-x64.exe', 'TOOL-Setup.exe'], 'windows'), 'TOOL-Setup.exe');
check('sidecars are never candidates', R.bestAsset(['X-Setup.exe.sha256'], 'windows'), null);
check('versioned sidecar is never a candidate', R.bestAsset(['X-Setup-1.0.54.exe.sha256'], 'windows'), null);

// 5. Two versioned names are still resolved by order, which is today's behaviour and not this change's
//    to alter: both carry their version, so neither is the "unversioned" shape this rule is about.
check('two versioned names keep the first', R.bestAsset(['A-Setup-1.0.1.exe', 'A-Setup-1.0.2.exe'], 'windows'), 'A-Setup-1.0.1.exe');

// 6. A fallback file never wins the door when the split build is beside it, in either order, and whether
//    or not the fallback's name carries its version. Measured on 2026-12-14: /latest/stash/android
//    answered with stash-universal.apk, 99,184,065 bytes, when stash.apk was 55,696,383.
const apks = ['stash.apk', 'stash-universal.apk'];
check('android, fallback listed first', R.bestAsset(apks, 'android'), 'stash.apk');
check('android, split listed first', R.bestAsset([...apks].reverse(), 'android'), 'stash.apk');
check('android, fallback carries the version', R.bestAsset(['stash.apk', 'stash-universal-1.0.15.apk'], 'android'), 'stash.apk');
check('android, split carries the version', R.bestAsset(['stash-1.0.15.apk', 'stash-universal.apk'], 'android'), 'stash-1.0.15.apk');
check('a fallback is still the answer when it is the only apk', R.bestAsset(['stash-universal.apk'], 'android'), 'stash-universal.apk');
// 6. The rename, 2026-12-15. The both-ABI file is now stash-arm.apk, and the rule only knew the word
//    "universal", so it stopped recognising its own fallback and the door went back to upload order -
//    measured live: /latest/stash/android answered with the 99 MB file. Both orders are checked, because
//    the bug WAS the order.
check('android, renamed fallback first', R.bestAsset(['stash-arm.apk', 'stash.apk'], 'android'), 'stash.apk');
check('android, renamed fallback last', R.bestAsset(['stash.apk', 'stash-arm.apk'], 'android'), 'stash.apk');
// The rule must not swallow an arm64 file: arm64 is a real platform choice, not a fallback.
check('android, arm64 is not a fallback', R.bestAsset(['stash-arm64.apk', 'stash.apk'], 'android'), 'stash-arm64.apk');
// 7. The x86_64 file, 2026-12-15. Adding it to the release made /latest/stash/android hand it to phones,
//    because every .apk scores the same for android and the tie fell to the provider's order. It is served
//    when it is the only file, and never in place of the build a phone can install.
check('android, x86_64 first is demoted', R.bestAsset(['stash-x86_64.apk', 'stash.apk', 'stash-arm.apk'], 'android'), 'stash.apk');
check('android, x86_64 last is demoted', R.bestAsset(['stash.apk', 'stash-arm.apk', 'stash-x86_64.apk'], 'android'), 'stash.apk');
check('android, x86_64 alone is still served', R.bestAsset(['stash-x86_64.apk'], 'android'), 'stash-x86_64.apk');
// 8. The explicit route, 2026-12-15. The x86_64 file needs a route of its own or the demotion above turns
//    into disappearance: /latest/stash/android-x86_64 answered 404 while the file sat on the release.
check('x86_64 route answers the x86_64 file', R.bestAsset(['stash.apk', 'stash-arm.apk', 'stash-x86_64.apk'], 'android-x86_64'), 'stash-x86_64.apk');
check('x86_64 route never answers a phone build', R.bestAsset(['stash.apk', 'stash-arm.apk'], 'android-x86_64'), null);
//    A word that merely starts with the same letters is not the fallback token: this pair is decided by
//    the version rule above, which could only happen if "universally" were not read as a fallback.
check('a name that merely starts with the word is not a fallback', R.bestAsset(['stash-universally.apk', 'stash-1.0.15.apk'], 'android'), 'stash-1.0.15.apk');

if (failures) {
  console.log('FAIL: ' + failures + ' case(s) did not hold');
  process.exit(1);
}
console.log('every case held: a versioned name wins a tie, and no real preference moved');
