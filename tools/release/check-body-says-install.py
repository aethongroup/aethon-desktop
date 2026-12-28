#!/usr/bin/env python3
"""A publish body must say either that the APK was installed somewhere, or that it was not measured.

Two acceptable outcomes, and nothing in between:

  measured     the body says these bytes were installed on a device, an emulator or a phone, with the
               version it read back. "installed these bytes on an Android emulator and read versionName
               1.0.20 back out of the package" is the sentence this looks for.
  not measured the body says plainly that it was not: "No device gate run was recorded for these bytes."

Anything else is refused by name. The reason is the shape that lets a person assume it was tested: a body
that mentions installing only as a feature ("installs it after checking its sha256", "either installs over
the other") reads to a hurried reader as evidence, and it is not evidence about these bytes at all.

MEASURED 2026-12-28 across the twelve Android publish paths plus alhayat-room: 5 bodies carried a device or
emulator, 1 said plainly it was not measured (LUCID), and 6 said neither (EON, IDENT, PRISM, FORGE, ORION,
alhayat-room). That count is why the rule exists, and why it refuses rather than warns - the honest sentence
already exists in one lane's body, so obeying costs one line.

STRICT ON PURPOSE. A sentence that names a device without naming an install ("rows not applicable to this
device: 10", from AL-MAHDY's gate block) does NOT satisfy the measured outcome. That was checked by hand
and the tool disagreed with the hand count, which is the tool being right: the gate block is evidence the
app ran, and the sentence this rule wants says so in words a reader cannot mistake.

USAGE
  python3 tools/release/check-body-says-install.py --body FILE [--tag TAG]
  python3 tools/release/check-body-says-install.py --self-test

EXIT: 0 the body says one of the two things, 1 it says neither (the finding), 3 COULD-NOT-RUN (the body
could not be read - an inability to look is not a pass).
"""
import re
import sys

MEASURED = [
    # "installed these bytes on an Android emulator", "installed on an Android 34 emulator"
    re.compile(r'installed\b[^.\n]{0,80}\bon\s+(an?\s+)?(android\s+([0-9]{1,2}\s+)?)?(emulator|device|phone)', re.I),
    # "read off a real phone build in the emulator"
    re.compile(r'\bread\s+off\b[^.\n]{0,60}\b(emulator|device|phone)\b', re.I),
    # "gated on install, start, engine and page" - NUR's own wording for the same fact
    re.compile(r'\bgated on install\b', re.I),
    # "measured on an Android emulator"
    re.compile(r'\bmeasured\b[^.\n]{0,40}\bon\s+(an?\s+)?(android\s+)?(emulator|device|phone)', re.I),
    # "device sdk_gphone64_x86_64 api 33 (emulator=1) | previous 1.0.8 | new 1.0.9 | installed over the
    # previous build with nothing removed, opened, and is the foreground window" - DATUM TV's UPGRADE PROOF.
    # A real measurement this rule refused until 2026-12-28, because "installed over the previous build" does
    # not put the device word after the verb. A matcher that refuses a true sentence is the same defect as a
    # green that cannot see, so this case is here with that block as its fixture.
    re.compile(r'\binstalled over the previous build\b', re.I),
]

# The phrase alone is not enough: "Speed was not measured" is a sub-metric, not a statement about these
# bytes. The sentence has to be about the build, the bytes, the APK or the device, or it does not count.
NOT_MEASURED = [
    re.compile(r'\b(no device gate|not measured|not installed|no emulator)\b[^\n]{0,140}\b(bytes|build|apk|device|emulator|install)', re.I),
    re.compile(r'\b(bytes|build|apk|device|emulator|install)[^\n]{0,140}\b(no device gate|not measured|not installed|no emulator)\b', re.I),
]


