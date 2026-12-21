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
import os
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

# The same two derivations, as a person reads them. A red has to name the formula that produced the
# number: at 1.10.0 both derivations give 20000, so the number alone cannot tell a LUCID reader which
# rule they are being held to, and printing the default at LUCID taught the wrong one. Whoever reads
# that red next will set the next build from the formula it named.
FORMULAS = {
    "minor100": "major*10000 + minor*100 + patch",
    "minor1000": "major*10000 + minor*1000 + patch",
}


def formula(scheme):
    """The derivation as text, for the scheme that actually produced the number."""
    if scheme not in FORMULAS:
        raise ValueError("unknown derivation %r: known ones are %s"
                         % (scheme, ", ".join(sorted(FORMULAS))))
    return FORMULAS[scheme]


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
    """The floor for one package, and whether that package was actually recorded.

    A package with no line is not a package with no floor: it is a package nobody has
    written down, and answering with the general floor is how EON shipped an APK that a
    phone holding the previous one would refuse - the general number belonged to a
    different product. So the third value is False and the caller fails closed."""
    if package in floors:
        return floors[package], "the floor recorded for %s" % package, True
    if general is not None:
        return general, "the general floor (no per-package line for %s)" % package, False
    return None, "no floor recorded for %s" % package, False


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
            "versionCode %d does not match versionName %s: %s derives to %d under %s"
            % (code, version, version, want, formula(scheme))
        )
    if code <= floor:
        problems.append(
            "versionCode %d does not rise above %d (%s); a phone with that release installed "
            "would refuse this APK" % (code, floor, floor_why)
        )
    return want, problems


def as_version_code(value, where):
    """A versionCode as a number, or a ValueError naming the file, the field and the value it could not read.

    read_apk used to hand back whatever the binary-manifest walk produced, and that walk prints every
    non-string attribute with str(), so a versionCode arrived as the string "20256". Every comparison
    downstream was then str against int. It surfaced on 2026-12-15 as a TypeError at
    published-versioncode.py's "if code > top:" - the IDENT 2.2.56 publish died on the type, not on the
    build, and the failure named neither the APK nor the field, so the run log had no subject.

    The type is decided here, once, where the path is known, so anything that is not a number says which
    file and which value instead of raising a traceback three frames later.
    """
    if value is None or isinstance(value, bool):
        raise ValueError("version code %r in %s is not an integer" % (value, where))
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        raise ValueError("version code %r in %s is not an integer" % (value, where))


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
            return (attrs.get("package"), as_version_code(attrs.get("versionCode"), path),
                    attrs.get("versionName"))
    raise ValueError("%s has no manifest element" % path)


def read_manifest(path):
    """package, versionCode and versionName out of a source AndroidManifest.xml, before any build.

    The same three facts --apk reads from the built APK, so the check that runs before the build is
    the same check rather than a second implementation that can disagree with it. This exists because
    on 11 Dec a manifest carrying versionCode 27 for versionName 1.0.27 passed the build, the read-back,
    the install and the device gate, and was refused only at the publish step: a one-second check at
    the top of the workflow would have cost nothing and saved the run.
    """
    import xml.etree.ElementTree as ET
    root = ET.parse(path).getroot()
    if root.tag != "manifest":
        raise ValueError("%s has no <manifest> element" % path)
    a = root.attrib
    ns = "{http://schemas.android.com/apk/res/android}"
    return a.get("package"), as_version_code(a.get(ns + "versionCode"), path), a.get(ns + "versionName")


