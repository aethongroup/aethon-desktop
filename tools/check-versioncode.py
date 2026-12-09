#!/usr/bin/env python3
"""Refuse an Android versionCode that a phone would reject.

Two faults this catches, both of which reach a phone as "App not installed":

  * a code that does not match its versionName. 1.12.7 is 11207 - major*10000
    + minor*100 + patch - not 1127, which is smaller than 1.11.9's 11109 and
    so cannot install over an app that is already on the device.
  * a code that does not rise above the last published one, whatever the
    versionName says. The floor is the code of the release that actually went
    out (tools/published-versioncode.txt), not the code we meant to publish.

A versionCode is never an input. It is derived from the versionName, and the
APK has to carry the number the name derives to. The floor is per PACKAGE, not
one number for the whole repository: Al-Mahdi shipped 1.0.18 as 10018 and then
1.0.19 as 1019, and a single global floor would have called that build fine
while every phone holding 1.0.18 refused it with "App not installed".

Usage:
  check-versioncode.py --apk app.apk
  check-versioncode.py --apk app.apk --record
  check-versioncode.py --version 1.12.7
  check-versioncode.py --gradle eon-android-src/android/app/build.gradle
  check-versioncode.py --floor OTHER --apk app.apk

Exit 0 when it holds, 1 with the reason when it does not.
"""
import argparse
import re
import sys


SCHEMES = {
    # major*10000 + minor*100 + patch. The default, and what most products ship.
    "minor100": lambda a, b, c: a * 10000 + b * 100 + c,
    # major*10000 + minor*1000 + patch. LUCID has shipped its whole line this way: 1.9.83 was 19083
    # and 1.9.95 is 19095. Under the default formula 1.9.95 derives to 10995, which is 8100 BELOW
    # LUCID's own floor, so the rule as written would have made LUCID unpublishable for ever. Its
    # numbering is recorded here instead of its floor being lowered, which would re-open the install
    # trap for every phone on 1.9.95.
    "minor1000": lambda a, b, c: a * 10000 + b * 1000 + c,
}


def derive(version, scheme="minor100"):
    """The versionCode a versionName derives to, under this package's scheme."""
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", version.strip())
    if not m:
        raise ValueError(
            "versionName %r is not major.minor.patch, so no versionCode can be derived from it"
            % version
        )
    if scheme not in SCHEMES:
        raise ValueError("unknown derivation %r: known ones are %s" % (scheme, ", ".join(sorted(SCHEMES))))
    major, minor, patch = (int(g) for g in m.groups())
    return SCHEMES[scheme](major, minor, patch)


def read_floors(path):
    """The floor file: one 'package code' per line, plus an optional bare number
    that applies to any package without its own line."""
    floors, schemes, general = {}, {}, None
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.split("#", 1)[0].strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) == 1 and parts[0].isdigit():
                general = int(parts[0])
            elif len(parts) == 2 and parts[1].isdigit():
                floors[parts[0]] = int(parts[1])
            elif len(parts) == 3 and parts[1].isdigit() and parts[2] in SCHEMES:
                floors[parts[0]] = int(parts[1])
                schemes[parts[0]] = parts[2]
            else:
                raise ValueError("%s line %r is neither 'package code' nor a bare code" % (path, line))
    if general is None and not floors:
        raise ValueError("%s is empty; it must hold the last published versionCode per package" % path)
    return floors, schemes, general


def scheme_for(schemes, package):
    return schemes.get(package, "minor100")


def floor_for(floors, general, package):
    if package in floors:
        return floors[package], "the floor recorded for %s" % package
    if general is not None:
        return general, "the general floor (no per-package line for %s)" % package
    raise ValueError("no floor for %s and no general floor, so this cannot say whether the code rises" % package)


def read_gradle(path):
    """versionName, versionCode and (when it is there) the applicationId."""
    with open(path, encoding="utf-8") as f:
        text = f.read()
    code = re.search(r"versionCode\s+(\d+)", text)
    name = re.search(r'versionName\s+"([^"]+)"', text)
    app_id = re.search(r'applicationId\s+"([^"]+)"', text)
    if not code or not name:
        raise ValueError("%s does not carry both versionCode and versionName" % path)
    return name.group(1), int(code.group(1)), (app_id.group(1) if app_id else None)


