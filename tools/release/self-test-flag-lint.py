#!/usr/bin/env python3
"""Which scripts have a self-test, and whether a flag can reach it.

A SELF-TEST THAT CANNOT BE INVOKED FROM MEMORY READS AS A MISSING TEST, AND A MISSING TEST READS AS A PASS.
Measured 2027-01-02: 373 scripts under tools/release take --self-test and a smaller set take --selftest, so the
spelling is a coin toss. desk-identity-present.sh took only the second, a lane ran the first, and the script
answered "COULD-NOT-RUN: unknown argument --self-test" - exit 3, which at a glance is indistinguishable from a
script that has no self-test at all. The number was real and the test was real; the reader could not reach it.

So this lint asks two questions per script, and keeps them apart:
  WIRED   does a CODE line match the flag? Comments and usage lines do not count - a flag documented in a comment
          and never matched is exactly the defect, and a grep that counts comments would call that a pass.
  HAS A TEST  does the file mention a self-test at all, in code or in text?
A script with a test wired under NEITHER spelling is a failure: the test exists and nothing can run it. A script
wired under ONE spelling is named but is not a failure - one spelling works, and the fix is to accept both rather
than to rename 373 files. A script with no self-test is out of scope, which is most of them.

Usage:  python3 tools/release/self-test-flag-lint.py [--list] [--self-test|--selftest]
  0  every script that has a self-test can be asked for it by at least one spelling
  1  a script has a self-test and neither spelling reaches it
"""
import os
import re
import sys

HYPHEN = "--self-test"
PLAIN = "--selftest"
ROOT = os.path.dirname(os.path.abspath(__file__))
EXTS = (".sh", ".py", ".mjs", ".cjs", ".js")


def code_lines(text):
    """Every line that is not a comment, including inside block comments.

    The block forms matter: the first version skipped only lines STARTING with a comment marker, so the body of a
    /* */ block in a .mjs read as code, and four scripts whose only mention of a self-test was a sentence inside such
    a block ("where --self-test fell through to a real fill") were reported as carrying an unreachable test.
    """
    in_block = None
    for line in text.splitlines():
        stripped = line.strip()
        if in_block:
            if in_block in stripped:
                in_block = None
            continue
        if stripped.startswith("/*"):
            if "*/" not in stripped:
                in_block = "*/"
            continue
        if stripped.startswith('"""') or stripped.startswith("'''"):
            marker = stripped[:3]
            if stripped.count(marker) < 2:
                in_block = marker
            continue
        if not stripped or stripped.startswith("#") or stripped.startswith("//") or stripped.startswith("*"):
            continue
        yield line


def wired(text, flag):
    """True when a code line reaches this flag as an argument, in any of the forms the fleet actually uses.

    Three forms, because three exist and a rule that knows one of them reports the other two as unreachable:
      - the dashed flag matched directly, including several on one case arm (--selftest|--self-test));
      - the flag with its dashes stripped, which is how a node script compares an argv key ('self-test');
      - a helper that adds the prefix itself, has('self-test'), which is the same thing with the dashes supplied
        by the helper.
    A BARE LITERAL ONLY COUNTS IN A COMPARISON. "console.log('self-test: FAILED')" is a line of output, and counting
    it would call a script reachable because it can print the word.
    """
    bare = flag.lstrip('-')
    dashed = (
        re.compile(r"^\s*(?:[\w-]+\|)*" + re.escape(flag) + r"(?:\|[\w-]+)*\)"),
        re.compile(r"[=\[(,]\s*[\"']?" + re.escape(flag) + r"[\"']?\s*[\]=,)]"),
        re.compile(r"[\"']" + re.escape(flag) + r"[\"']"),
        re.compile(r"\.includes\(\s*[\"']" + re.escape(flag) + r"[\"']"),
    )
    bare_shapes = (
        re.compile(r"[\"']" + re.escape(bare) + r"[\"']"),
    )
    # The helper names are here because the fleet uses them: has('self-test'), flag('self-test'), arg('selftest').
    # A rule that knows only a literal comparison reports every script using a helper as unreachable, which is how
    # the first version of this lint produced 57 and how 38 of them were wrong.
    comparison = re.compile(r"(===|==|!=|!==|\.includes\(|\bhas\(|\bflag\(|\barg\(|\bopt\(|indexOf\(|\bcase\b|\bin\s+argv)")
    for line in code_lines(text):
        if flag in line:
            for shape in dashed:
                if shape.search(line):
                    return True
        if bare in line and comparison.search(line):
            for shape in bare_shapes:
                if shape.search(line):
                    return True
    return False


