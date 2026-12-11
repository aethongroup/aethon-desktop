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
        try:
            text = open(path, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if line.lstrip().startswith(("//", "*", "#")):
                continue
            m = SHAPE.search(line)
            if m:
                hits.append((path, number, m.group(1), declared(text, m.group(1))))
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
    hits = scan([bad, good])
    if len(hits) != 1 or os.path.basename(hits[0][0]) != "bad.mjs":
        print(f"SELF-TEST FAIL: expected one hit in bad.mjs, got {[(h[0], h[1]) for h in hits]}")
        return 1
    if "published-versioncode.txt" not in (hits[0][3] or ""):
        print(f"SELF-TEST FAIL: the report does not name the file that was defaulted: {hits[0][3]!r}")
        return 1
    print("SELF-TEST PASS: the planted default is flagged, the file it defaulted is named, and the "
          "read-or-say-it-is-absent shape stays green")
    return 0


def main():
    if "--self-test" in sys.argv:
        return self_test()
    paths = []
    for root in ROOTS:
        if os.path.isdir(root):
            paths.extend(sources(root))
    return report(scan(paths), len(paths))


if __name__ == "__main__":
    sys.exit(main())