def check(version, code, floor, floor_why="the recorded floor", scheme="minor100"):
    want = derive(version, scheme)
    problems = []
    if code != want:
        problems.append(
            "versionCode %d does not match versionName %s: %s derives to %d "
            "(major*10000 + minor*100 + patch)" % (code, version, version, want)
        )
    if code <= floor:
        problems.append(
            "versionCode %d does not rise above %d (%s); a phone with that release installed "
            "would refuse this APK" % (code, floor, floor_why)
        )
    return want, problems


def read_apk(path):
    """package, versionCode and versionName out of the APK's own manifest."""
    import importlib.util
    import os
    import zipfile
    here = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location(
        "perm_audit", os.path.join(here, "release", "perm-audit.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    with zipfile.ZipFile(path) as z:
        data = z.read("AndroidManifest.xml")
    for name, attrs in mod.axml(data):
        if name == "manifest":
            return attrs.get("package"), attrs.get("versionCode"), attrs.get("versionName")
    raise ValueError("%s has no manifest element" % path)


def record(path, package, code):
    """Raise this package's floor. Never lowers it."""
    floors, schemes, general = read_floors(path)
    if floors.get(package, 0) >= code:
        return False
    floors[package] = code
    head = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.lstrip().startswith("#") or not line.strip():
                head.append(line.rstrip())
            else:
                break
    body = ["%s %d%s" % (pk, c, (" " + schemes[pk]) if pk in schemes else "")
            for pk, c in sorted(floors.items())]
    if general is not None:
        body.append("%d" % general)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(head + body) + "\n")
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--apk", help="the APK whose own manifest is read: package, versionCode, versionName")
    ap.add_argument("--version", help="versionName the build must carry")
    ap.add_argument("--package", help="applicationId, when there is no --apk to read it from")
    ap.add_argument("--gradle", help="read versionName and versionCode from this build.gradle")
    ap.add_argument("--floor", default="tools/published-versioncode.txt",
                    help="file holding the last published versionCode, per package")
    ap.add_argument("--record", action="store_true",
                    help="after a pass, raise this package's floor to the code just verified")
    args = ap.parse_args(argv)
    # There is deliberately no --code. A code typed into a workflow is a code nobody derived, and the
    # one that broke Al-Mahdi's installs was typed.

    try:
        floors, schemes, general = read_floors(args.floor)
        package = None
        code = None
        if args.apk:
            package, code, version = read_apk(args.apk)
            if code is None or version is None or package is None:
                raise ValueError("%s does not carry package, versionCode and versionName" % args.apk)
            code = int(code)
            print("APK %s: %s versionName %s versionCode %d" % (args.apk, package, version, code))
        elif args.gradle:
            version, code, package = read_gradle(args.gradle)
            if package:
                print("build.gradle %s declares applicationId %s" % (args.gradle, package))
        elif args.version:
            version = args.version.strip()
            package = args.package
        else:
            ap.error("give --apk, --gradle or --version")
        if package is None:
            # Without an APK there is no package to look a per-package floor up by. Only the general
            # floor can apply, and saying so is better than silently using somebody else's number.
            if general is None:
                raise ValueError("no --apk, so there is no package to look up a per-package floor for")
            floor, why = general, "the general floor"
        else:
            floor, why = floor_for(floors, general, package)
            scheme = scheme_for(schemes, package)
            if scheme != "minor100":
                print("derivation for %s: %s" % (package, scheme))
        if code is None:
            want = derive(version, scheme_for(schemes, package) if package else "minor100")
            print("derived from versionName %s: versionCode %d" % (version, want))
            problems = []
            if want <= floor:
                problems.append("derived versionCode %d does not rise above %d (%s)" % (want, floor, why))
            code = want
        else:
            want, problems = check(version, code, floor, why, scheme_for(schemes, package) if package else "minor100")
    except (ValueError, OSError, KeyError) as e:
        print("FAIL: %s" % e)
        return 1

    for p in problems:
        print("FAIL: %s" % p)
    if problems:
        return 1
    print("PASS: %s -> versionCode %d, above %s (%d)" % (version, code, why, floor))
    if args.record and args.apk:
        moved = record(args.floor, package, code)
        print(("floor raised to %d for %s in %s" % (code, package, args.floor)) if moved
              else ("floor for %s already at or above %d" % (package, code)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