def record(path, package, code, scheme=None):
    """Raise this package's floor. Never lowers it.

    scheme names the derivation this package numbers with, for a product whose line does not use the
    default. It is written on the line, because a first line that cannot carry one leaves the next reader
    measuring the package with a formula it never used - which is how LUCID's 20103 and FERRY's 1018 were
    read as divergences when both are exactly what their own derivation produces.
    """
    if scheme is not None and scheme not in SCHEMES:
        raise ValueError("unknown derivation %r: known ones are %s" % (scheme, ", ".join(sorted(SCHEMES))))
    floors, schemes, general = read_floors(path)
    prev = floors.get(package)
    if prev is not None and prev > code:
        return False          # never lowers: lowering re-opens the install trap
    if prev == code and (scheme is None or schemes.get(package) == scheme):
        return False
    if prev == code and schemes.get(package) is not None:
        return False          # never swaps the derivation on a line that already carries one
    floors[package] = code
    if scheme is not None:
        schemes[package] = scheme
    # A note written beside a package's number is part of the record: the line for app.sentrix carries
    # one saying that IDENT ships under that applicationId, and a rewrite that dropped it would leave the
    # next reader seeing two products in one line. Comments above the data survive a rewrite; so do the
    # ones beside it, from here on.
    notes = {}
    head = []
    body_started = False
    with open(path, encoding="utf-8") as f:
        for line in f:
            if not body_started and (line.lstrip().startswith("#") or not line.strip()):
                head.append(line.rstrip())
                continue
            body_started = True
            if "#" in line:
                data_part, note = line.split("#", 1)
                parts = data_part.split()
                if parts:
                    notes[parts[0]] = note.strip()
    body = ["%s %d%s%s" % (pk, c, (" " + schemes[pk]) if pk in schemes else "",
                           ("   # " + notes[pk]) if pk in notes else "")
            for pk, c in sorted(floors.items())]
    if general is not None:
        body.append("%d" % general)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(head + body) + "\n")
    return True


def detect_scheme(version, code, existing=None):
    """Which derivation this package's own pair proves, and the evidence as a line a person can read.

    The derivation is a property of the package, not a fleet default: LUCID reads 20103 from 1.10.103 and
    FERRY 1018 from 0.1.18, which only major*10000 + minor*1000 + patch produces. A product that already
    has a line keeps the derivation recorded there. Returns (scheme, why).
    """
    if existing:
        return existing, "%s, already recorded on this package's line" % existing
    matches = []
    for name in sorted(SCHEMES):
        try:
            if derive(version, name) == code:
                matches.append(name)
        except ValueError:
            pass
    if len(matches) == 1:
        return matches[0], "%s is the only derivation that produces %d from %s" % (matches[0], code, version)
    if len(matches) > 1:
        return "minor100", "%s all produce %d from %s, so the default is recorded" % (
            " and ".join(matches), code, version)
    return "minor100", "no derivation produces %d from %s, so this line records the floor only" % (code, version)


