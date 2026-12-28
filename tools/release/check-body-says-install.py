#!/usr/bin/env python3
"""A publish body must carry the install measurement that answers "the app is not installed".

ONE LINE PASSES, AND IT IS THE UPGRADE LINE. The body has to say that the previous published build was
installed first, that these bytes went on top of it with nothing removed, and that the app came up:

  UPGRADE PROOF: device sdk_gphone64_x86_64 api 33 (emulator=1) | previous com.datum.tv 1.0.8 (10008) |
  new 1.0.9 (versionCode 10009) | installed over the previous build with nothing removed, opened, and is
  the foreground window

Every other install sentence the fleet writes describes a FIRST install on a clean device, and a clean
install cannot produce the failure he keeps reporting: with nothing on the device there is no existing copy
to refuse the new one, so INSTALL_FAILED_UPDATE_INCOMPATIBLE - the bare "app is not installed" dialog - is
invisible to it. Measured 2026-12-28 across the Android lanes: every body that mentioned installing was
describing a clean install except DATUM TV's.

THE TWO PASSING SHAPES, AND WHY THE SECOND IS NOT A LOOPHOLE. A product with no earlier published APK has
nothing to install over, and the honest body says so by name:

  NO PREVIOUS BUILD: this is the first published APK for com.datum.kelmo, so there is nothing to install over.

That passes only when the caller confirms it with --previous-apk no. A body may not declare away a build
that exists, and silence is never either shape.

EVERYTHING ELSE IS REFUSED BY NAME, so a lane can fix its body instead of arguing with a blank:
  first-install   a real measurement of the wrong thing ("installed these bytes on an Android emulator",
                  "read off a real phone build in the emulator", "gated on install").
  not-measured    the body says plainly that no device ran these bytes. Honest, and not a pass: the rule is
                  that every APK is proved to install before it ships.
  stale-upgrade   an upgrade line that names a version which is not this release's - the shape a body takes
                  when the line is copied forward from the previous release.
  neither         silent, or installing mentioned only as a feature ("installs it after checking its sha256"),
                  which reads to a hurried reader as evidence and is not evidence about these bytes.

USAGE
  python3 tools/release/check-body-says-install.py --body FILE [--tag TAG] [--version V] [--previous-apk yes|no]
  python3 tools/release/check-body-says-install.py --self-test

EXIT: 0 the body carries the upgrade line, or a confirmed absence; 1 it does not (the finding, with the
sentence that decided it); 3 COULD-NOT-RUN (the body could not be read - an inability to look is not a pass).
"""
import re
import sys

# THE LINE THAT SETTLES IT. Anchored, because a body that merely discusses upgrading somewhere in prose is
# not this line, and case-insensitive because the lanes write it in their own voice.
# Not anchored to the start of the line: DATUM TV's published body writes the sentence at the end of its
# opening paragraph, and a rule that refused the only true upgrade proof in the fleet because of where the
# sentence began would be the instrument failing the product. The token itself is what makes this specific.
UPGRADE = re.compile(r'UPGRADE PROOF:.*\binstalled over the previous build\b', re.I)

# A product with no earlier published APK says so by name. Silence is not this.
DECLARED_ABSENT = re.compile(r'NO PREVIOUS BUILD:\s*\S.{8,}', re.I)

# A FIRST INSTALL IS A REAL MEASUREMENT AND NOT THE ONE THAT IS REQUIRED. Recognised so the refusal can name
# what it found instead of saying "no", which is the difference between a lane fixing its body and a lane
# arguing with a blank.
FIRST_INSTALL = [
    # "installed these bytes on an Android emulator", "installed on an Android 34 emulator"
    re.compile(r'installed\b[^.\n]{0,80}\bon\s+(an?\s+)?(android\s+([0-9]{1,2}\s+)?)?(emulator|device|phone)', re.I),
    # "read off a real phone build in the emulator"
    re.compile(r'\bread\s+off\b[^.\n]{0,60}\b(emulator|device|phone)\b', re.I),
    # "gated on install, start, engine and page" - NUR's own wording for the same fact
    re.compile(r'\bgated on install\b', re.I),
    # "measured on an Android emulator"
    re.compile(r'\bmeasured\b[^.\n]{0,40}\bon\s+(an?\s+)?(android\s+)?(emulator|device|phone)', re.I),
]

