#!/usr/bin/env python3
"""Proves tools/release-checks.py refuses the things it exists to refuse.

A check that has only ever been run against a good tree is a check nobody knows the meaning of.
Each case below takes a copy of the real manifest and the real build script, breaks exactly one
thing, and asserts that the checker names it. The last case asserts the untouched copy passes,
because a checker that fails everything proves nothing either.

Usage: tests/release-checks-selftest.py [--verbose]
Exit 0 = every case behaved, 1 = a case did not.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)
CHECKER = os.path.join(SRC, "tools", "release-checks.py")


def tree(tmp):
    root = os.path.join(tmp, "tree")
    os.makedirs(os.path.join(root, "app"))
    shutil.copy(os.path.join(SRC, "app", "AndroidManifest.xml"), os.path.join(root, "app", "AndroidManifest.xml"))
    shutil.copy(os.path.join(SRC, "build.sh"), os.path.join(root, "build.sh"))
    shutil.copy(os.path.join(SRC, ".gitignore"), os.path.join(root, ".gitignore"))
    return root


def run(root):
    p = subprocess.run([sys.executable, CHECKER, "--root", root, "--quiet"],
                       capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def edit(path, old, new):
    with open(path, "r", encoding="utf-8") as f:
        t = f.read()
    if old not in t:
        raise SystemExit("selftest is out of date: %r is not in %s" % (old, path))
    with open(path, "w", encoding="utf-8") as f:
        f.write(t.replace(old, new, 1))


def cases():
    """Each entry: (name, mutate(root), a word the refusal must contain)."""

    def manifest_pkg(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             'package="com.aethon.stash"', 'package="com.aethon.stash2"')

    def manifest_debug(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             'android:allowBackup="false"', 'android:allowBackup="false" android:debuggable="true"')

    def manifest_backup(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             'android:allowBackup="false"', 'android:allowBackup="true"')

    def manifest_cleartext(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             'android:usesCleartextTraffic="false"', 'android:usesCleartextTraffic="true"')

    def manifest_manage(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             '  <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE"/>\n', '')

    def manifest_provider(root):
        edit(os.path.join(root, "app", "AndroidManifest.xml"),
             'android:exported="false" android:grantUriPermissions="true"',
             'android:exported="true" android:grantUriPermissions="true"')

    def script_pass(root):
        edit(os.path.join(root, "build.sh"),
             '--ks-pass env:STASH_KS_PASS --key-pass env:STASH_KS_PASS',
             '--ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS"')

    def script_set_e(root):
        edit(os.path.join(root, "build.sh"), 'set -euo pipefail', 'set -u')

    def script_no_guard(root):
        edit(os.path.join(root, "build.sh"), 'tools/build-inputs.py', 'tools/not-called.py')

    def tree_jks(root):
        with open(os.path.join(root, "app", "release.jks"), "wb") as f:
            f.write(b"\x00")

    def tree_apk(root):
        with open(os.path.join(root, "stash.apk"), "wb") as f:
            f.write(b"\x00")

    def tree_stale(root):
        with open(os.path.join(root, "old.sh"), "w", encoding="utf-8") as f:
            f.write('KS="$HOME/mavix/keystore.jks"\n')

    def tree_gitignore(root):
        with open(os.path.join(root, ".gitignore"), "w", encoding="utf-8") as f:
            f.write("app/assets/version.json\n")

    return [
        ("package name changed", manifest_pkg, "package name"),
        ("source manifest made debuggable", manifest_debug, "debuggable"),
        ("backups switched on", manifest_backup, "allowBackup"),
        ("cleartext traffic switched on", manifest_cleartext, "cleartext"),
        ("MANAGE_EXTERNAL_STORAGE removed", manifest_manage, "MANAGE_EXTERNAL_STORAGE"),
        ("file provider exported", manifest_provider, "provider"),
        ("passphrase on the command line", script_pass, "passphrase"),
        ("set -euo pipefail dropped", script_set_e, "set -euo pipefail"),
        ("the OUT guard removed", script_no_guard, "build-inputs.py"),
        ("a keystore in the tree", tree_jks, "keystore"),
        ("an APK in the tree", tree_apk, "APK"),
        ("a path from the old machine", tree_stale, "used to be built on"),
        ("out/ not ignored", tree_gitignore, "out/"),
    ]


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args(argv)
    if not os.path.isfile(CHECKER):
        print("no checker at %s" % CHECKER)
        return 2
    fails = 0

    with tempfile.TemporaryDirectory() as tmp:
        root = tree(tmp)
        code, out = run(root)
        if code != 0:
            print("FAIL the untouched tree did not pass:\n%s" % out)
            fails += 1
        else:
            print("PASS the untouched tree passes")

    for name, mutate, needle in cases():
        with tempfile.TemporaryDirectory() as tmp:
            root = tree(tmp)
            mutate(root)
            code, out = run(root)
            named = re.search(needle, out, re.I) is not None
            if code == 0:
                print("FAIL %s: the checker passed a tree that should have been refused" % name)
                fails += 1
            elif not named:
                print("FAIL %s: refused, but nothing in the output names %r:\n%s" % (name, needle, out))
                fails += 1
            else:
                print("PASS %s is refused by name" % name)
                if a.verbose:
                    print(out)
    print("SELFTEST RESULT %d case(s) failed" % fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
