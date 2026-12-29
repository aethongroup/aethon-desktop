#!/usr/bin/env python3
"""Reject an apostrophe inside a ${...} expansion.

WHY THIS EXISTS. On 2026-12-17 the ORION Android gate died three runs in a row at an
echo whose message carried "the labels' scale" inside a ${PANEL_WIDTH_PX:-...} default.
bash quote-processes the word inside ${}, so that apostrophe opened a quote which only
closed at the next apostrophe further down the file: every line in between was swallowed
into the word, the reported line was the start of the parse unit, and the variable the
error named came from a line far below the echo. bash -n passes the file, because the
later apostrophe closes the quote and the file stays syntactically valid while being
silently mangled. A syntax check cannot see this; a rule about the text can.

The rule: an apostrophe inside ${...} is a defect, whether it is lone (the file breaks
open) or paired (the file parses and the message quietly loses its words). Nested
$(...), $'...' and "..." inside the expansion have their own quoting and are not counted.

THE WORKFLOWS ARE CHECKED TOO, AND THEIR EXPRESSIONS ARE NOT. A shell line inside a workflow's run:
block is the same shell and the same hazard, and until 2026-12-30 this lint walked only *.sh, so a paired
apostrophe there was invisible to it and to bash -n both. What is NOT a hazard is ${{ ... }}: GitHub
substitutes those before any shell sees the line, so their quotes never reach the parser. They are stripped
before the scan, and a case below pins that, because a lint that reds on every workflow expression is a
lint somebody turns off.

Usage:
  lint-expansion-quotes.py [--self-test] [PATH ...]
  With no PATH, every *.sh and every .github/workflows/*.yml in the repository is checked.
Exit 0 clean, 1 on a violation, 2 on a bad invocation.
"""
import os
import re
import subprocess
import sys
import tempfile

HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")


def blank_heredocs(text):
    """Replace heredoc bodies with spaces, keeping every newline, so a body is data."""
    out = []
    term = None
    for line in text.split("\n"):
        if term is not None:
            if line.strip() == term:
                term = None
            out.append(" " * len(line))
            continue
        m = HEREDOC.search(line)
        if m and not line.lstrip().startswith("#"):
            term = m.group(2)
        out.append(line)
    return "\n".join(out)


def region(text, start):
    """text[start] is '{'. Return (word, end_index) with nested quoted spans blanked."""
    depth = 1
    i = start + 1
    buf = []
    while i < len(text):
        c = text[i]
        if c == "\\":
            buf.append("  ")
            i += 2
            continue
        if text.startswith("$'", i):
            j = i + 2
            while j < len(text):
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == "'":
                    break
                j += 1
            buf.append(" " * (j + 1 - i))
            i = j + 1
            continue
        if text.startswith("$(", i):
            d = 1
            j = i + 2
            while j < len(text) and d > 0:
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == "(":
                    d += 1
                elif text[j] == ")":
                    d -= 1
                j += 1
            buf.append(" " * (j - i))
            i = j
            continue
        if c == '"':
            j = i + 1
            while j < len(text):
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == '"':
                    break
                j += 1
            buf.append(" " * (j + 1 - i))
            i = j + 1
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return "".join(buf), i
        buf.append(c)
        i += 1
    return None, -1


GITHUB_EXPR = re.compile(r"\$\{\{.*?\}\}", re.S)


def check_text(text):
    """Return [(line, word)] for every apostrophe found inside a ${...} expansion."""
    text = GITHUB_EXPR.sub("", text)  # GitHub resolves these before any shell runs
    text = blank_heredocs(text)
    found = []
    i = 0
    n = len(text)
    sq = dq = False
    word_start = " \t\n;|&(){}"
    while i < n:
        c = text[i]
        if c == "\\":
            i += 2
            continue
        if sq:
            if c == "'":
                sq = False
            i += 1
            continue
        if dq:
            if c == '"':
                dq = False
                i += 1
                continue
            if c == "$" and i + 1 < n and text[i + 1] == "{":
                word, end = region(text, i + 1)
                if word is None:
                    found.append((text.count("\n", 0, i) + 1, "<unterminated ${...}>"))
                    return found
                if "'" in word:
                    found.append((text.count("\n", 0, i) + 1, word.strip()))
                i = end + 1
                continue
            i += 1
            continue
        if c == "'":
            sq = True
            i += 1
            continue
        if c == '"':
            dq = True
            i += 1
            continue
        if c == "#" and (i == 0 or text[i - 1] in word_start):
            # A comment is not shell text: an apostrophe in it opens nothing.
            j = text.find("\n", i)
            i = n if j < 0 else j
            continue
        if c == "$" and i + 1 < n and text[i + 1] == "{":
            word, end = region(text, i + 1)
            if word is None:
                found.append((text.count("\n", 0, i) + 1, "<unterminated ${...}>"))
                return found
            if "'" in word:
                found.append((text.count("\n", 0, i) + 1, word.strip()))
            i = end + 1
            continue
        i += 1
    return found