def other_form(text):
    """A fourth form: a differently spelled flag that still reaches a self-test (--selfTest, --id-width-self-test).

    Reachable, so it is named rather than failed - the point of this lint is that a test cannot be ASKED for, not
    that it must be asked for with one particular word.
    """
    for line in code_lines(text):
        if re.search(r"\bselfTest\b", line):
            return True
        for m in re.finditer(r"--[\w-]*self-?test[\w-]*", line):
            if m.group(0) not in (HYPHEN, PLAIN):
                return True
    return False


def mentions_test(text):
    """Whether the script HAS a self-test, read from its code and not from its prose.

    Measured 2027-01-02: the first version searched the whole file, so six scripts whose only mention was a comment
    about another tool's self-test ("where --self-test fell through to a real fill") were reported as carrying an
    unreachable test. A lint that counts prose invents the thing it then fails you for.
    """
    for line in code_lines(text):
        low = line.lower()
        if ("self-test" in low) or ("selftest" in low) or ("self_test" in low):
            return True
    return False


def runs_by_default(text):
    """A script that calls its own test when you run it: reachable, with no flag needed.

    A suite invoked as `node x.mjs` and a fixture that prints SELFTEST PASS at the end of its body are both fine
    without a flag - the command is the file name. Naming them as failures would be asking the wrong question.
    """
    for line in code_lines(text):
        if re.search(r"\b(self_?test|selftest)\s*\(\s*\)", line):
            return True
    return False


def is_test_file(name):
    """A suite whose invocation is its own name: node x.test.mjs, bash x.selftest.sh, or a discovery runner.

    These are not failures for having no flag - the file name IS the command, and asking for a flag on one is
    asking the wrong question.
    """
    if re.search(r"\.(test|selftest)\.", name):
        return True
    if re.search(r"(^|[-_.])(test|selftest|fixture)([-_.]|$)", name, re.I):
        return True
    return name in ("run-all-tests.sh",)


def classify(path):
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            text = fh.read()
    except OSError:
        return None
    has = mentions_test(text)
    if not has:
        return ("no-test", False, False)
    hy = wired(text, HYPHEN)
    pl = wired(text, PLAIN)
    if hy and pl:
        return ("both", True, True)
    if hy:
        return ("hyphen-only", True, False)
    if pl:
        return ("plain-only", False, True)
    if other_form(text):
        return ("other-form", False, False)
    if runs_by_default(text):
        return ("runs-by-default", False, False)
    if is_test_file(os.path.basename(path)):
        return ("test-file", False, False)
    return ("unreachable", False, False)


def scan(root=ROOT):
    buckets = {"both": [], "hyphen-only": [], "plain-only": [], "other-form": [], "runs-by-default": [],
               "test-file": [], "unreachable": [], "no-test": []}
    for name in sorted(os.listdir(root)):
        if not name.endswith(EXTS):
            continue
        path = os.path.join(root, name)
        if not os.path.isfile(path):
            continue
        got = classify(path)
        if got is None:
            continue
        bucket = got[0]
        buckets[bucket].append(name)
    return buckets


