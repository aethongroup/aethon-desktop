#!/usr/bin/env python3
"""THE SHELL AND THE PAGE MUST NOT DISAGREE ABOUT WHICH BUILD THIS IS.

A desktop package carries two numbers: the shell's own version in package.json, and the page stamp in
renderer/version.json. The update check compares the FEED ROW to the shell's version, so a package whose page is
older than its shell tells the student "you are current" while the page he is actually looking at is a build or
twelve behind - quietly, in the one place he went to check.

The harmful direction is the page being OLDER than the shell, because that is the one that produces a true-sounding
sentence about a stale page. A page NEWER than the shell is reported and does not fail: it is odd, and it means the
package wraps a page its own number does not claim, but it cannot make the app say "current" about something older.

Usage: check-shell-and-page-agree.py <package-dir>
  where <package-dir> is the unpacked app directory that holds package.json and renderer/version.json,
  or the directory that holds resources/app.

Exit: 0 agree (or page newer, reported), 1 page older than the shell, 3 could-not-run.
"""
import json
import os
import sys


def version_tuple(v):
    out = []
    for part in str(v).split("."):
        digits = "".join(ch for ch in part if ch.isdigit())
        out.append(int(digits) if digits else 0)
    return tuple(out)


def find_app_dir(root):
    for cand in (root, os.path.join(root, "resources", "app")):
        if os.path.isfile(os.path.join(cand, "package.json")):
            return cand
    return None


def self_test():
    """The gate has to be seen refusing before it is trusted, and this is where that is written down.

    Four packages, built here: one that agrees, one whose page is a build behind its shell (the defect this exists
    for - run 62a8a81f4's own reason), one whose page is AHEAD of its shell, and one that does not say which page it
    wraps. A gate whose failing side has never been run is not a gate, so the failing package is a case, not a hope.
    """
    import tempfile
    import shutil

    cases = []

    def make(root, shell_v, page_v, page=True):
        app = os.path.join(root, "resources", "app")
        os.makedirs(os.path.join(app, "renderer"), exist_ok=True)
        json.dump({"name": "p", "version": shell_v}, open(os.path.join(app, "package.json"), "w"))
        if page:
            json.dump({"product": "p", "version": page_v}, open(os.path.join(app, "renderer", "version.json"), "w"))
        return root

    td = tempfile.mkdtemp()
    try:
        cases.append(("shell and page agree", main(["x", make(os.path.join(td, "a"), "1.5.277", "1.5.277")]), 0))
        cases.append(("page behind the shell", main(["x", make(os.path.join(td, "b"), "1.5.277", "1.5.263")]), 1))
        cases.append(("page ahead of the shell", main(["x", make(os.path.join(td, "c"), "1.5.275", "1.5.277")]), 0))
        cases.append(("no page stamp", main(["x", make(os.path.join(td, "d"), "1.5.277", "", page=False)]), 3))
        cases.append(("not a package", main(["x", os.path.join(td, "e")]), 3))
    finally:
        shutil.rmtree(td, ignore_errors=True)
    bad = 0
    for name, got, want in cases:
        if got == want:
            print("ok   %s -> exit %d" % (name, got))
        else:
            bad += 1
            print("FAIL %s -> wanted exit %d, got %d" % (name, want, got))
    print("CASES RUN: %d" % len(cases))
    if bad:
        print("FAIL: shell-and-page self-test: %d of %d cases did not behave" % (bad, len(cases)))
        return 1
    print("PASS: shell-and-page self-test")
    return 0


def main(argv):
    if len(argv) == 2 and argv[1] == "--self-test":
        return self_test()
    if len(argv) != 2:
        print("usage: check-shell-and-page-agree.py <package-dir> | --self-test")
        return 3
    app = find_app_dir(argv[1])
    if not app:
        print("COULD-NOT-RUN: no package.json in %s or its resources/app, so this is not a package" % argv[1])
        return 3
    try:
        shell = json.load(open(os.path.join(app, "package.json")))
    except Exception as e:
        print("COULD-NOT-RUN: package.json did not parse (%s)" % e)
        return 3
    page_path = os.path.join(app, "renderer", "version.json")
    if not os.path.isfile(page_path):
        print("COULD-NOT-RUN: the package carries no renderer/version.json, so it does not say which page it wraps")
        return 3
    try:
        page = json.load(open(page_path))
    except Exception as e:
        print("COULD-NOT-RUN: renderer/version.json did not parse (%s)" % e)
        return 3
    shell_v = str(shell.get("version") or "")
    page_v = str(page.get("version") or "")
    if not shell_v or not page_v:
        print("COULD-NOT-RUN: the package does not name both versions (shell %r, page %r)" % (shell_v, page_v))
        return 3
    if shell_v == page_v:
        print("the shell and the page agree: %s" % shell_v)
        return 0
    if version_tuple(page_v) < version_tuple(shell_v):
        print("FAIL: the shell says %s and the page it wraps says %s - an update check compares the feed row to the "
              "shell, so this package tells a student he is current while his page is behind" % (shell_v, page_v))
        return 1
    print("note: the page (%s) is NEWER than the shell (%s); that cannot make the app call an older page current, "
          "so it is reported and not refused" % (page_v, shell_v))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
