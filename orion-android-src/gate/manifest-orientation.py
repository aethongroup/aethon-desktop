#!/usr/bin/env python3
"""What orientation does the built APK's own activity declare, and can it ever be portrait?

Why this exists. The portrait row asks the app for a phone-sized screen held upright at 360x800 and
390x844. On 12 December that row died nine seconds after the size override with "Failed to find
ColorBuffer" in the emulator's log and nothing from the row, and the first reading of that was a broken
renderer. It was not: the activity declares android:screenOrientation="sensorLandscape" (commit
72a71fcd3), so at a 360x800 display the app turns the screen itself and lays the page out at 800x360.
No instrument can produce the layout that row is about while the build locks the activity sideways, and
a row that says NOT MEASURED forever leaves the reader unable to tell a device that would not turn from
a build that will not turn.

So the row reads the declaration out of the built manifest with the SDK's own aapt2 - the same read
insets.sh already does for the landscape requirement, in one tool rather than a second copy of the
parse - and can say which of the two it is.

Three endings, the same three the gate uses:
  0  the declaration was read; one line on stdout: "<value> <name> <verdict>", where verdict is
     landscape-forced (the activity cannot be portrait at any size), portrait-forced, or allows-portrait
  3  COULD-NOT-RUN - aapt2 is missing, the APK cannot be read, or the manifest carries no
     screenOrientation attribute, so whether the app refuses a portrait screen was not measured

Usage:
  manifest-orientation.py --apk ORION-Android-0.5.2-release.apk
  manifest-orientation.py --self-test
"""
import argparse
import glob
import os
import re
import subprocess
import sys

# Android's ActivityInfo.SCREEN_ORIENTATION_* values, by the number aapt2 prints. The three verdicts
# below are about one question only: can this activity be portrait at all? A value that allows portrait
# is not a promise that it will be, which is why a landscape reading on such a build stays NOT MEASURED
# (the display may still be turning) and is never a pass.
ORIENTATIONS = {
    0: ('landscape', 'landscape-forced'),
    1: ('portrait', 'portrait-forced'),
    2: ('user', 'allows-portrait'),
    3: ('behind', 'allows-portrait'),
    4: ('sensor', 'allows-portrait'),
    5: ('unspecified', 'allows-portrait'),
    6: ('sensorLandscape', 'landscape-forced'),
    7: ('sensorPortrait', 'portrait-forced'),
    8: ('reverseLandscape', 'landscape-forced'),
    9: ('reversePortrait', 'portrait-forced'),
    10: ('fullSensor', 'allows-portrait'),
    11: ('userLandscape', 'landscape-forced'),
    12: ('userPortrait', 'portrait-forced'),
    13: ('fullUser', 'allows-portrait'),
    14: ('locked', 'allows-portrait'),
}

# aapt2 prints the attribute as:  A: http://schemas.android.com/apk/res/android:screenOrientation(0x0101001e)=0x6
# The resource id in the brackets is not the value, so the value is read after the last '=' on the line.
ATTRIBUTE = re.compile(r'screenOrientation(?:\(0x[0-9a-fA-F]+\))?\s*=\s*(0x[0-9a-fA-F]+|\d+)')


def parse_dump(text):
    """The declared orientation as an int, or None when the dump carries no screenOrientation.

    None is not a value, and it is not a failure either: an activity that declares nothing follows the
    device, which allows portrait. Which of the two it is depends on whether a manifest was read at all,
    so the caller checks that separately - a dump that is not a manifest is COULD-NOT-RUN, a manifest
    without the attribute is a measured absence."""
    if not text:
        return None
    m = ATTRIBUTE.search(text)
    if not m:
        return None
    raw = m.group(1)
    try:
        return int(raw, 16) if raw.lower().startswith('0x') else int(raw)
    except ValueError:
        return None


# aapt2 prints "E: manifest (line=2)" as the root of a dump it read. Without that line the text is not a
# manifest dump at all - an error, an empty read, a path that resolved to something else - and a manifest
# without the attribute is a different fact: it declares nothing, so it follows the device.
IS_MANIFEST = re.compile(r'^\s*E: manifest\b', re.M)


def verdict_from_dump(text):
    """(exit_code, message) from aapt2's dump. The one place the three endings are decided, so the
    self-test drives exactly what the run drives."""
    if not text or not IS_MANIFEST.search(text):
        return 3, ("COULD-NOT-RUN: what arrived is not an AndroidManifest dump, so the built manifest's "
                   "orientation was not read")
    value = parse_dump(text)
    if value is None:
        return 0, "absent (no screenOrientation attribute) allows-portrait"
    name, verdict = classify(value)
    if name is None:
        return 3, (f"COULD-NOT-RUN: the built manifest declares screenOrientation=0x{value:x}, which is not a "
                   f"value this tool can name, so what it allows was not measured")
    return 0, f"0x{value:x} {name} {verdict}"


def classify(value):
    """(name, verdict) for a declared orientation value, or (None, None) for one this tool does not know.

    An unknown value is not treated as 'allows portrait': a value nobody here can name is a value whose
    meaning was not measured, and the caller says COULD-NOT-RUN rather than guessing in either direction."""
    return ORIENTATIONS.get(value, (None, None))


def aapt2_path():
    for env in ('ANDROID_HOME', 'ANDROID_SDK_ROOT'):
        root = os.environ.get(env)
        if not root:
            continue
        hits = sorted(glob.glob(os.path.join(root, 'build-tools', '*', 'aapt2')))
        if hits:
            return hits[-1]
    return None


