#!/usr/bin/env python3
"""Fail when one workflow expression value is over GitHub's cap.

GitHub refuses a workflow at parse time when a single expression value exceeds 21,000 characters:
"Invalid Argument - failed to parse workflow: (Line: N, Col: M): Exceeded max expression length 21000".
A `with:` value that contains ${{ }} is one expression, so a long `script:` block passed to a composite
action counts in full. That is how alhayat-room-behaviours.yml stopped parsing on 2026-12-26 at 27,769
characters while every dispatch after 12:45 was refused and nothing in the log said why: the limit was
only ever discovered by a 422 at dispatch time, which is a limit nobody is watching.

The cap is 21,000. It lives here, next to the check that enforces it.
"""
import glob
import sys

CAP = 21000


def block_scalars(path):
    """Yield (key_line_number, key, text) for every YAML block scalar and long inline value."""
    lines = open(path, encoding="utf-8").read().split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if stripped.endswith("|") or stripped.endswith(">") or "| " in stripped or "> " in stripped:
            head = stripped.split(":", 1)[0]
            if ":" in stripped and (stripped.split(":", 1)[1].strip()[:1] in ("|", ">")):
                indent = len(line) - len(line.lstrip())
                j = i + 1
                body = []
                while j < len(lines) and (lines[j].strip() == "" or len(lines[j]) - len(lines[j].lstrip()) > indent):
                    body.append(lines[j])
                    j += 1
                yield i + 1, head.strip(), "\n".join(body)
                i = j
                continue
        if "${{" in line:
            yield i + 1, "inline", line
        i += 1


def main(argv):
    targets = argv[1:] or (
        sorted(glob.glob(".github/workflows/*.yml"))
        + sorted(glob.glob(".github/workflows/*.yaml"))
        + sorted(glob.glob(".github/actions/*/action.yml"))
    )
    checked = 0
    bad = []
    biggest = (0, "", 0, "")
    for path in targets:
        try:
            scalars = list(block_scalars(path))
        except FileNotFoundError:
            continue
        for line_no, key, text in scalars:
            if "${{" not in text:
                continue
            checked += 1
            size = len(text)
            if size > biggest[0]:
                biggest = (size, path, line_no, key)
            if size > CAP:
                bad.append((size, path, line_no, key))
    if bad:
        for size, path, line_no, key in sorted(bad, reverse=True):
            print("FAIL: %s:%d %s is %d characters, over the %d-character cap on one expression value"
                  % (path, line_no, key, size, CAP))
            print("      GitHub refuses the whole workflow at parse time, so every dispatch of it is refused too.")
            print("      Move the body into a file the step calls and keep only the inputs in the YAML.")
        return 1
    print("PASS: %d expression value(s) checked across %d file(s), none over the %d-character cap; "
          "largest is %d characters (%s:%d %s)"
          % (checked, len(targets), CAP, biggest[0], biggest[1], biggest[2], biggest[3]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