def classify(body):
    """Returns ('measured'|'not-measured'|'neither', the sentence that decided it).

    Order matters, and it is the order a reader would use. A sentence that says no device gate ran for THESE
    BYTES settles the question by itself, even if another line mentions installing something - that is the
    whole-build statement. After that, a device-install sentence is the stronger fact. Only then does a
    narrower "not measured" line count, because "Speed was not measured" is a sub-metric and not a statement
    about the build.
    """
    lines = [l for l in body.splitlines() if l.strip()]
    for line in lines:
        if re.search(r'\bno device gate\b', line, re.I):
            return 'not-measured', line.strip()[:200]
    for line in lines:
        if re.search(r'\b(not installed|no emulator|no device)\b', line, re.I):
            continue
        for rx in MEASURED:
            if not rx.search(line):
                continue
            # The upgrade-proof sentence only counts when the same line names the device it ran on.
            if rx.pattern.startswith('\\binstalled over') and not re.search(
                    r'\b(emulator|device|phone|sdk_gphone|api \d+)', line, re.I):
                continue
            return 'measured', line.strip()[:200]
    for line in lines:
        for rx in NOT_MEASURED:
            if rx.search(line):
                return 'not-measured', line.strip()[:200]
    return 'neither', ''


FIXTURES = {
    'installed-on-an-emulator': ('''\
Built and published.
installed: this run installed these bytes on an Android emulator and read versionName 1.0.20 back out of
the package before this publish uploaded them.
''', 'measured'),
    'read-off-a-phone-build': ('''\
What was measured, and how:
- Answer visible after the menu is opened: PASS, read off a real phone build in the emulator.
''', 'measured'),
    'says-plainly-not-measured': ('''\
No device gate run was recorded for these bytes.
''', 'not-measured'),
    'upgrade-proof-on-an-emulator': ('''\
DATUM TV 1.0.9. The shell is CORTEX's updater over this repository's bundled site.
UPGRADE PROOF: device sdk_gphone64_x86_64 api 33 (emulator=1) | previous com.datum.tv 1.0.8 (10008) | new 1.0.9 (versionCode 10009) | installed over the previous build with nothing removed, opened, and is the foreground window
''', 'measured'),
    'upgrade-claim-with-no-device': ('''\
installed over the previous build with nothing removed, opened, and is the foreground window
''', 'neither'),
    'installs-only-as-a-feature': ('''\
This build keeps REQUEST_INSTALL_PACKAGES and a live in-app updater: it asks the download router for the
newest Android build and installs it after checking its sha256.
''', 'neither'),
    'device-word-without-an-install': ('''\
What the gate measured on this build:
  rows passed: 24
  rows not applicable to this device: 10
''', 'neither'),
    'empty-body': ('', 'neither'),
}


def self_test():
    bad = 0
    for name, (body, want) in FIXTURES.items():
        got, sentence = classify(body)
        ok = got == want
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {got}, expected {want}")
        if not ok:
            bad += 1
            print(f'      decided by: {sentence!r}')
    if bad:
        print(f'self-test: FAILED on {bad} case(s)')
        return 1
    print('self-test: all cases behaved - a device sentence and a plain not-measured sentence both pass, '
          'and the two shapes that read like evidence without being it are refused')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if '--body' not in argv:
        print('usage: check-body-says-install.py --body FILE [--tag TAG] | --self-test')
        return 3
    path = argv[argv.index('--body') + 1]
    tag = argv[argv.index('--tag') + 1] if '--tag' in argv else 'this release'
    try:
        body = open(path, encoding='utf-8', errors='replace').read()
    except OSError as e:
        print(f'COULD-NOT-RUN: the body at {path} could not be read ({e}), so nothing is claimed about {tag}')
        return 3
    verdict, sentence = classify(body)
    if verdict == 'measured':
        print(f'PASS: {tag} says these bytes were installed, in its own words: {sentence}')
        return 0
    if verdict == 'not-measured':
        print(f'PASS: {tag} says plainly that it was not measured: {sentence}')
        return 0
    print(f'REFUSED: {tag} says neither that these bytes were installed on a device or emulator, nor that '
          f'they were not measured. A body that is silent about it reads as tested. Say which of the two is '
          f'true for these bytes - and do not write "installed" unless a device or emulator actually ran.')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