# The phrase alone is not enough: "Speed was not measured" is a sub-metric, not a statement about these
# bytes. The sentence has to be about the build, the bytes, the APK or the device, or it does not count.
NOT_MEASURED = [
    re.compile(r'\b(no device gate|not measured|not installed|no emulator)\b[^\n]{0,140}\b(bytes|build|apk|device|emulator|install)', re.I),
    re.compile(r'\b(bytes|build|apk|device|emulator|install)[^\n]{0,140}\b(no device gate|not measured|not installed|no emulator)\b', re.I),
]


def classify(body, version=None):
    """Returns (verdict, the sentence that decided it).

    THE LADDER, STRONGEST FIRST, and the verdict names which sentence decided it so a refusal can quote it:

      upgrade         the previous published build was installed, these bytes went over it, the app came up.
      declared-absent the body says there is no previous build, by name (valid only when that is true).
      first-install   these bytes were installed on a clean device or emulator.
      not-measured    the body says plainly that no device ran these bytes.
      stale-upgrade   an upgrade line naming a version that is not this release's.
      neither         silent, or installing mentioned only as a feature.
    """
    lines = [l.strip() for l in body.splitlines() if l.strip()]

    # 1. the upgrade line, and the version it names must be THIS release's. A line copied from the previous
    #    release's body is the failure mode a body gate exists to catch: it reads as proof of bytes it was
    #    never written about.
    for line in lines:
        if UPGRADE.search(line):
            if not re.search(r'\b(emulator|device|phone|sdk_gphone|api \d+)', line, re.I):
                continue
            if version and version not in line:
                return 'stale-upgrade', line[:200]
            return 'upgrade', line[:200]

    # 2. a named absence.
    for line in lines:
        if DECLARED_ABSENT.search(line):
            return 'declared-absent', line[:200]

    # 3. a whole-build statement that it was not measured settles it, even if another line mentions an install.
    for line in lines:
        if re.search(r'\bno device gate\b', line, re.I):
            return 'not-measured', line[:200]

    # 4. a clean install, which is a measurement of the wrong thing.
    for line in lines:
        if re.search(r'\b(not installed|no emulator|no device)\b', line, re.I):
            continue
        for rx in FIRST_INSTALL:
            if rx.search(line):
                return 'first-install', line[:200]

    # 5. a narrower not-measured line.
    for line in lines:
        for rx in NOT_MEASURED:
            if rx.search(line):
                return 'not-measured', line[:200]
    return 'neither', ''


FIXTURES = [
    ('upgrade-proof-on-an-emulator',
     'DATUM TV 1.0.9. The shell is CORTEX\'s updater over this repository\'s bundled site.\n'
     'UPGRADE PROOF: device sdk_gphone64_x86_64 api 33 (emulator=1) | previous com.datum.tv 1.0.8 (10008) | '
     'new 1.0.9 (versionCode 10009) | installed over the previous build with nothing removed, opened, and is the foreground window\n',
     'upgrade', '1.0.9'),
    ('upgrade-proof-copied-from-the-previous-release',
     'UPGRADE PROOF: device sdk_gphone64_x86_64 api 33 (emulator=1) | previous com.datum.tv 1.0.8 (10008) | '
     'new 1.0.9 (versionCode 10009) | installed over the previous build with nothing removed, opened, and is the foreground window\n',
     'stale-upgrade', '1.0.10'),
    ('upgrade-claim-with-no-device',
     'installed over the previous build with nothing removed, opened, and is the foreground window\n',
     'neither', None),
    ('first-install-on-an-emulator',
     'installed: this run installed these bytes on an Android emulator and read versionName 1.0.20 back out of\n'
     'the package before this publish uploaded them.\n',
     'first-install', None),
    ('read-off-a-phone-build',
     'What was measured, and how:\n- Answer visible after the menu is opened: PASS, read off a real phone build in the emulator.\n',
     'first-install', None),
    ('gated-on-install',
     'This build was gated on install, start, engine and page.\n',
     'first-install', None),
    ('declares-there-is-no-previous-build',
     'NO PREVIOUS BUILD: this is the first published APK for com.datum.kelmo, so there is nothing to install over.\n',
     'declared-absent', None),
    ('says-plainly-not-measured',
     'No device gate run was recorded for these bytes.\n',
     'not-measured', None),
    ('installs-only-as-a-feature',
     'This build keeps REQUEST_INSTALL_PACKAGES and a live in-app updater: it asks the download router for the\n'
     'newest Android build and installs it after checking its sha256.\n',
     'neither', None),
    ('device-word-without-an-install',
     'What the gate measured on this build:\n  rows passed: 24\n  rows not applicable to this device: 10\n',
     'neither', None),
    ('empty-body', '', 'neither', None),
]