def report(buckets, show_list):
    both = buckets["both"]
    hy = buckets["hyphen-only"]
    pl = buckets["plain-only"]
    ot = buckets["other-form"]
    rd = buckets["runs-by-default"]
    tf = buckets["test-file"]
    un = buckets["unreachable"]
    no = buckets["no-test"]
    print("SELF-TEST FLAGS: %d script(s) scanned; %d take both spellings, %d take only --self-test, %d take only "
          "--selftest, %d take a third form (camelCase or a differently named flag), %d run their test when invoked "
          "with no flag, %d are suites invoked by their own name, %d have a self-test no flag reaches, %d have no "
          "self-test at all"
          % (len(both) + len(hy) + len(pl) + len(ot) + len(rd) + len(tf) + len(un) + len(no),
             len(both), len(hy), len(pl), len(ot), len(rd), len(tf), len(un), len(no)))
    if show_list:
        for label, names in (("BOTH", both), ("ONLY --self-test", hy), ("ONLY --selftest", pl),
                             ("THIRD FORM", ot), ("RUNS BY DEFAULT", rd), ("TEST FILES", tf), ("UNREACHABLE", un)):
            if not names:
                continue
            print("%s (%d):" % (label, len(names)))
            for n in names:
                print("  " + n)
    else:
        # The divergence is named by count here and by name under --list, because a lint that prints 300 lines
        # on a clean tree is a lint people stop reading, which is the failure this file is about.
        for label, names in (("ONLY --selftest", pl), ("UNREACHABLE", un)):
            if names:
                print("%s (%d): %s" % (label, len(names), ", ".join(names[:12]) + (" ..." if len(names) > 12 else "")))
    if un:
        print("FAIL: %d script(s) carry a self-test that neither --self-test nor --selftest reaches, so asking for "
              "it answers an unknown argument, which reads as a script with no test at all" % len(un))
        return 1
    print("ok: every script that has a self-test can be asked for it, by one spelling or both")
    return 0


def self_test():
    """Both directions on planted text, because a lint proved in one direction passes a tree that is wrong."""
    cases = [
        ("a case arm for --self-test", "case \"$1\" in\n  --self-test) x=1 ;;\nesac\n", True, False),
        ("a case arm for --selftest", "case \"$1\" in\n  --selftest) x=1 ;;\nesac\n", False, True),
        ("both arms", "  --selftest|--self-test) x=1 ;;\n", True, True),
        ("a python list entry", "if '--self-test' in sys.argv:\n", True, False),
        ("args.includes", "if (args.includes('--self-test')) {\n", True, False),
        ("a comment only, which is the defect", "#   usage: tool.sh [--self-test]\n", False, False),
        ("a usage line only", "   bash tool.sh --self-test\n", False, False),
    ]
    bad = 0
    for label, text, want_h, want_p in cases:
        got_h, got_p = wired(text, HYPHEN), wired(text, PLAIN)
        ok = (got_h == want_h and got_p == want_p)
        bad += 0 if ok else 1
        print("SELF-TEST flag lint: %-40s -> --self-test=%s --selftest=%s (want %s/%s) %s"
              % (label, got_h, got_p, want_h, want_p, "PASS" if ok else "FAIL"))
    # the bucket rule itself: a script with a test wired nowhere is the failure, one wired once is only named
    for label, text, want in (("a test no flag reaches", "echo 'SELF-TEST OK'\n", "unreachable"),
                              ("a test reached by one flag", "  --self-test) go ;;\necho 'SELF-TEST OK'\n", "hyphen-only"),
                              ("both flags", "  --selftest|--self-test) go ;;\n", "both"),
                              ("no test at all", "echo hello\n", "no-test")):
        tmp = os.path.join("/tmp", "lint-case.sh")
        with open(tmp, "w") as fh:
            fh.write(text)
        got = classify(tmp)[0]
        ok = got == want
        bad += 0 if ok else 1
        print("SELF-TEST flag lint: %-40s -> %s (want %s) %s" % (label, got, want, "PASS" if ok else "FAIL"))
    if bad:
        print("SELFTEST FAILED: %d case(s)" % bad)
        return 1
    print("SELFTEST OK: a flag in a comment does not count, one working spelling is named rather than failed, and a "
          "test no flag reaches fails")
    return 0


def main(argv):
    if HYPHEN in argv or PLAIN in argv:
        return self_test()
    return report(scan(), "--list" in argv)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
