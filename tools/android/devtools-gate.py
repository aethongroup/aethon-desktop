#!/usr/bin/env python3
"""Refuse a release APK that can open the WebView devtools socket.

WHY A DEX AND NOT A COMMENT. MainActivity is exported, so any app on the phone can start it with
`--ez webdebug true`. The extra is honoured only behind BuildConfig.HARNESS, which is false in every
ordinary build and true only in the `harness` build type. That is a compiled constant, so javac folds
`if (false && ...)` and the branch goes with it, and the extra's own name is not in the shipped dex.
This tool reads the dex and checks that. A claim in a comment is not a check; a string that is not in
the artifact is.

THE TWO DIRECTIONS, because both are failures worth catching:
  --release   the extra's name must be ABSENT. If it is present, this artifact can open a socket that
              hands the page, and the session token in it, to anything else installed on the phone.
  --harness   the extra's name must be PRESENT. If it is absent the harness artifact cannot open the
              socket either, and a gate that installs it measures nothing while reporting that it ran.

IT IS PROVED BY DISAGREEING. The published release APK, which was built before this gate existed,
fails --release and passes --harness; a package with a dex that carries neither string passes
--release and fails --harness. If a change to the flag left both directions agreeing, this tool would
be reading nothing.

USAGE
  python3 tools/android/devtools-gate.py --release app-release.apk
  python3 tools/android/devtools-gate.py --harness app-harness.apk
  python3 tools/android/devtools-gate.py --release app-release.apk --json

EXIT
  0  the artifact is what its mode requires
  1  it is not: the last line says which string was found or missing
  3  could not run: no file, no dex inside it, or an unreadable zip
"""

import argparse
import json
import sys
import zipfile

NEEDLES = (b"webdebug", b"setWebContentsDebuggingEnabled")
COULD_NOT_RUN = "COULD-NOT-RUN"


def say(line):
    try:
        print(line)
        sys.stdout.flush()
    except BrokenPipeError:
        pass


def scan(path):
    """Every classes*.dex in the package, and how many times each needle appears."""
    with zipfile.ZipFile(path) as z:
        dexes = [n for n in z.namelist() if n.endswith(".dex")]
        if not dexes:
            return None, None
        found = {}
        for n in dexes:
            blob = z.read(n)
            for needle in NEEDLES:
                c = blob.count(needle)
                if c:
                    found.setdefault(needle.decode(), 0)
                    found[needle.decode()] += c
        return dexes, found


def main(argv):
    ap = argparse.ArgumentParser(add_help=True)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--release", metavar="APK")
    mode.add_argument("--harness", metavar="APK")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)

    path = a.release or a.harness
    want = "absent" if a.release else "present"
    label = "release" if a.release else "harness"

    try:
        dexes, found = scan(path)
    except FileNotFoundError:
        say("%s: no file at %s" % (COULD_NOT_RUN, path))
        return 3
    except zipfile.BadZipFile:
        say("%s: %s is not a zip, so it is not an APK" % (COULD_NOT_RUN, path))
        return 3
    if dexes is None:
        say("%s: %s carries no classes.dex, so there is nothing to read" % (COULD_NOT_RUN, path))
        return 3

    present = sorted(found)
    ok = (not present) if want == "absent" else bool(present)

    if a.json:
        print(json.dumps({"ok": ok, "mode": label, "apk": path, "dex": dexes,
                          "found": found, "wanted": want}, ensure_ascii=False))
    elif ok and want == "absent":
        say("DEVTOOLS: clean - %s carries neither 'webdebug' nor 'setWebContentsDebuggingEnabled' in %d dex file(s), "
            "so no launch can open the socket." % (path, len(dexes)))
    elif ok:
        say("DEVTOOLS: harness - %s carries %s, so --ez webdebug true opens the socket and page-eval can attach."
            % (path, ", ".join("%s x%d" % (k, v) for k, v in sorted(found.items()))))
    elif want == "absent":
        say("DEVTOOLS: FAIL - %s is a release artifact that still carries %s. The extra is honoured behind a "
            "constant that is false, so the branch should have been folded away; while it is here, an installed "
            "app can start this activity with the extra and attach to the page."
            % (path, ", ".join("%s x%d" % (k, v) for k, v in sorted(found.items()))))
    else:
        say("DEVTOOLS: FAIL - %s is meant to be the harness artifact and carries neither string, so it cannot "
            "open the socket either. A gate that installs this measures nothing." % path)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
