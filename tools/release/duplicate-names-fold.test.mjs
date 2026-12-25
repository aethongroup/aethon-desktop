// Is the duplicate-names fold the same answer twice on the same input? Run: node tools/release/duplicate-names-fold.test.mjs
//
// WHY THIS FILE EXISTS. On 2026-12-25 a class count in duplicate-names.json moved between two generations
// (installer 78 to 79) and nothing could name what moved, because the previous file was not kept. The movement
// may be a real release arriving, or it may be the fold depending on something that is not in its input -
// ordering, a cache, a name seen twice. A fold that answers differently on the same input is what makes a
// number move with no file moving, so the property is pinned here rather than argued about.
//
// These cases say what the fold must be, not what it currently returns: same input twice is the same answer;
// the same releases in a different order are the same answer; and a name's class does not depend on where its
// copies sat in the list.
import { duplicateNames, assetClass } from './duplicate-names.mjs';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log('PASS: ' + what); return; }
  fails += 1;
  console.log('FAIL: ' + what);
}

const rel = (tag, assets) => ({ tag_name: tag, assets: assets.map((a) => ({ name: a[0], digest: a[1], size: a[2] })) });
const RELEASES = [
  rel('lucid-web-v1.10.160-payload-1', [['app-web.zip', 'sha256:aaa', 10], ['SHA256SUMS.txt', 'sha256:s1', 98]]),
  rel('lucid-web-v1.10.159-payload-1', [['app-web.zip', 'sha256:bbb', 11], ['SHA256SUMS.txt', 'sha256:s2', 98]]),
  rel('lucid-android-v1.10.157', [['LUCID-1.10.157-release.apk', 'sha256:ccc', 900], ['SHA256SUMS.txt', 'sha256:s3', 98]]),
  rel('lucid-android-v1.10.156', [['LUCID-1.10.156-release.apk', 'sha256:ccc', 900]]),
  rel('prism-desktop-v1.0.156', [['Prism-Setup.exe', 'sha256:ddd', 700], ['Prism-Setup.exe', 'sha256:ddd', 700]]),
];
const REVERSED = [...RELEASES].reverse();
const SHUFFLED = [RELEASES[2], RELEASES[0], RELEASES[4], RELEASES[1], RELEASES[3]];

const names = (r) => ({
  payload: r.duplicate_names.payload.map((e) => e.name).sort(),
  installer: r.duplicate_names.installer.map((e) => e.name).sort(),
});

const a1 = duplicateNames(RELEASES, ['aethon-desktop']);
const a2 = duplicateNames(RELEASES, ['aethon-desktop']);

ok(JSON.stringify(a1) === JSON.stringify(a2), 'the same release list folded twice is the same answer, byte for byte');

const b = duplicateNames(REVERSED, ['aethon-desktop']);
ok(JSON.stringify(names(a1)) === JSON.stringify(names(b)), 'the same releases in reverse order put the same names in the same classes');
ok(a1.duplicate_names.payload.length === b.duplicate_names.payload.length &&
   a1.duplicate_names.installer.length === b.duplicate_names.installer.length,
   'reversing the input moves no name between payload and installer');

const c = duplicateNames(SHUFFLED, ['aethon-desktop']);
ok(JSON.stringify(names(a1)) === JSON.stringify(names(c)), 'the same releases shuffled put the same names in the same classes');

// A name whose every copy is in a payload release is payload by its tags; that must not depend on which copy the
// fold met first, so it is asked with the payload releases in both orders.
const onlyPayload = [RELEASES[0], RELEASES[1]];
const p1 = duplicateNames(onlyPayload, ['aethon-desktop']);
const p2 = duplicateNames([...onlyPayload].reverse(), ['aethon-desktop']);
ok(p1.duplicate_names.payload.length === 2 && p1.duplicate_names.installer.length === 0,
   'a name published only by payload releases is a payload duplicate, and so is every name only those releases published');
ok(JSON.stringify(names(p1)) === JSON.stringify(names(p2)), 'its class is the same whichever payload release was read first');

// Same name, same bytes, two tags is not a duplicate - the rule the store lane applies too.
ok(a1.duplicate_names.installer.every((e) => e.name !== 'Prism-Setup.exe'),
   'a name published twice with identical bytes is not a duplicate');

// The class rule itself, stated once.
ok(assetClass('thing-web.zip', ['x']) === 'payload' && assetClass('thing.apk', ['x-payload-1']) === 'payload' &&
   assetClass('thing.apk', ['x', 'y-payload-1']) === 'installer',
   'the class rule is the name suffix, or every publishing tag being a payload tag, and nothing else');

if (fails) { console.log('FAIL: ' + fails + ' assertion(s) above'); process.exit(1); }
console.log('PASS: the fold is the same answer on the same input, in any order, and a class does not depend on read order');
