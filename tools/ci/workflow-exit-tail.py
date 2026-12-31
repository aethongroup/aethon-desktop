#!/usr/bin/env python3
"""A shell block that prints PASS and still exits non-zero.

Why this exists: on 31 Dec 2026 the majlis cut went red twice for the same reason. A check was replaced by slicing the
workflow text from the first FAIL line, which left the OLD block's trailing `exit 1` and `fi` under the new one - so the
script ran the check, printed PASS, and then hit an unconditional exit 1. Both times the app was right and the step was
red, and both times nothing caught it, because a self-test that greps a script's output cannot see its exit code.

What this checks, in a workflow's `script: |` block:
  1. a line `fi` immediately followed, at the same or deeper indentation, by a line starting `exit ` - the exact shape a
     leftover tail makes;
  2. the block's last statement is not an unconditional `exit` - the same defect, one line further down.

Usage:
  workflow-exit-tail.py .github/workflows/majlis-android.yml
  workflow-exit-tail.py --self-test

Exit codes: 0 clean, 1 findings, 3 could not run (no script block found).
"""
import re
import sys

FINDING_TAIL = "a 'fi' is followed by an unconditional 'exit', which is the shape a replaced block's leftover tail makes"
FINDING_LAST = "the block's last statement is an unconditional 'exit', so every verdict printed above it is overridden"


def script_blocks(text):
    """Every `script: |` block in the file, as (start_line_number, [lines])."""
    lines = text.split("\n")
    blocks = []
    for i, line in enumerate(lines):
        m = re.match(r"^(\s*)(?:-\s+)?script:\s*\|\s*$", line)
        if not m:
            continue
        base = len(m.group(1))
        body = []
        for j in range(i + 1, len(lines)):
            raw = lines[j]
            if raw.strip() and (len(raw) - len(raw.lstrip())) <= base:
                break
            body.append(raw)
        blocks.append((i + 2, body))
    return blocks


def findings(body, first_line):
    out = []
    for k, raw in enumerate(body):
        stripped = raw.strip()
        if stripped != "fi":
            continue
        indent = len(raw) - len(raw.lstrip())
        for nxt in body[k + 1:]:
            if not nxt.strip():
                continue
            if nxt.strip().startswith("exit "):
                nind = len(nxt) - len(nxt.lstrip())
                if nind >= indent:
                    out.append((first_line + k + 1, FINDING_TAIL))
            break
    tail = [l for l in body if l.strip()]
    if tail and tail[-1].strip().startswith("exit "):
        out.append((first_line + len(body) - 1, FINDING_LAST))
    return out


SELF_CASES = [
    ("clean", """      script: |
        set -u
        if true; then
          echo "PASS: a thing"
        else
          echo "FAIL: a thing"
          exit 1
        fi
""", 0),
    ("leftover tail", """      script: |
        set -u
        if true; then
          echo "PASS: a thing"
        else
          echo "FAIL: a thing"
          exit 1
        fi
          exit 1
        fi
""", 1),
    ("block ends on an exit", """      script: |
        set -u
        echo "PASS: a thing"
        exit 1
""", 1),
]


def self_test():
    bad = 0
    for name, text, want in SELF_CASES:
        blocks = script_blocks(text)
        if not blocks:
            print("SELF-TEST FAIL: %s - no script block was found in the fixture" % name)
            bad += 1
            continue
        got = []
        for first_line, body in blocks:
            got.extend(findings(body, first_line))
        if len(got) != want:
            print("SELF-TEST FAIL: %s - expected %d finding(s), got %d: %s" % (name, want, len(got), got))
            bad += 1
        else:
            print("SELF-TEST PASSED: %s - %d finding(s)" % (name, want))
    if bad:
        print("SELF-TEST FAILED: %d of %d cases" % (bad, len(SELF_CASES)))
        return 1
    print("SELF-TEST PASSED: %d of %d cases" % (len(SELF_CASES), len(SELF_CASES)))
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    paths = [a for a in argv[1:] if not a.startswith("-")]
    if not paths:
        print("usage: workflow-exit-tail.py <workflow.yml>... | --self-test")
        return 2
    total = 0
    checked = 0
    for path in paths:
        text = open(path, encoding="utf-8").read()
        blocks = script_blocks(text)
        if not blocks:
            print("COULD-NOT-RUN: %s carries no 'script: |' block, so nothing was checked" % path)
            return 3
        for first_line, body in blocks:
            checked += 1
            for line_no, why in findings(body, first_line):
                print("FAIL: %s:%d - %s" % (path, line_no, why))
                total += 1
    if total:
        print("FAILED: %d finding(s) across %d script block(s) - a step that prints PASS and exits non-zero is the trap this looks for" % (total, checked))
        return 1
    print("PASSED: %d script block(s) checked; none ends on an unconditional exit and no 'fi' is followed by one" % checked)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
