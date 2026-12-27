#!/usr/bin/env python3
"""Refuse a dispatch whose version is not the version the tree carries.

Why this exists (17 Dec): nur-android-src/app/build.gradle said 10006 / "1.0.6" while the published
APK was 10013 / "1.0.13". Nothing was broken - the workflow stamps the tree from the dispatch input
with sed, in the runner's workspace, and never commits it - but the tree had become a record that
drifts while everything reads green, and the next person to trust it would build 1.0.6 as if that
were the product's number. The same evening, a read-back dispatch asked ORION for 0.5.5 because
someone typed the next number instead of reading the tree, which says 0.5.4. That lane's own guard
caught it; most lanes have no such guard.

So: one check, one shape, in front of every lane that keeps its version in a file.

  version-agrees.py --tree PATH --version V --version-code C     compare, and refuse on a difference
  version-agrees.py --tree PATH --version V --version-code C --set   write the tree, for the commit
                                                                     that cuts the release
  version-agrees.py --self-test                                  prove all of the above, planted reds
                                                                     included

Exit 0 the tree and the dispatch agree (or the write-back landed), 1 they disagree (the refusal, and
it names both numbers), 3 the tree could not be read (could-not-run: a file that is not there, or
one with no version in it, is not a product whose version matches anything).

WHY THE WRITE-BACK IS THE OTHER HALF. A guard that refuses a dispatch the tree disagrees with is only
half a fix if the tree is never moved: it turns every release into a two-step where somebody must
remember to bump a file first, and remembering is the thing that failed. So the commit that cuts a
release runs --set, and the tree carries the number the release ships from that commit onward. Then
the guard is not an obstacle to a release, it is the check that the release was cut properly.
"""
import argparse
import re
import sys
import tempfile
from pathlib import Path

NAME_RE = re.compile(r'versionName\s+"([^"]*)"')
CODE_RE = re.compile(r'versionCode\s+(\d+)')

# TWO SHAPES OF TREE, because the fleet does not keep a version one way. A gradle file writes
# versionName "X" / versionCode N; a gradle.properties file (alhayat-room's, added 2026-12-17) writes
# key=value, and its build.gradle reads those as project properties. The rule is the same in both: the
# tree and the dispatch cannot disagree. One mechanism per shape, not one mechanism forced on both.
FORMATS = ("gradle", "properties", "json", "manifest")


def patterns(fmt, name_key, code_key):
    if fmt == "properties":
        return (re.compile(r'(?m)^\s*%s\s*=\s*(\S+)\s*$' % re.escape(name_key)),
                re.compile(r'(?m)^\s*%s\s*=\s*(\d+)\s*$' % re.escape(code_key)))
    if fmt == "manifest":
        return (re.compile(r'android:versionName="([^"]+)"'),
                re.compile(r'android:versionCode="(\d+)"'))
    if fmt == "json":
        # A package.json carries the product's own number and no code at all - IDENT's sentrix-desk-src is
        # exactly this shape, and its guard refused a dispatch for 2.2.65 while that file still said 2.2.63.
        # The code for that lane is derived from the name, so there is nothing to compare here.
        return (re.compile(r'"%s"\s*:\s*"([^"]+)"' % re.escape(name_key)), None)
    return NAME_RE, CODE_RE


def read_tree(path, fmt="gradle", name_key="ahVersionName", code_key="ahVersionCode"):
    """The version a tree file declares, or a refusal that says which half is missing."""
    name_re, code_re = patterns(fmt, name_key, code_key)
    p = Path(path)
    if not p.is_file():
        return None, None, "there is no file at %s, so no version was read" % path
    try:
        text = p.read_text(encoding="utf-8", errors="replace")
    except OSError as e:
        return None, None, "%s could not be read (%s)" % (path, e)
    m = name_re.search(text)
    c = code_re.search(text) if code_re is not None else None
    if not m or (code_re is not None and not c):
        missing = []
        if not m:
            missing.append("versionName" if fmt == "gradle" else name_key)
        if code_re is not None and not c:
            missing.append("versionCode" if fmt == "gradle" else code_key)
        return None, None, "%s declares no %s, so it cannot be compared with a dispatch" % (path, " and no ".join(missing))
    return m.group(1), (c.group(1) if c is not None else ""), None