def require_path(path, what):
    """A path this check was told to read, checked before it is read.

    A missing APK or gradle file is the harness not producing the thing it is checking, and it used to
    surface as "FAIL: [Errno 2] No such file or directory", which reads as the product being wrong.
    It exits 3 and says HARNESS: instead, so a run log can tell the two apart.
    """
    if not path:
        print("HARNESS: %s has no path set at all - the harness was supposed to name one" % what)
        raise SystemExit(3)
    if not os.path.exists(path):
        print("HARNESS: %s is missing at %s - the harness did not produce it, so nothing was checked"
              % (what, path))
        raise SystemExit(3)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--apk", help="the APK whose own manifest is read: package, versionCode, versionName")
    ap.add_argument("--version", help="versionName the build must carry")
    ap.add_argument("--package", help="applicationId, when there is no --apk to read it from")
    ap.add_argument("--manifest", help="read package, versionName and versionCode from a source AndroidManifest.xml")
    ap.add_argument("--gradle", help="read versionName and versionCode from this build.gradle")
    ap.add_argument("--floor", default="tools/published-versioncode.txt",
                    help="file holding the last published versionCode, per package")
    ap.add_argument("--record", action="store_true",
                    help="after a pass, raise this package's floor to the code just verified")
    ap.add_argument("--scheme", choices=sorted(SCHEMES),
                    help="the derivation this package numbers with; written on its line when recording. "
                         "Omitted, it is read from the package's existing line, or from the pair itself")
    args = ap.parse_args(argv)
    for given, what in ((args.apk, "the APK to read"), (args.manifest, "the AndroidManifest.xml to read"),
                        (args.gradle, "the build.gradle to read")):
        if given:
            require_path(given, what)
    require_path(args.floor, "the floor file")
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
        elif args.manifest:
            package, code, version = read_manifest(args.manifest)
            if code is None or version is None or package is None:
                raise ValueError("%s does not carry package, versionCode and versionName" % args.manifest)
            code = int(code)
            print("manifest %s: %s versionName %s versionCode %d"
                  % (args.manifest, package, version, code))
        elif args.gradle:
            version, code, package = read_gradle(args.gradle)
            if package:
                print("build.gradle %s declares applicationId %s" % (args.gradle, package))
        elif args.version:
            version = args.version.strip()
            package = args.package
        else:
            ap.error("give --apk, --manifest, --gradle or --version")
        if package is None:
            # Without an APK there is no package to look a per-package floor up by. Only the general
            # floor can apply, and saying so is better than silently using somebody else's number.
            if general is None:
                raise ValueError("no --apk, so there is no package to look up a per-package floor for")
            floor, why = general, "the general floor"
            # No package, so no package's derivation applies either: the default is the only one there is.
            scheme = "minor100"
        else:
            floor, why, recorded = floor_for(floors, general, package)
            if not recorded:
                # Fail closed. The remedy is one line in the floor file, written by someone who looked
                # at the code the last published APK actually carries - not a fallback to a number that
                # belongs to another product, and not a skip that reads as a pass.
                print("FAIL: %s has no line in %s, so there is no recorded floor for it" % (package, args.floor))
                print("      Add '%s <code>' where <code> is the versionCode of the last APK this package "
                      "actually published (read it out of that APK with --apk and no floor line is why this "
                      "refuses), then re-run. A package nobody wrote down is not a package with no floor."
                      % package)
                if code is not None:
                    print("      This build carries %s versionCode %d; if it is the first of this package, "
                          "record that code as the floor deliberately." % (version, code))
                return 1
            scheme = scheme_for(schemes, package)
            if scheme != "minor100":
                print("derivation for %s: %s (%s)" % (package, scheme, formula(scheme)))
        if code is None:
            want = derive(version, scheme)
            print("derived from versionName %s: versionCode %d under %s" % (version, want, formula(scheme)))
            problems = []
            if want <= floor:
                problems.append("derived versionCode %d does not rise above %d (%s)" % (want, floor, why))
            code = want
        else:
            want, problems = check(version, code, floor, why, scheme)
    except (ValueError, OSError, KeyError) as e:
        print("FAIL: %s" % e)
        return 1

    for p in problems:
        print("FAIL: %s" % p)
    if problems:
        return 1
    print("PASS: %s -> versionCode %d, above %s (%d)" % (version, code, why, floor))
    if args.record and args.apk:
        if args.scheme:
            scheme, why = args.scheme, "named on the command line"
        else:
            scheme, why = detect_scheme(version, code, schemes.get(package))
        moved = record(args.floor, package, code, scheme)
        if moved:
            print("recorded %s %d %s in %s (derivation: %s)" % (package, code, scheme, args.floor, why))
        else:
            print("floor for %s is already at or above %d; nothing recorded (derivation: %s)"
                  % (package, code, why))
    return 0


