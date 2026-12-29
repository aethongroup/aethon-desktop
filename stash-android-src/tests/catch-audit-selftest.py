#!/usr/bin/env python3
"""Prove tools/catch-audit.py fails when it should.

Three things must be true of a guard like this: it catches a new silent swallow, it accepts a site
that is written down with a reason, and it notices when an entry stops matching anything. Each case
below builds a throwaway source tree and checks the exact answer.

    python3 tests/catch-audit-selftest.py
"""
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, os.pardir, "tools", "catch-audit.py")

passes = 0
fails = 0


def check(name, ok, detail=""):
    global passes, fails
    if ok:
        passes += 1
        print("PASS " + name)
    else:
        fails += 1
        print("FAIL " + name + " -> " + detail)


def tree(files):
    root = tempfile.mkdtemp(prefix="catch-audit-")
    for rel, body in files.items():
        path = os.path.join(root, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(body)
    return root


def run(src, allow):
    cmd = [sys.executable, TOOL, "--src", src, "--allow", allow]
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    return p.returncode, p.stdout.decode("utf-8", "replace")


def listing(src):
    """(file, key) for every empty catch, straight from --list: the selftest must not guess a key."""
    cmd = [sys.executable, TOOL, "--src", src, "--list"]
    out = subprocess.run(cmd, stdout=subprocess.PIPE).stdout.decode("utf-8", "replace").split("\n")
    pairs = []
    for i in range(0, len(out) - 1, 2):
        head = out[i].strip()
        if not head or head.startswith("total"):
            continue
        pairs.append((head.rsplit(":", 1)[0], out[i + 1].strip()))
    return pairs


SILENT = """package com.aethon.stash;

public final class Foo {
    static void save(String s) {
        try { write(s); } catch (Throwable t) { }
    }
    static void write(String s) { }
}
"""

LOGGED = """package com.aethon.stash;

public final class Bar {
    static void save(String s) {
        try { write(s); } catch (Throwable t) { Diag.w("the write failed", t); }
    }
    static void write(String s) { }
}
"""


def main():
    # A: a new empty catch with no entry. This is the case the guard exists for.
    root = tree({"app/src/com/aethon/stash/Foo.java": SILENT})
    allow = os.path.join(root, "catch-allowlist.txt")
    open(allow, "w", encoding="utf-8").write("# nothing listed\n")
    code, out = run(root, allow)
    check("audit-fails-on-a-new-silent-swallow", code == 1 and "unexplained empty catch" in out, out.strip())

    # B: the same site, written down with a reason. The key comes from --list, not from this file.
    pairs = listing(root)
    check("audit-lists-the-site-with-its-key", len(pairs) == 1 and pairs[0][0].endswith("Foo.java"), str(pairs))
    with open(allow, "w", encoding="utf-8") as fh:
        fh.write("# a test list\n")
        fh.write("%s | %s | fallback | this write cannot fail in the test\n" % pairs[0])
    code, out = run(root, allow)
    check("audit-accepts-a-site-with-a-reason", code == 0 and "all accounted for" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)

    # C: an entry for code that no longer exists. A list that keeps dead entries stops being read.
    root = tree({"app/src/com/aethon/stash/Bar.java": LOGGED})
    allow = os.path.join(root, "catch-allowlist.txt")
    with open(allow, "w", encoding="utf-8") as fh:
        fh.write("app/src/com/aethon/stash/Bar.java | try { write(s); } | fallback | listed before the log was added\n")
    # (an entry for a catch that now logs, so nothing matches it)
    code, out = run(root, allow)
    check("audit-reports-a-stale-entry", code == 1 and "stale allowlist entry" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)

    # D: a catch that says something is not an empty catch, and must not be counted.
    root = tree({"app/src/com/aethon/stash/Bar.java": LOGGED})
    allow = os.path.join(root, "catch-allowlist.txt")
    open(allow, "w", encoding="utf-8").write("# nothing listed\n")
    code, out = run(root, allow)
    check("audit-ignores-a-catch-that-logs", code == 0 and "0 empty catch blocks" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)

    # E: a broken allowlist line is a failure, not something to skip over.
    root = tree({"app/src/com/aethon/stash/Foo.java": SILENT})
    allow = os.path.join(root, "catch-allowlist.txt")
    open(allow, "w", encoding="utf-8").write("this line has no separators\n")
    code, out = run(root, allow)
    check("audit-refuses-a-broken-allowlist-line", code != 0 and "is not 'file | statement | kind | reason'" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)


    # F: THE KIND IS A CLOSED SET. An entry whose kind nobody decided is refused, because a free-text field
    # is how an allowlist becomes a place to hide things.
    root = tree({"app/src/com/aethon/stash/Foo.java": SILENT})
    allow = os.path.join(root, "catch-allowlist.txt")
    pairs = listing(root)
    with open(allow, "w", encoding="utf-8") as fh:
        fh.write("%s | %s | whatever-seems-right | a reason that classifies nothing\n" % pairs[0])
    code, out = run(root, allow)
    check("audit-refuses-an-unknown-kind", code != 0 and "which is not one of" in out, out.strip())
    with open(allow, "w", encoding="utf-8") as fh:
        fh.write("%s | %s | a reason with no kind at all\n" % pairs[0])
    code, out = run(root, allow)
    check("audit-refuses-an-entry-with-no-kind", code != 0 and "is not 'file | statement | kind | reason'" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)

    # G: A TYPED SWALLOW IS A SWALLOW. Measured 2026-12-29: the old pattern only saw `Throwable` and
    # `Exception`, so the two `catch (InterruptedException e) { }` sites in the app were invisible to it -
    # the two whose failure is a retry loop that can no longer be cancelled.
    root = tree({"app/src/com/aethon/stash/Baz.java": """package com.aethon.stash;

public final class Baz {
    static void waitABit() {
        try { Thread.sleep(600); } catch (InterruptedException e) { }
    }
}
"""})
    allow = os.path.join(root, "catch-allowlist.txt")
    open(allow, "w", encoding="utf-8").write("# nothing listed\n")
    code, out = run(root, allow)
    check("audit-finds-a-typed-empty-catch", code == 1 and "unexplained empty catch" in out, out.strip())
    shutil.rmtree(root, ignore_errors=True)

    print("RESULT pass=%d fail=%d" % (passes, fails))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