def compare(tree, version, code, fmt="gradle", name_key="ahVersionName", code_key="ahVersionCode", published_code=""):
    name, tcode, err = read_tree(tree, fmt, name_key, code_key)
    if err:
        print("COULD-NOT-RUN: %s" % err)
        return 3
    bad = []
    if name != version:
        bad.append('versionName: the dispatch asks for %s and the tree says "%s"' % (version, name))
    if tcode != "" and tcode != str(code):
        bad.append("versionCode: the dispatch asks for %s and the tree says %s" % (code, tcode))
    if bad:
        # A VERSION CODE PRINTED AS THE FIX MUST RISE ABOVE THE ONE THE ARTIFACT CARRIES.
        # Measured 2026-12-27: EON's cut refused a dispatch of 1.12.37 / 11236 and then printed the remedy
        # "cut-release.sh --version 1.12.37 --version-code 11236" - 11236 being the code the 1.12.36 APK
        # already carries. The command was followed exactly and died at the guard that refuses a code which
        # does not rise. The derivation was wrong, not the operator: it echoed the dispatched code back, and
        # the dispatched code was the stale one this step exists to catch. So the suggestion is derived from
        # the numbers themselves - the highest of the tree's, this dispatch's and the published floor, plus
        # one - and it says which base it used, because a suggested number with no arithmetic beside it is
        # another number nobody can check.
        base, base_why = 0, "nothing recorded"
        for label, val in (("the tree's", tcode), ("this dispatch's", code), ("the published", published_code)):
            try:
                n = int(str(val).strip())
            except (TypeError, ValueError):
                continue
            if n > base:
                base, base_why = n, label
        suggested = str(base + 1) if base else str(code)
        print("FAIL: %s and the dispatch disagree." % tree)
        for b in bad:
            print("      %s" % b)
        print("      A release ships what the tree carries, so a dispatch that disagrees with it is a build")
        print("      that is not this product's next version. THE NEXT COMMAND, in one commit:")
        print("")
        print("        tools/release/cut-release.sh --tree %s --version %s --version-code %s --push" % (tree, version, suggested))
        print("")
        print("      the code above is %s %s plus one, so it rises above every number this gate can see;"
              % (base_why, base))
        print("")
        print("      then re-dispatch the same version. Do not edit the file by hand: the hand edit is how the")
        print("      literal went stale in the first place, and a tree moved by hand is a number nobody derived.")
        return 1
    print("PASS: %s carries versionName \"%s\" versionCode %s, and the dispatch asks for exactly that" % (tree, name, tcode))
    return 0