def self_test():
    """Planted cases for the floor rule, including the one that shipped the EON gap."""
    import tempfile, os
    import contextlib
    import io
    bad = []
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "floors.txt")
        with open(f, "w", encoding="utf-8") as fh:
            fh.write("com.example.known 10000\n99999\n")
        floors, schemes, general = read_floors(f)
        if floor_for(floors, general, "com.example.known")[2] is not True:
            bad.append("a recorded package was not reported as recorded")
        if floor_for(floors, general, "com.example.unknown")[2] is not False:
            bad.append("an unrecorded package was reported as recorded")
        argv = ["--version", "1.2.1", "--package", "com.example.unknown", "--floor", f]
        if main(argv) != 1:
            bad.append("an unrecorded package did not fail closed")
        argv = ["--version", "1.2.1", "--package", "com.example.known", "--floor", f]
        if main(argv) != 0:
            bad.append("a recorded package above its floor did not pass")
        argv = ["--version", "1.0.0", "--package", "com.example.known", "--floor", f]
        if main(argv) != 1:
            bad.append("a code below the recorded floor did not fail")

        # The label on a red has to be the derivation that produced the number. 1.10.0 is the version
        # where the two agree on 20000, so the number cannot say which rule applies and only the label
        # can. Read the two shapes out of the same file, so neither can pass by being the default.
        import contextlib
        import io
        g = os.path.join(d, "schemes.txt")
        with open(g, "w", encoding="utf-8") as fh:
            fh.write("com.example.hundred 10000\ncom.example.thousand 10000 minor1000\n")
        for package, scheme in (("com.example.hundred", "minor100"),
                                ("com.example.thousand", "minor1000")):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main(["--version", "1.10.0", "--package", package, "--floor", g])
            out = buf.getvalue()
            other = "minor100" if scheme == "minor1000" else "minor1000"
            if rc != 0:
                bad.append("%s did not pass at 1.10.0" % package)
            if FORMULAS[scheme] not in out:
                bad.append("%s printed no formula for its own derivation" % package)
            if FORMULAS[other] in out:
                bad.append("%s printed the other derivation's formula" % package)
        # And the mismatch branch, which is the one that prints a red.
        want, problems = check("1.10.0", 999, 0, "a fixture floor", "minor1000")
        if not problems or FORMULAS["minor1000"] not in problems[0]:
            bad.append("the red on a mismatched code does not name the derivation that produced the number")
        if problems and FORMULAS["minor100"] in problems[0]:
            bad.append("the red on a mismatched code names the other derivation")
        # The pre-build path, in both directions, from a real manifest file: the number the name
        # derives to passes, and the hand-written one that cost a run on 11 Dec fails by name.
        m = os.path.join(d, "AndroidManifest.xml")
        head = ('<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android='
                '"http://schemas.android.com/apk/res/android" package="com.example.known" ')
        for code, want_rc in (("10027", 0), ("27", 1)):
            with open(m, "w", encoding="utf-8") as fh:
                fh.write(head + 'android:versionCode="%s" android:versionName="1.0.27">\n</manifest>\n' % code)
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main(["--manifest", m, "--floor", f])
            out = buf.getvalue()
            if rc != want_rc:
                bad.append("a manifest carrying versionCode %s for 1.0.27 exited %d, wanted %d"
                           % (code, rc, want_rc))
            if want_rc == 1 and "10027" not in out:
                bad.append("the red on a hand-written code does not name the number the name derives to")
        # A product's first recorded line has to be able to name its derivation, and the derivation has
        # to come from the package's own pair rather than from an assumption about who uses which formula.
        r = os.path.join(d, "recorded.txt")
        with open(r, "w", encoding="utf-8") as fh:
            fh.write("# planted\ncom.example.known 10000\n")
        if detect_scheme("1.10.103", 20103)[0] != "minor1000":
            bad.append("a minor1000 pair was not detected from its own numbers")
        if detect_scheme("1.0.27", 10027)[0] != "minor100":
            bad.append("a default pair was not detected from its own numbers")
        if "floor only" not in detect_scheme("0.8.57", 69)[1]:
            bad.append("a code no derivation produces did not say the line records the floor only")
        if not record(r, "com.example.thousand", 20103, "minor1000"):
            bad.append("a first line could not be recorded with its derivation")
        rf, rs, _rg = read_floors(r)
        if rs.get("com.example.thousand") != "minor1000" or rf.get("com.example.thousand") != 20103:
            bad.append("the recorded first line did not keep its derivation")
        if record(r, "com.example.known", 999, "minor100"):
            bad.append("a record lowered a floor")
        n = os.path.join(d, "noted.txt")
        with open(n, "w", encoding="utf-8") as fh:
            fh.write("# planted\ncom.example.noted 10000   # one app, one series\n")
        record(n, "com.example.second", 500, "minor100")
        if "one app, one series" not in open(n, encoding="utf-8").read():
            bad.append("a record dropped the note written beside a package's number")
        if record(r, "com.example.thousand", 20103, "minor100"):
            bad.append("a record silently changed the derivation on an existing line")
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(["--version", "1.10.104", "--package", "com.example.thousand", "--floor", r])
        # 1.10.104 is 20104 under minor1000 and 10104 under the default, so only the recorded
        # derivation lets this release pass above the 20103 floor.
        if rc != 0:
            bad.append("a package recorded with a derivation was not measured with it afterwards")

    if bad:
        print("SELF-TEST FAILED")
        for b in bad:
            print("  " + b)
        return 1
    print("self-test: 22 cases, 0 failed (unrecorded package fails closed, a red names the derivation "
          "that produced the number, the pre-build manifest path fails a hand-written code, a first "
          "recorded line carries the derivation its own pair proves, a record never lowers a floor, and a "
          "note beside a number survives a rewrite)")
    return 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(main())
