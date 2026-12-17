#!/usr/bin/env python3
"""Refuse the inputs a build must not accept, before the build touches the disk.

Why this exists: build.sh deletes its output directory (`rm -rf "$OUT"`) and signs with
whatever keystore it is handed. Both are right when the caller is right, and both are
unrecoverable when the caller is a script with an empty variable or a person typing a path
they did not read. `build.sh app "$HOME"` would have deleted a home directory, and
`build.sh app /` a filesystem. A keystore inside the source tree is a keystore that gets
committed. None of that is a mistake the build can undo afterwards, so it is checked here.

Usage:
  build-inputs.py check --out DIR --src DIR [--app DIR] [--aar DIR] [--ks FILE]

Exit 0 = the inputs are safe to use, and every accepted input is printed with OK.
Exit 1 = REFUSED: <reason>, printed once, naming the input.
"""
import argparse
import os
import sys

HOME_DIRS = ("/root", "/home", "/Users", "/usr", "/etc", "/var", "/bin", "/sbin", "/boot", "/dev", "/proc", "/sys")


def abspath(p):
    return os.path.abspath(p)


def real(p):
    """The path with symlinks resolved as far as it exists, so /tmp/link-to-home is caught."""
    p = abspath(p)
    if os.path.exists(p):
        return os.path.realpath(p)
    parent, name = os.path.split(p)
    if parent and os.path.exists(parent):
        return os.path.join(os.path.realpath(parent), name)
    return p


def inside(child, parent):
    child, parent = real(child), real(parent)
    return child == parent or child.startswith(parent.rstrip("/") + "/")


def ancestors(p):
    p = real(p)
    out = []
    while True:
        out.append(p)
        parent = os.path.dirname(p)
        if parent == p:
            break
        p = parent
    return out


def has_git(d):
    return os.path.isdir(os.path.join(d, ".git"))


def check_out(out, src):
    """The output directory is deleted and recreated, so what it may be is narrow."""
    if not out or not out.strip():
        return "OUT is empty: state the directory this build may write and delete"
    o = real(out)
    if not os.path.isabs(abspath(out)):
        return "OUT '%s' is not an absolute path: a relative OUT is deleted relative to whatever directory the build happened to run in" % out
    parts = [x for x in o.split("/") if x]
    if o == "/" or len(parts) < 2:
        return "OUT '%s' is a filesystem root or a top-level directory: this build deletes OUT and will not delete %s" % (o, o)
    if o in [real(h) for h in HOME_DIRS]:
        return "OUT '%s' is a system directory: this build deletes OUT" % o
    home = real(os.path.expanduser("~"))
    if o == home:
        return "OUT '%s' is a home directory: this build deletes OUT" % o
    if os.path.dirname(o) == real("/home") or os.path.dirname(o) == real("/Users"):
        return "OUT '%s' is a home directory: this build deletes OUT" % o
    s = real(src)
    if o == s:
        return "OUT '%s' is the source tree itself: this build deletes OUT" % o
    if inside(s, o):
        return "OUT '%s' contains the source tree: this build deletes OUT" % o
    # The default is $SRC/out, and it is the only place inside the tree a build may write.
    if inside(o, s) and o != os.path.join(s, "out"):
        return "OUT '%s' is inside the source tree but is not %s/out" % (o, s)
    for a in ancestors(o):
        if has_git(a) and not (a == s and o == os.path.join(s, "out")):
            return "OUT '%s' sits inside the git repository at %s: deleting it would delete tracked work" % (o, a)
    if os.path.exists(o) and not os.path.isdir(o):
        return "OUT '%s' exists and is not a directory" % o
    if os.path.isdir(o):
        entries = [e for e in os.listdir(o) if e != ".stash-out"]
        if entries and not os.path.exists(os.path.join(o, ".stash-out")):
            return ("OUT '%s' is not empty and carries no .stash-out marker, so this build did not make it: "
                    "refusing to delete a directory of unknown contents (%d entries). Remove it, or pass a fresh path." % (o, len(entries)))
    return None


def check_ks(ks, src, out):
    if not ks:
        return "KS is empty"
    if not os.path.isfile(ks):
        return "no keystore at %s" % ks
    if inside(ks, src):
        return ("keystore %s is inside the source tree %s: a keystore in the tree is a keystore that gets "
                "committed and published" % (ks, src))
    if inside(ks, out):
        return "keystore %s is inside the output directory %s, which this build deletes" % (ks, out)
    if not os.access(ks, os.R_OK):
        return "keystore %s is not readable" % ks
    return None


def check_app(app):
    need = ["AndroidManifest.xml", "src", "res", "assets"]
    if not os.path.isdir(app):
        return "no app at %s" % app
    for n in need:
        if not os.path.exists(os.path.join(app, n)):
            return "the app at %s has no %s" % (app, n)
    return None


def check_aar(aar):
    if not os.path.isdir(aar):
        return "no engine jars at %s" % aar
    if not os.path.isfile(os.path.join(aar, "lib", "classes.jar")):
        return "the engine directory %s has no lib/classes.jar" % aar
    jni = os.path.join(aar, "ffm", "jni")
    if not os.path.isdir(jni) or not os.listdir(jni):
        return "the engine directory %s has no ffm/jni/<abi> libraries" % aar
    return None


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["check"])
    ap.add_argument("--out", required=True)
    ap.add_argument("--src", required=True)
    ap.add_argument("--app")
    ap.add_argument("--aar")
    ap.add_argument("--ks")
    a = ap.parse_args(argv)

    checks = [("OUT", check_out(a.out, a.src))]
    if a.app:
        checks.append(("APP", check_app(a.app)))
    if a.aar:
        checks.append(("AAR", check_aar(a.aar)))
    if a.ks is not None:
        checks.append(("KS", check_ks(a.ks, a.src, a.out)))

    refused = [(n, r) for n, r in checks if r]
    if refused:
        for n, r in refused:
            print("REFUSED %s: %s" % (n, r))
        return 1
    print("OK OUT %s" % real(a.out))
    if a.app:
        print("OK APP %s" % real(a.app))
    if a.aar:
        print("OK AAR %s" % real(a.aar))
    if a.ks:
        print("OK KS %s (outside the source tree and the output directory)" % real(a.ks))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