def set_tree(tree, version, code, fmt="gradle", name_key="ahVersionName", code_key="ahVersionCode", allow_backward=False):
    p = Path(tree)
    name, tcode, err = read_tree(tree, fmt, name_key, code_key)
    if err:
        print("COULD-NOT-RUN: %s" % err)
        return 3
    if name == version and (tcode == "" or tcode == str(code)):
        print("UNCHANGED: %s already carries versionName \"%s\" versionCode %s" % (tree, version, code))
        return 1
    # A WRITE-BACK MOVES A TREE FORWARD, NEVER BACKWARD. Measured 2026-12-17: CORTEX's tree said 5.87.8
    # while the newest published APK was 5.87.7, and a write-back "from the artifact" moved the tree back
    # to 5.87.7 - dragging a cut that had already been made backwards, which is the opposite of what this
    # tool is for. A tree ahead of its artifact is a release in flight, not a stale record.
    try:
        if int(tcode) > int(code) and not allow_backward:
            print("FAIL: %s carries versionCode %s and this write-back would set %s, which is BACKWARD." % (tree, tcode, code))
            print("      A tree ahead of its published artifact is a cut that has not shipped yet, not a stale")
            print("      record, and the tree is the order. If the withdrawal is really meant, pass --allow-backward")
            print("      and say why in the commit.")
            return 1
    except (TypeError, ValueError):
        pass
    text = p.read_text(encoding="utf-8")
    name_re, code_re = patterns(fmt, name_key, code_key)
    if fmt == "json":
        text = name_re.sub('"%s": "%s"' % (name_key, version), text, count=1)
    elif fmt == "properties":
        text = name_re.sub("%s=%s" % (name_key, version), text, count=1)
        text = code_re.sub("%s=%s" % (code_key, code), text, count=1)
    elif fmt == "manifest":
        # AN ANDROID MANIFEST, because FORGE keeps its number there and nowhere else. On 2026-12-21 it said
        # 1.0.49 / 10049 while the product was 1.0.51, because the workflow only READS that file and a person
        # typed the number into it. A number a person types is a number that drifts, so the tool that writes
        # a gradle tree writes this one too.
        text = name_re.sub('android:versionName="%s"' % version, text, count=1)
        text = code_re.sub('android:versionCode="%s"' % code, text, count=1)
    else:
        text = name_re.sub('versionName "%s"' % version, text, count=1)
        text = code_re.sub("versionCode %s" % code, text, count=1)
    p.write_text(text, encoding="utf-8")
    after_name, after_code, err = read_tree(tree, fmt, name_key, code_key)
    if err or after_name != version or (after_code != "" and after_code != str(code)):
        print("FAIL: wrote %s but it now reads versionName \"%s\" versionCode %s" % (tree, after_name, after_code))
        return 1
    if fmt == "properties":
        print("WROTE: %s now carries %s=%s %s=%s (was %s=%s %s=%s)" % (tree, name_key, version, code_key, code, name_key, name, code_key, tcode))
    else:
        print('WROTE: %s now carries versionName "%s" versionCode %s (was "%s" %s)' % (tree, version, code, name, tcode))
    return 0


