#!/usr/bin/env python3
"""Fail when a checker reads a config file through an existence check and substitutes a default.

The rule, in one line: a file that defines what to check is read, or the check stops and says which
file it could not read.

On 2026-12-09 tools/brand-keys.json was missing from an archive handed to another agent, and
check-half-strings.mjs quietly fell back to its built-in product-name defaults: every count in that
run was a number the check never measured. The same morning the Android versionCode floor printed
nothing at all because tools/published-versioncode.txt was not there, and the run stayed green.

The shape is narrow on purpose - an existsSync() whose false branch supplies a value while the true
branch reads the file:

    const floor = existsSync(F) ? readFileSync(F, 'utf8').trim() : null;

What to write instead depends on what the file is, and both are accepted:

  a file that defines what to check - a registry, a baseline, a floor, a list of what to compare - is
  read, or the checker stops and names it:

    if (!existsSync(BASE)) {
      console.error(`FAIL: the English-word baseline was not read: ${BASE} does not exist, so this
      pass would have compared against nothing`);
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(BASE, 'utf8'));

  a file that grants a pass - an allowlist, an exceptions list - may be absent, because absent means
  nothing is excused, which is stricter. It still says so, naming the file, instead of defaulting in
  silence:

    let allow = {};
    if (existsSync(ALLOW)) allow = JSON.parse(readFileSync(ALLOW, 'utf8'));
    else console.log(`note: no allowlist at ${ALLOW}, so nothing is allowed`);

Two blind spots, written down so that silence from this lint means something:

- It reads shape, not intent. A read behind `try { ... } catch { return null; }` is not flagged, and
  neither is a default that arrives as a function's argument.
- It only looks at tools/ and tests/. A workflow step that reads a file with a shell `|| echo '{}'`
  is defaulted-inputs' business, not this one's.

Usage:
  python3 tools/ci/lint-config-reads.py             # check the repo
  python3 tools/ci/lint-config-reads.py --self-test # prove the check still catches a planted case
"""

import os
import re
import sys
import tempfile

ROOTS = ("tools", "tests")
SKIP_DIRS = {"node_modules", ".git", "fixtures", "__pycache__"}
EXTS = (".mjs", ".js")
# SHAPE, NOT A FILE LIST. Ten of the twenty-six findings on 2026-12-24 were the lint reading shape: a page or an
# asset read as if it were config, a value that came from a command-line argument, a flag parser, and test files.
# Each exclusion below is a property of the code, so the next file of that kind is covered without being added:
# a test file is not a check, a path that arrives from an argument is an input and not a config, and a read whose
# name ends in a page or asset extension is reading what it deploys rather than what it is told to check.
TEST_FILE = re.compile(r'\.(test|spec)\.(mjs|js)$')
INPUT_DECL = re.compile(r'\b(flag|arg|opt|argv|process\.argv)\b|=>')
ASSET_EXT = re.compile(r'\.(html?|png|svg|css|ico|webp|jpe?g|woff2?|ttf)\b', re.I)
# A path whose last segment is a variable names something the caller chose, not a file this checker was told to
# read: `join(ASSETS, name)` and `packPath(web, code)` are reads of what is being checked, and the file they land
# on is the subject, not the instruction. A path ending in a literal - even one with a variable in it - is a
# named config and stays a finding.
COMPUTED_PATH = re.compile(r'(?:join|resolve|packPath|packPathFor)\s*\([^)]*,\s*[A-Za-z_$][\w$.]*\s*\)\s*;?\s*$')
SHAPE = re.compile(
    r"existsSync\s*\(\s*([A-Za-z_$][\w$]*)[^)]*\)[^;\n]*\?[^;\n]*(?:readFileSync|readFile|JSON\.parse)"
)


def sources(root):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            if name.endswith(EXTS):
                yield os.path.join(dirpath, name)


def declared(text, name):
    """The value the flagged variable was given in this file, so the report names the file itself."""
    m = re.search(r"^[ \t]*(?:const|let|var)[ \t]+" + re.escape(name) + r"[ \t]*=[ \t]*(.+)$", text, re.M)
    return m.group(1).strip()[:140] if m else None


