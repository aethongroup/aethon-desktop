#!/usr/bin/env python3
"""Does the shell this APK carries have the bytes of the page this run was ordered against?

Why this exists (2026-12-27, run 52096364686): the 1.0.50 APK carried two identities for one
page. Its build-identity.json recorded pageMd5 dd52aedb... - the gate store's live page - and its
assets/shell.html was byte-identical to almahdy-store-src/index.html in the repository, whose
assets are stamped ?v=almahdy-1.0.48. With the radio off the app painted the 1.0.48 page, and the
airplane row said so: "the app reported build=almahdy-1.0.48 with the radio off, which is not the
1.0.50 build this run shipped".

Both rows in that run measured what they named. "The page the app opens is the page this build was
made against" compared the FETCHED page's digest with the record, and the airplane row read the
BUNDLED shell. Neither asked whether the two were the same file, so the run could pass the first
while failing the second. This is that question, asked once, at the only moment it can be answered
cheaply: after the shell is written into the assets and before the package is built.

  shell-carries-the-page.py --assets DIR --page-md5 HEX [--identity build-identity.json]
  shell-carries-the-page.py --self-test

Exit 0 the shell is the ordered page, 1 it is not, 3 could not measure (no shell, no digest, an
unreadable identity) - a missing input is never a pass.
"""
import argparse
import hashlib
import json
import os
import sys
import tempfile

SHELL = "shell.html"


def md5_of(path):
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check(assets, page_md5, identity=None):
    """Returns (exit_code, lines). Never raises: every failure is a named verdict."""
    lines = []
    shell = os.path.join(assets, SHELL)
    if not os.path.exists(shell):
        lines.append("COULD-NOT-RUN: %s carries no %s, so there is no bundled page to compare" % (assets, SHELL))
        return 3, lines
    if not page_md5:
        lines.append("COULD-NOT-RUN: no page digest was given, so what this APK was ordered against is unknown")
        return 3, lines
    try:
        got = md5_of(shell)
    except Exception as e:
        lines.append("COULD-NOT-RUN: %s could not be read (%s), so the bundled page's digest is unknown" % (shell, e))
        return 3, lines
    lines.append("the bundled shell: %s, md5 %s (%d bytes)" % (shell, got, os.path.getsize(shell)))
    lines.append("the page this run was ordered against: md5 %s" % page_md5)
    recorded = None
    if identity:
        try:
            with open(identity, encoding="utf-8") as fh:
                recorded = (json.load(fh) or {}).get("pageMd5") or None
        except Exception as e:
            lines.append("COULD-NOT-RUN: %s could not be read (%s), so the record's own page digest is unknown"
                         % (identity, e))
            return 3, lines
        if recorded:
            lines.append("the record this APK carries says pageMd5 %s" % recorded)
    if got != page_md5:
        lines.append("FAIL: the shell this APK carries is not the page this run was ordered against - "
                     "bundled %s, ordered %s" % (got, page_md5))
        if recorded and recorded != got:
            lines.append("FAIL: and it is not the page the APK's own record names either - record %s, "
                         "bundled %s. Two identities for one page is how a phone with no signal paints "
                         "a version this run did not ship." % (recorded, got))
        return 1, lines
    if recorded and recorded != got:
        lines.append("FAIL: the shell matches the ordered page (%s) and the APK's own record names a "
                     "different one (%s), so the record and the package disagree" % (got, recorded))
        return 1, lines
    lines.append("PASS: the shell this APK carries is the page this run was ordered against, and the "
                 "record names the same digest")
    return 0, lines


def self_test():
    n = fail = 0

    def case(name, cond):
        nonlocal n, fail
        n += 1
        print(("ok   " if cond else "FAIL ") + name)
        if not cond:
            fail += 1

    def fixture(shell_bytes, identity_md5=None):
        d = tempfile.mkdtemp(prefix="shell-page-")
        with open(os.path.join(d, SHELL), "wb") as fh:
            fh.write(shell_bytes)
        ident = None
        if identity_md5 is not None:
            ident = os.path.join(d, "build-identity.json")
            with open(ident, "w", encoding="utf-8") as fh:
                json.dump({"pageMd5": identity_md5}, fh)
        return d, ident, hashlib.md5(shell_bytes).hexdigest()

    # THE LIVE SHAPE OF 2026-12-27: the shell is the repository's page, the record names the gate
    # store's page. Planted with the real digests so the control is the incident, not a shape like it.
    d, ident, shell_md5 = fixture(b"<html>page 1.0.48</html>", "dd52aedbd49ecea54c93720407b5686b")
    code, lines = check(d, "dd52aedbd49ecea54c93720407b5686b", ident)
    case("the incident's shape is red: bundled shell is not the ordered page",
         code == 1 and any("not the page this run was ordered against" in l for l in lines))
    case("and it says the record names yet another digest",
         any("Two identities for one page" in l for l in lines))

    d, ident, shell_md5 = fixture(b"<html>same</html>")
    code, lines = check(d, shell_md5, ident)
    case("a shell that is the ordered page, with no identity file, passes", code == 0)

    d, ident, shell_md5 = fixture(b"<html>same</html>", shell_md5)
    code, lines = check(d, shell_md5, ident)
    case("a shell that matches both the order and the record passes", code == 0)

    d, ident, shell_md5 = fixture(b"<html>same</html>", "0" * 32)
    code, lines = check(d, shell_md5, ident)
    case("a record naming a different page than the one bundled is red even when the order matches",
         code == 1 and any("the record and the package disagree" in l for l in lines))

    d, ident, shell_md5 = fixture(b"<html>same</html>")
    code, lines = check(d, "", ident)
    case("no ordered digest is could-not-run, not a pass", code == 3)

    d = tempfile.mkdtemp(prefix="shell-page-empty-")
    code, lines = check(d, "d41d8cd98f00b204e9800998ecf8427e")
    case("no shell.html is could-not-run, not a pass", code == 3)

    if fail:
        print("\n%d control(s) failed" % fail)
        sys.exit(1)
    print("\nall shell-carries-the-page controls pass (%d)" % n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--assets")
    ap.add_argument("--page-md5")
    ap.add_argument("--identity")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        self_test()
        return
    if not a.assets:
        print("need --assets DIR", file=sys.stderr)
        sys.exit(2)
    code, lines = check(a.assets, a.page_md5 or "", a.identity)
    for l in lines:
        print(l)
    sys.exit(code)


if __name__ == "__main__":
    main()