def self_test():
    ok = total = 0

    def case(name, want, fn):
        nonlocal ok, total
        total += 1
        got = fn()
        if got == want:
            ok += 1
            print("PASS self-test: %s (exit %s)" % (name, got))
        else:
            print("FAIL self-test: %s: exit %s, wanted %s" % (name, got, want))

    d = Path(tempfile.mkdtemp())
    good = d / "good.gradle"
    good.write_text('android {\n    defaultConfig {\n        versionCode 10014\n        versionName "1.0.14"\n    }\n}\n')
    other = d / "other.gradle"
    other.write_text('android {\n    defaultConfig {\n        versionCode 504\n        versionName "0.5.4"\n    }\n}\n')
    nameless = d / "nameless.gradle"
    nameless.write_text('android {\n    defaultConfig {\n        versionCode 7\n    }\n}\n')

    case("the tree and the dispatch agree", 0, lambda: compare(str(good), "1.0.14", "10014"))
    # THE SHAPE THAT PRODUCED 11236. On 2026-12-27 EON's tree carried 1.12.36 / 11236, the deploy dispatched
    # 1.12.37 / 11236, and the remedy this file printed asked for --version-code 11236 - the code the shipped
    # APK already carries - so the command died at the guard that refuses a code which does not rise. The
    # numbers here are that pair: the name rises by one and the code does not move at all.
    eon_lag = d / "eon-lag.gradle"
    eon_lag.write_text('android {\n    defaultConfig {\n        versionCode 11236\n        versionName "1.12.36"\n    }\n}\n')
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc = compare(str(eon_lag), "1.12.37", "11236", published_code="11236")
    printed = buf.getvalue()
    case("a name that rises over a code that does not is refused", 1, lambda: rc)
    case("and the fix it prints asks for a code that rises", True,
         lambda: "--version-code 11237" in printed)
    case("and it does not print the code the artifact already carries", True,
         lambda: "--version-code 11236" not in printed)
    case("and it says what the number was derived from", True,
         lambda: "plus one" in printed and "11236" in printed)
    case("a name one patch ahead is refused", 1, lambda: compare(str(other), "0.5.5", "504"))
    case("a code one ahead is refused", 1, lambda: compare(str(other), "0.5.4", "505"))
    # The planted red that matters: a guard that compares only the name would pass this one, and the
    # tree would ship a build whose code is not the code the release names.
    case("the name agrees and the code does not: still refused", 1, lambda: compare(str(other), "0.5.4", "999"))
    case("a file that is not there is could-not-run, not a disagreement", 3, lambda: compare(str(d / "nope.gradle"), "1.0.0", "1"))
    case("a file with no versionName is could-not-run", 3, lambda: compare(str(nameless), "1.0.0", "1"))

    def write_then_agree():
        if set_tree(str(other), "0.5.5", "505") != 0:
            return 99
        return compare(str(other), "0.5.5", "505")

    case("the write-back moves the tree and the guard then passes", 0, write_then_agree)
    case("a write-back with nothing to change says so", 1, lambda: set_tree(str(other), "0.5.5", "505"))
    case("the write-back refuses a tree it cannot read", 3, lambda: set_tree(str(d / "nope.gradle"), "1.0.0", "1"))

    # The second shape: a gradle.properties file, which is where alhayat-room's version now lives. Same rule,
    # different syntax, and a guard that only understood the gradle shape would read this file as empty and
    # call a product with a version a product with none.
    props = d / "gradle.properties"
    props.write_text("org.gradle.jvmargs=-Xmx2g\nahVersionName=1.5.24\nahVersionCode=10524\n")
    case("a properties tree and the dispatch agree", 0, lambda: compare(str(props), "1.5.24", "10524", "properties"))
    case("a properties tree one code ahead is refused", 1, lambda: compare(str(props), "1.5.24", "10525", "properties"))

    def write_props():
        if set_tree(str(props), "1.5.25", "10525", "properties") != 0:
            return 99
        return compare(str(props), "1.5.25", "10525", "properties")

    case("the write-back moves a properties tree and the guard then passes", 0, write_props)

    # The planted red from tonight's own mistake: CORTEX's tree was AHEAD of its published artifact, and a
    # write-back "from the artifact" would have dragged a cut that had already been made backwards.
    ahead = d / "ahead.gradle"
    ahead.write_text('android {\n    defaultConfig {\n        versionCode 58708\n        versionName "5.87.8"\n    }\n}\n')
    case("a write-back that moves the tree backward is refused", 1, lambda: set_tree(str(ahead), "5.87.7", "58707"))
    case("a backward write-back is allowed when it is asked for by name", 0, lambda: set_tree(str(ahead), "5.87.7", "58707", allow_backward=True))

    print("self-test: %d/%d" % (ok, total))
    return 0 if ok == total and total else 1


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("--tree")
    ap.add_argument("--version")
    ap.add_argument("--version-code")
    ap.add_argument("--set", action="store_true")
    ap.add_argument("--format", choices=FORMATS, default="gradle",
                    help="the shape the tree keeps its version in: a gradle file (default) or a gradle.properties")
    ap.add_argument("--name-key", default="ahVersionName", help="the properties/json key that carries the name")
    ap.add_argument("--code-key", default="ahVersionCode", help="the properties key that carries the code")
    ap.add_argument("--allow-backward", action="store_true",
                    help="permit a --set that lowers the tree's versionCode (a withdrawn cut, and say why)")
    ap.add_argument("--published-code", default="",
                    help="the versionCode the live artifact carries (tools/published-versioncode.txt), so a printed fix rises above it")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not a.tree or not a.version or not a.version_code:
        print("COULD-NOT-RUN: --tree, --version and --version-code are all required, so nothing was compared")
        return 3
    if a.set:
        return set_tree(a.tree, a.version, a.version_code, a.format, a.name_key, a.code_key, a.allow_backward)
    return compare(a.tree, a.version, a.version_code, a.format, a.name_key, a.code_key, a.published_code)


if __name__ == "__main__":
    sys.exit(main())