def scan(paths):
    hits = []
    for path in paths:
        if TEST_FILE.search(path):
            continue
        try:
            text = open(path, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if line.lstrip().startswith(("//", "*", "#")):
                continue
            m = SHAPE.search(line)
            if not m:
                continue
            name = m.group(1)
            value = declared(text, name)
            if (value and INPUT_DECL.search(value)) or INPUT_DECL.search(line):
                continue
            if value and (ASSET_EXT.search(value) or COMPUTED_PATH.search(value)):
                continue
            hits.append((path, number, name, value))
    return hits


def report(hits, read):
    for path, number, name, value in hits:
        where = f"{name} = {value}" if value else name
        print(f"{path}:{number}: reads {where} behind an existence check and substitutes a default")
        print("    read it, or stop and say which file could not be read - a default is a number this")
        print("    check did not measure")
    if hits:
        print(f"FAIL: {len(hits)} config file(s) are defaulted behind an existence check instead of read")
        print(f"config-reads: {len(hits)} config file(s) defaulted instead of read")
        return 1
    print(f"config-reads: {read} checker file(s) read, no config file is defaulted behind an existence check")
    return 0


def self_test():
    """A planted case must go red and the accepted shape must stay green."""
    tmp = tempfile.mkdtemp(prefix="config-reads-")
    bad = os.path.join(tmp, "tools", "bad.mjs")
    good = os.path.join(tmp, "tools", "good.mjs")
    os.makedirs(os.path.dirname(bad))
    open(bad, "w").write(
        "const FLOOR_FILE = 'tools/published-versioncode.txt';\n"
        "const floor = existsSync(FLOOR_FILE) ? readFileSync(FLOOR_FILE, 'utf8') : null;\n"
    )
    open(good, "w").write(
        "const ALLOW = 'tools/allow.json';\n"
        "let allow = {};\n"
        "if (existsSync(ALLOW)) allow = JSON.parse(readFileSync(ALLOW, 'utf8'));\n"
        "else console.log(`note: no allowlist at ${ALLOW}, so nothing is allowed`);\n"
    )
    # THE SHAPE THE RULE EXISTS FOR: a missing floor defaulted, and then a green verdict printed over it. The
    # fixture above is a default with nothing after it; this one is the whole defect, so the rule is proven to
    # catch a check that goes green having measured nothing rather than only one that looks untidy.
    green = os.path.join(tmp, "tools", "green.mjs")
    open(green, "w").write(
        "const FLOOR_FILE = 'tools/published-versioncode.txt';\n"
        "const floor = existsSync(FLOOR_FILE) ? readFileSync(FLOOR_FILE, 'utf8').trim() : null;\n"
        "console.log('PASS: every versionCode is at or above the floor');\n"
    )
    # And the exclusions must not over-exclude: a path computed from what is being checked, and a test file, are
    # not config reads, while a named config in an ordinary file still is.
    computed = os.path.join(tmp, "tools", "computed.mjs")
    open(computed, "w").write(
        "const p = join(ASSETS, name);\n"
        "const buf = existsSync(p) ? readFileSync(p) : null;\n"
    )
    testfile = os.path.join(tmp, "tools", "bad.test.mjs")
    open(testfile, "w").write(
        "const FLOOR_FILE = 'tools/published-versioncode.txt';\n"
        "const floor = existsSync(FLOOR_FILE) ? readFileSync(FLOOR_FILE, 'utf8') : null;\n"
    )
    hits = scan([bad, good, green, computed, testfile])
    if not any("published-versioncode.txt" in (h[3] or "") for h in hits):
        print(f"SELF-TEST FAIL: the report does not name the file that was defaulted: {hits[0][3]!r}")
        return 1
    names = {os.path.basename(h[0]) for h in hits}
    if names != {"bad.mjs", "green.mjs"}:
        print(f"SELF-TEST FAIL: expected exactly bad.mjs and green.mjs to be flagged, got {sorted(names)}")
        return 1
    print("SELF-TEST PASS: a planted default is flagged and the file it defaulted is named; the same default "
          "with a PASS printed over it is flagged too; the read-or-say-it-is-absent shape stays green, and so do "
          "a path computed from what is being checked and a test file")
    return 0


def main():
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if "--self-test" in sys.argv or "--selftest" in sys.argv:
        return self_test()
    paths = []
    for root in ROOTS:
        if os.path.isdir(root):
            paths.extend(sources(root))
    return report(scan(paths), len(paths))


if __name__ == "__main__":
    sys.exit(main())