def read_apk(apk):
    """(exit_code, message) for the production path: the aapt2 dump of the built APK, parsed by the two
    functions above. The self-test drives the same two functions, so a case cannot pass while the run
    takes a different road."""
    aapt2 = aapt2_path()
    if not aapt2:
        return 3, ("COULD-NOT-RUN: no aapt2 under ANDROID_HOME/ANDROID_SDK_ROOT build-tools, so the built "
                   "manifest's orientation was not read")
    if not apk or not os.path.isfile(apk):
        return 3, f"COULD-NOT-RUN: there is no APK at {apk or '(no path given)'}, so nothing was read"
    try:
        dump = subprocess.run([aapt2, 'dump', 'xmltree', '--file', 'AndroidManifest.xml', apk],
                              capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.SubprocessError) as e:
        return 3, f"COULD-NOT-RUN: aapt2 could not read {apk} ({e.__class__.__name__}), so nothing was read"
    if dump.returncode != 0:
        return 3, (f"COULD-NOT-RUN: aapt2 exited {dump.returncode} reading {apk}, so nothing was read: "
                   f"{(dump.stderr or dump.stdout or '').strip().splitlines()[:1]}")
    value = parse_dump(dump.stdout)
    code, msg = verdict_from_dump(dump.stdout)
    return code, msg


def self_test():
    """Every case drives verdict_from_dump, the function read_apk calls, so a case cannot pass while the
    run takes a different road."""
    bad = 0
    # The shape aapt2 prints, wrapped as the dump wraps it.
    def dump(v):
        return ("E: manifest (line=2)\n"
                "  E: application (line=14)\n"
                "    E: activity (line=21)\n"
                "      A: http://schemas.android.com/apk/res/android:name(0x01010003)=\".MainActivity\"\n"
                "      A: http://schemas.android.com/apk/res/android:screenOrientation"
                f"(0x0101001e)=0x{v:x}\n"
                "      A: http://schemas.android.com/apk/res/android:theme(0x01010000)=@0x7f0e0000\n")

    cases = [
        # (label, dump text, want code, text the message must carry)
        ("the ORION build before dc7f143ee (sensorLandscape)", dump(6), 0, 'sensorLandscape landscape-forced'),
        ("plain landscape", dump(0), 0, 'landscape landscape-forced'),
        ("reverse landscape", dump(8), 0, 'reverseLandscape landscape-forced'),
        ("user landscape", dump(11), 0, 'userLandscape landscape-forced'),
        ("portrait", dump(1), 0, 'portrait portrait-forced'),
        ("sensor, which may be either", dump(4), 0, 'sensor allows-portrait'),
        ("fullSensor", dump(10), 0, 'fullSensor allows-portrait'),
        ("unspecified", dump(5), 0, 'unspecified allows-portrait'),
        ("decimal rather than hex", dump(6).replace('=0x6', '=6'), 0, 'sensorLandscape landscape-forced'),
        # dc7f143ee removed the attribute: a measured absence, which follows the device and allows portrait.
        ("no attribute at all (the build after dc7f143ee)",
         "E: manifest (line=2)\n  E: application (line=14)\n    E: activity (line=21)\n",
         0, 'absent'),
        ("a value nobody here can name", dump(0x10), 3, 'not a value this tool can name'),
        ("a resource id that is not a value", dump(6).replace('=0x6', '=@0x7f'), 0, 'absent'),
        ("empty read", "", 3, 'not an AndroidManifest dump'),
        ("an error message instead of a dump", "ERROR: dump failed because the APK is not readable\n", 3,
         'not an AndroidManifest dump'),
    ]
    for label, text, want_code, must in cases:
        code, msg = verdict_from_dump(text)
        if code != want_code:
            print(f"FAIL self-test/{label}: returned {code}, expected {want_code} ({msg})")
            bad = 1
        elif must not in msg:
            print(f"FAIL self-test/{label}: the message does not name {must!r} ({msg})")
            bad = 1
        elif code == 3 and not msg.startswith('COULD-NOT-RUN'):
            print(f"FAIL self-test/{label}: exited 3 without saying COULD-NOT-RUN ({msg})")
            bad = 1
        else:
            print(f"PASS self-test/{label} -> {code} {msg}")

    # An unknown number is not a pass in either direction: it must be unnamed so the caller refuses.
    for value in (99, 0x10, 0x20):
        name, verdict = classify(value)
        if name is not None or verdict is not None:
            print(f"FAIL self-test/value {value}: classified as {name!r}/{verdict!r}; an unknown value must "
                  f"stay unnamed so the caller says COULD-NOT-RUN")
            bad = 1
        else:
            print(f"PASS self-test/value {value} is unnamed -> the caller refuses")
    if bad:
        return 1
    print("manifest-orientation self-test: the declared orientation is read from the dump aapt2 prints, a "
          "landscape lock, a portrait lock and an allowing declaration are told apart, an absent attribute "
          "is a measured absence that follows the device, and a dump that is not a manifest, or a value "
          "nobody can name, is never a pass")
    return 0


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('--apk', default='')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if not a.apk:
        print("COULD-NOT-RUN: --apk is required, so the built manifest's orientation was not read")
        return 3
    code, msg = read_apk(a.apk)
    print(msg)
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