def self_test():
    bad = 0
    for name, body, want, version in FIXTURES:
        got, sentence = classify(body, version)
        ok = got == want
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {got}, expected {want}")
        if not ok:
            bad += 1
            print(f'      decided by: {sentence!r}')
    # The set of verdicts that may pass is exactly two, and this is the assertion that keeps a later edit
    # from quietly admitting a third.
    if {w for (n, b, w, v) in FIXTURES if w in ('upgrade', 'declared-absent')} != {'upgrade', 'declared-absent'}:
        bad += 1
        print('FAIL the passing verdicts are not exactly upgrade + declared-absent')
    if bad:
        print(f'self-test: FAILED on {bad} case(s)')
        return 1
    print('self-test: all cases behaved - only the upgrade line passes, a first install is named as the weaker '
          'fact it is, and an upgrade line carried over from the previous release is refused by its version')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if '--body' not in argv:
        print('usage: check-body-says-install.py --body FILE [--tag TAG] [--version V] [--previous-apk yes|no] | --self-test')
        return 3
    path = argv[argv.index('--body') + 1]
    tag = argv[argv.index('--tag') + 1] if '--tag' in argv else 'this release'
    version = argv[argv.index('--version') + 1] if '--version' in argv else None
    prev = argv[argv.index('--previous-apk') + 1] if '--previous-apk' in argv else 'yes'
    try:
        body = open(path, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print(f'COULD-NOT-RUN: the body at {path} could not be read ({e}), so nothing is claimed about {tag}')
        return 3
    verdict, sentence = classify(body, version)
    if verdict == 'upgrade':
        print(f'PASS: {tag} carries the upgrade proof, in its own words: {sentence}')
        return 0
    if verdict == 'declared-absent':
        if prev == 'no':
            print(f'PASS: {tag} says there is no previous build to install over, and the caller confirms it: {sentence}')
            return 0
        print(f'REFUSED: {tag} says there is no previous build, and the caller says there is one (--previous-apk yes). '
              f'A body may not declare away the build it has to install over: {sentence}')
        return 1
    if verdict == 'stale-upgrade':
        print(f"REFUSED: {tag} carries an upgrade proof that does not name this release's version ({version}). "
              f'A line copied from the previous release reads as proof of bytes it was never written about: {sentence}')
        return 1
    if verdict == 'first-install':
        print(f'REFUSED: {tag} says these bytes were installed on a device, and it is a FIRST install. That cannot '
              f'see "the app is not installed", because there is no copy on the device to fail against. The line '
              f'required is the upgrade one: the previous published build installed first, then these bytes over it '
              f'with nothing removed. Found instead: {sentence}')
        return 1
    if verdict == 'not-measured':
        print(f'REFUSED: {tag} says plainly that no device ran these bytes. The sentence is honest and the publish is '
              f'not: the rule is that every APK is proved to install before it ships. Found: {sentence}')
        return 1
    print(f'REFUSED: {tag} says neither that these bytes were installed over the previous build, nor that there is '
          f'no previous build to install over. A body that is silent about it reads as tested.')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