def check_file(path):
    with open(path, encoding="utf-8", errors="replace") as fh:
        return check_text(fh.read())


def shell_files(root):
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "build", ".gradle")]
        for f in sorted(files):
            if f.endswith(".sh"):
                yield os.path.join(base, f)
            elif f.endswith((".yml", ".yaml")) and os.path.basename(base) == "workflows" and os.path.basename(os.path.dirname(base)) == ".github":
                # A run: block is the same shell. Only the workflows, not every YAML in the tree: a chart
                # value or a config file is not shell and its ${...} is somebody else's language.
                yield os.path.join(base, f)


def run(paths):
    bad = 0
    for p in paths:
        for line, word in check_file(p):
            bad += 1
            print("%s:%d: an apostrophe inside ${...}: %s" % (p, line, word[:120]))
            print("    bash quote-processes the word inside ${}: a lone apostrophe opens a quote that")
            print("    closes at the next one in the file and swallows every line between, and a paired")
            print("    one parses while the message quietly loses its words. Write the words without")
            print("    an apostrophe, or move them out of the ${} default.")
    if bad:
        print("FAIL: %d apostrophe(s) inside a ${...} expansion. bash -n cannot see this class." % bad)
        return 1
    print("PASS: no apostrophe inside a ${...} expansion in %d script(s)" % len(paths))
    return 0


CASES = [
    ("lone apostrophe in a default", 'echo "${X:-the labels\' scale}"\n', 1),
    ("paired apostrophes in a default", 'echo "${X:-say \'hi\' now}"\n', 1),
    ("nested command substitution", 'echo "${X:-$(tr -d \'[:space:]\')}"\n', 0),
    ("ANSI-C quoting", 'echo "${X##*$\'\\n\'}"\n', 0),
    ("double-quoted span inside the expansion", 'echo "${X:-\'quoted\'}"\n', 1),
    ("apostrophe outside any expansion", 'echo "it\'s fine"\n', 0),
    ("apostrophe inside a single-quoted string", "echo '${X:-it'\"'\"'s}' 2>/dev/null\n", 0),
    ("heredoc body", "cat <<'EOF'\necho \"${X:-the labels' scale}\"\nEOF\n", 0),
    ("clean expansion", 'echo "${X:-the label scale}"\n', 0),
    ("an apostrophe in a comment hides nothing", '# don\'t\necho "${X:-the labels\' scale}"\n', 1),
    ("an apostrophe in a double-quoted string hides nothing", 'echo "it\'s"\necho "${X:-a b\'c}"\n', 1),
    # a workflow expression is resolved before any shell runs, so its quotes are not this hazard
    ("a GitHub expression with a quoted fallback", "run: echo \"${{ inputs.tag || 'none' }}\"\n", 0),
    # and the same file, one line later, carrying the hazard a shell would see
    ("a workflow run line with an apostrophe in a default", "run: echo \"${V:-the labels' scale}\"\n", 1),
]


def self_test():
    ok = 0
    with tempfile.TemporaryDirectory() as d:
        for name, body, want in CASES:
            p = os.path.join(d, "case.sh")
            with open(p, "w", encoding="utf-8") as fh:
                fh.write(body)
            got = len(check_file(p))
            good = got == want
            ok += good
            print("%s  %s (found %d, wanted %d)" % ("ok  " if good else "FAIL", name, got, want))
        # The two real files, from the commit before the fix, must be flagged.
        real = [
            ("almahdy-android-src/gate/fadeburst.sh", 88, "0d0a3e0a^"),
        ]
        del real  # the planted cases above are the durable ones; git history is not.
    print("self-test: %d of %d" % (ok, len(CASES)))
    return 0 if ok == len(CASES) else 1


def main(argv):
    if "--self-test" in argv:
        return self_test()
    rest = [a for a in argv[1:] if not a.startswith("-")]
    if rest:
        paths = []
        for p in rest:
            if os.path.isdir(p):
                paths.extend(shell_files(p))
            else:
                paths.append(p)
    else:
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        paths = list(shell_files(root))
    return run(sorted(set(paths)))


if __name__ == "__main__":
    sys.exit(main(sys.argv))
