#!/usr/bin/env python3
"""Workflow shell blocks that do not parse, and blocks that print PASS and exit non-zero.

Why this exists: on 31 Dec 2026 the majlis cut went red twice for the same reason. A check was replaced by slicing the
workflow text from its first FAIL line, which left the OLD block's trailing `exit 1` and `fi` under the new one - so the
script ran the check, printed PASS, then hit an unconditional exit. Nothing caught it, because a self-test that greps a
script's output cannot see its exit code.

The first version of this tool looked for the shape textually ("a `fi` followed by an `exit`") and produced 47 findings,
almost all of them correct code: a `fi` closing an inner if and an `exit "$rc"` after it is exactly how a careful step
ends. So the detector is `bash -n` instead - a leftover tail makes the block unparseable, which is a fact rather than a
guess, and it has no false positives. Measured: 0 syntax errors on the clean majlis workflow, and on a copy with the tail
put back it fails with "syntax error near unexpected token `fi'".

A second, softer report is kept because it is a different defect: a block that PRINTS a PASS line and then exits
non-zero. That one can also be a block running two independent checks and meaning either to fail, so it is reported for a
person to read, never as a failure of this tool.

Usage:
  workflow-block-syntax.py .github/workflows/*.yml
  workflow-block-syntax.py --self-test

Exit: 0 no syntax errors (soft findings do not change it), 1 a block does not parse, 3 nothing could be measured.
"""
import re
import subprocess
import sys

BLOCK_RE = re.compile(r"^(\s*)(?:-\s+)?(?:script|run):\s*\|\s*$")


def step_shell(lines, block_line):
    """The `shell:` of the step a block belongs to, or '' when the step declares none.

    A pwsh step is not a shell script, and running bash -n on one produces "syntax error near unexpected token
    `Test-Path'" - 488 of the first scan's findings were that, which is a number about PowerShell existing, not about
    broken workflows. The step is the nearest list item above the block.
    """
    for j in range(block_line - 1, max(block_line - 60, -1), -1):
        raw = lines[j]
        if re.match(r"^\s*-\s", raw) and not raw.strip().startswith("- name:"):
            pass
        m = re.match(r"^\s*shell:\s*(\S+)\s*$", raw)
        if m:
            return m.group(1)
        if re.match(r"^\s*-\s+(name|uses):", raw):
            return ""
    return ""


def blocks(text):
    """Every script:/run: block as (first_body_line_number, [lines], shell)."""
    lines = text.split("\n")
    out = []
    for i, line in enumerate(lines):
        m = BLOCK_RE.match(line)
        if not m:
            continue
        shell = step_shell(lines, i)
        base = len(m.group(1))
        body = []
        for j in range(i + 1, len(lines)):
            raw = lines[j]
            if raw.strip() and (len(raw) - len(raw.lstrip())) <= base:
                break
            body.append(raw)
        out.append((i + 2, body, shell))
    return out


def script_text(body):
    indent = min((len(l) - len(l.lstrip()) for l in body if l.strip()), default=0)
    return "\n".join(l[indent:] for l in body)


def syntax_error(body):
    p = subprocess.run(["bash", "-n"], input=script_text(body), text=True, capture_output=True)
    if p.returncode == 0:
        return None
    first = (p.stderr or "").strip().splitlines()
    return first[0] if first else "bash -n failed with no message"


def prints_pass_then_exits(body):
    """A PASS printed immediately before a non-zero exit.

    The first version asked only "does the block print PASS anywhere and end on a non-zero exit", and all 16 findings in
    this tree were the same false positive: a block that runs several checks, prints PASS inside one branch, and ends on
    `exit 1` after printing FAIL for a different one - which is correct code. The defect is narrower: the PASS line is the
    statement just before the exit, so nothing failed and the block still exits non-zero.
    """
    tail = [l.strip() for l in body if l.strip()]
    if len(tail) < 2:
        return False
    last, before = tail[-1], tail[-2]
    if not last.startswith("exit ") or last in ("exit 0", "exit 0;"):
        return False
    return before.startswith("echo") and "PASS" in before


SELF_CASES = [
    ("clean", """      script: |
        set -u
        if true; then
          echo "PASS: a thing"
        else
          echo "FAIL: a thing"
          exit 1
        fi
""", None),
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
""", "syntax"),
    ("a fi then a deliberate exit is fine", """      run: |
        set -euo pipefail
        if [ -f x ]; then
          echo "found it"
        fi
        exit "$rc"
""", None),
    ("prints PASS then exits non-zero", """      run: |
        echo "PASS: the first check"
        exit 1
""", "soft"),
]


def self_test():
    bad = 0
    for name, text, want in SELF_CASES:
        got_syntax = None
        got_soft = False
        for _, body, _shell in blocks(text):
            if syntax_error(body):
                got_syntax = "syntax"
            if prints_pass_then_exits(body):
                got_soft = True
        got = got_syntax if got_syntax else ("soft" if got_soft else None)
        if got != want:
            print("SELF-TEST FAIL: %s - expected %r, got %r" % (name, want, got))
            bad += 1
        else:
            print("SELF-TEST PASSED: %s - %r" % (name, got))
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
        print("usage: workflow-block-syntax.py <workflow.yml>... | --self-test")
        return 2
    errors = 0
    soft = 0
    checked = 0
    skipped = 0
    for path in paths:
        text = open(path, encoding="utf-8").read()
        for first, body, shell in blocks(text):
            if shell and shell not in ("bash", "sh", ""):
                skipped += 1
                continue
            checked += 1
            why = syntax_error(body)
            if why:
                print("FAIL: %s:%d - a shell block that does not parse: %s" % (path, first, why))
                errors += 1
            elif prints_pass_then_exits(body):
                print("REVIEW: %s:%d - this block prints a PASS line and its last statement exits non-zero; read it before touching it" % (path, first))
                soft += 1
    if checked == 0:
        print("COULD-NOT-RUN: no file in this scan carried a script: or run: block, so nothing was measured")
        return 3
    print("%d shell block(s) checked; %d do not parse; %d print PASS and exit non-zero (for a person to read); %d skipped as another shell"
          % (checked, errors, soft, skipped))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
