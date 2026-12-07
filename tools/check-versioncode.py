#!/usr/bin/env python3
"""Refuse an Android versionCode that a phone would reject.

Two faults this catches, both of which reach a phone as "App not installed":

  * a code that does not match its versionName. 1.12.7 is 11207 - major*10000
    + minor*100 + patch - not 1127, which is smaller than 1.11.9's 11109 and
    so cannot install over an app that is already on the device.
  * a code that does not rise above the last published one, whatever the
    versionName says. The floor is the code of the release that actually went
    out (tools/published-versioncode.txt), not the code we meant to publish.

Usage:
  check-versioncode.py --version 1.12.7 --code 11207
  check-versioncode.py --gradle eon-android-src/android/app/build.gradle
  check-versioncode.py --gradle FILE --floor OTHER --version V --code C

Exit 0 when both hold, 1 with the reason when either fails.
"""
import argparse
import re
import sys


def derive(version):
    """major*10000 + minor*100 + patch for an x.y.z versionName."""
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", version.strip())
    if not m:
        raise ValueError(
            "versionName %r is not major.minor.patch, so no versionCode can be derived from it"
            % version
        )
    major, minor, patch = (int(g) for g in m.groups())
    return major * 10000 + minor * 100 + patch


def read_floor(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.split("#", 1)[0].strip()
            if line:
                if not line.isdigit():
                    raise ValueError("%s does not hold a versionCode: %r" % (path, line))
                return int(line)
    raise ValueError("%s is empty; it must hold the last published versionCode" % path)


def read_gradle(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    code = re.search(r"versionCode\s+(\d+)", text)
    name = re.search(r'versionName\s+"([^"]+)"', text)
    if not code or not name:
        raise ValueError("%s does not carry both versionCode and versionName" % path)
    return name.group(1), int(code.group(1))


def check(version, code, floor):
    want = derive(version)
    problems = []
    if code != want:
        problems.append(
            "versionCode %d does not match versionName %s: %s derives to %d "
            "(major*10000 + minor*100 + patch)" % (code, version, version, want)
        )
    if code <= floor:
        problems.append(
            "versionCode %d does not rise above the last published code %d; "
            "a phone with that release installed would refuse this APK" % (code, floor)
        )
    return want, problems


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--version", help="versionName the APK must carry")
    ap.add_argument("--code", help="versionCode the APK must carry")
    ap.add_argument("--gradle", help="read versionName and versionCode from this build.gradle")
    ap.add_argument("--floor", default="tools/published-versioncode.txt",
                    help="file holding the last published versionCode")
    args = ap.parse_args(argv)

    try:
        floor = read_floor(args.floor)
        if args.gradle:
            version, code = read_gradle(args.gradle)
        else:
            if not args.version or not args.code:
                ap.error("give --version and --code, or --gradle")
            version, code = args.version.strip(), int(args.code.strip())
        want, problems = check(version, code, floor)
    except (ValueError, OSError) as e:
        print("FAIL: %s" % e)
        return 1

    for p in problems:
        print("FAIL: %s" % p)
    if problems:
        return 1
    print("PASS: %s -> versionCode %d, above the published floor %d" % (version, code, floor))
    return 0


if __name__ == "__main__":
    sys.exit(main())
