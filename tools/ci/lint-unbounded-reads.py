#!/usr/bin/env python3
"""Refuse a new read that has no deadline.

A fetch with no signal does not fail slowly, it hangs, and a hung step holds the concurrency group
that everything behind it needs. Measured twice on 2026-12-17: one page read in check-version-docs.mjs
with no deadline held downloads-page.yml for twelve minutes and kept the hub's update route answering
the previous version, and 22 of the 23 reads in derive-downloads.mjs had no deadline at all.

So this is a ratchet, not a sweep. A script a workflow step runs may carry no more unbounded reads
than tools/ci/unbounded-reads-allowlist.txt says it carries. A new one fails here; a script that
drops one is asked to lower its number in the same change. The list names the worst offenders rather
than only counting them, because the file that held the queue today was one of them.

    python3 tools/ci/lint-unbounded-reads.py
    python3 tools/ci/lint-unbounded-reads.py --self-test
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
ALLOW_REL = "tools/ci/unbounded-reads-allowlist.txt"

# A workflow step that runs a script of ours: the script is what actually reads the URL.
INVOKE = re.compile(r"(?:bash|sh|node|python3)\s+(tools/[\w./-]+\.(?:sh|mjs|js|py))")


def workflow_text(root):
    out = []
    for dirpath, _dirnames, filenames in os.walk(os.path.join(root, ".github", "workflows")):
        for name in sorted(filenames):
            if name.endswith((".yml", ".yaml")):
                with open(os.path.join(dirpath, name), encoding="utf-8", errors="replace") as fh:
                    out.append(fh.read())
    return "\n".join(out)


def invoked_scripts(root):
    found = set()
    for m in INVOKE.finditer(workflow_text(root)):
        found.add(m.group(1))
    return sorted(found)


def joined(text):
    return re.sub(r"\\\n\s*", " ", text)


def without_py_literals(text):
    """The same text with Python comments and string literals blanked out.

    A linter quotes the patterns it looks for, and its self-test writes those patterns into fixture
    strings: `fetch(`, `urlopen(`, `curl`. Read as source, those literals are indistinguishable from a
    real read, so this ratchet used to report on its own file and on every other linter that quotes a
    pattern - a check reporting on itself instead of on the thing. Blanking the literals and comments
    keeps every real call, which is code, and drops every quoted one, which is not. Measured
    2026-12-19: this file's own count fell from 7 to 0 and its real reads were untouched.
    """
    import io
    import tokenize
    lines = text.split("\n")
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(text).readline))
    except Exception:
        return text
    for tok in tokens:
        if tok.type not in (tokenize.COMMENT, tokenize.STRING):
            continue
        (srow, scol), (erow, ecol) = tok.start, tok.end
        if srow == erow:
            line = lines[srow - 1]
            lines[srow - 1] = line[:scol] + " " * (ecol - scol) + line[ecol:]
        else:
            lines[srow - 1] = lines[srow - 1][:scol]
            for row in range(srow, erow - 1):
                lines[row] = " " * len(lines[row])
            lines[erow - 1] = " " * ecol + lines[erow - 1][ecol:]
    return "\n".join(lines)


def without_line_comments(text):
    """The same text with whole-line comments blanked out.

    A comment that explains a read ("plain curl of /build.json answered the previous deploy's id") is
    not a read, and neither is a line of prose that shows the call being discussed. Only whole-line
    comments are blanked: a trailing # or // can sit inside a URL, and blanking from there would hide
    real arguments.
    """
    out = []
    for line in text.split("\n"):
        stripped = line.lstrip()
        out.append(" " * len(line) if stripped.startswith(("#", "//")) else line)
    return "\n".join(out)


def count_unbounded(path):
    """How many reads in this file can wait forever.

    node: a fetch(...) whose own call carries no signal. python: urlopen/requests without a timeout.
    shell: a curl with neither --max-time nor -m.
    """
    with open(path, encoding="utf-8", errors="replace") as fh:
        s = joined(fh.read())
    if path.endswith(".py"):
        s = joined(without_py_literals(s))
    elif path.endswith((".sh", ".mjs", ".js")):
        s = joined(without_line_comments(s))
    n = 0
    for m in re.finditer(r"\bfetch\(", s):
        depth = 0
        i = m.end() - 1
        while i < len(s):
            if s[i] == "(":
                depth += 1
            elif s[i] == ")":
                depth -= 1
                if depth == 0:
                    break
            i += 1
        call = s[m.start():i + 1]
        if "signal" not in call:
            n += 1
    for m in re.finditer(r"urlopen\(([^)]*)\)", s):
        if "timeout" not in m.group(1):
            n += 1
    for m in re.finditer(r"(?:^|[;&|]\s*|\$\(\s*|\s)curl\b([^\n;|&]*)", s):
        args = m.group(1)
        if "--max-time" in args or "--connect-timeout" in args or re.search(r"(?:^|\s)-m\s", args):
            continue
        n += 1
    return n


def read_allowlist(path):
    listed = {}
    if not os.path.isfile(path):
        raise SystemExit("FAIL: no allowlist at %s - a ratchet with no list cannot say what is carried" % path)
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split(None, 2)
            if len(parts) < 3:
                raise SystemExit("FAIL: %s line %r is not '<path> <count> <reason>'" % (path, line))
            name, count, reason = parts
            try:
                listed[name] = (int(count), reason)
            except ValueError:
                raise SystemExit("FAIL: %s line %r has a count that is not a number" % (path, line))
    if not listed:
        raise SystemExit("FAIL: %s lists nothing" % path)
    return listed


def run(root, allow_path):
    scripts = invoked_scripts(root)
    if not scripts:
        print("FAIL: no workflow step in %s runs a script of ours, so this check measured nothing" % root)
        return 1
    try:
        listed = read_allowlist(allow_path)
    except SystemExit as e:
        print(str(e))
        return 1
    measured = 0
    carried = 0
    failures = []
    for rel in scripts:
        path = os.path.join(root, rel)
        if not os.path.isfile(path):
            continue  # a path named in a comment, not a script this tree has
        measured += 1
        got = count_unbounded(path)
        if got == 0:
            if rel in listed:
                failures.append("%s has no unbounded read left but is still listed - lower the ratchet "
                                "in the same change that fixed it" % rel)
            continue
        if rel not in listed:
            failures.append("%s has %d read(s) with no deadline and is not in the allowlist - give it "
                            "one (a signal, a --max-time) or add it with a reason" % (rel, got))
            continue
        want, _reason = listed[rel]
        if got > want:
            failures.append("%s now has %d read(s) with no deadline, the list allows %d - a new one was "
                            "added" % (rel, got, want))
        carried += got
    for why in failures:
        print("FAIL: " + why)
    print("%d script(s) run from workflow steps, %d read(s) with no deadline carried by %d allowlisted "
          "file(s), %d problem(s)" % (measured, carried, len(listed), len(failures)))
    return 1 if failures else 0


def self_test():
    """Prove the ratchet bites: a new unbounded read fails, and so does a count above the list."""
    passes = fails = 0

    def case(name, ok, detail=""):
        nonlocal passes, fails
        if ok:
            passes += 1
            print("PASS " + name)
        else:
            fails += 1
            print("FAIL " + name + " -> " + detail)

    def fixture(body, allow_line):
        root = tempfile.mkdtemp(prefix="unbounded-")
        os.makedirs(os.path.join(root, ".github", "workflows"))
        os.makedirs(os.path.join(root, "tools", "ci"))
        with open(os.path.join(root, ".github", "workflows", "w.yml"), "w", encoding="utf-8") as fh:
            fh.write("jobs:\n  a:\n    steps:\n      - run: node tools/ci/reader.mjs\n")
        with open(os.path.join(root, "tools", "ci", "reader.mjs"), "w", encoding="utf-8") as fh:
            fh.write(body)
        allow = os.path.join(root, "allow.txt")
        with open(allow, "w", encoding="utf-8") as fh:
            fh.write("# test list\n" + allow_line)
        return root, allow

    root, allow = fixture("const r = await fetch('https://x');\n", "")
    case("a new unbounded read fails", run(root, allow) == 1)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("const r = await fetch('https://x', { signal: AbortSignal.timeout(1) });\n",
                          "tools/ci/other.mjs 1 a file this case does not have\n")
    case("a read with a deadline passes", run(root, allow) == 0)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("await fetch('https://x');\nawait fetch('https://y');\n",
                          "tools/ci/reader.mjs 1 carried over\n")
    case("more unbounded reads than the list allows fails", run(root, allow) == 1)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("curl -s https://x\n", "")
    case("a curl with no deadline fails", run(root, allow) == 1)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("curl -s --max-time 5 https://x\n",
                          "tools/ci/other.mjs 1 a file this case does not have\n")
    case("a curl with a deadline passes", run(root, allow) == 0)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("await fetch('https://x', { signal: s });\n",
                          "tools/ci/reader.mjs 1 fixed earlier\n")
    case("a fixed file still on the list fails", run(root, allow) == 1)
    shutil.rmtree(root, ignore_errors=True)

    root, allow = fixture("await fetch('https://x');\n", "")
    os.remove(os.path.join(root, "tools", "ci", "reader.mjs"))
    case("a tree whose script is missing measures nothing rather than passing", run(root, allow) == 1)
    shutil.rmtree(root, ignore_errors=True)

    print("RESULT pass=%d fail=%d" % (passes, fails))
    return 1 if fails else 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    root = REPO
    allow = os.path.join(REPO, ALLOW_REL)
    for i, a in enumerate(argv):
        if a == "--root" and i + 1 < len(argv):
            root = argv[i + 1]
        if a == "--allow" and i + 1 < len(argv):
            allow = argv[i + 1]
    return run(root, allow)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
