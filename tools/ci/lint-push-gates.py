#!/usr/bin/env python3
"""A push gets the diff-scoped check; the whole-tree gate runs at release time and hourly.

Measured 2026-12-15: this repository created 148 runs in thirty minutes - 48 push, 30 workflow_run, 49
workflow_dispatch, 15 release, 6 schedule - from 29 pushed commits, while the account starts about 13 jobs at
once. Forty-five workflows trigger on push. At that ratio no arrangement that keeps a whole-tree gate on every
push can keep up with the pushes, and tonight it stopped keeping up entirely: push runs were queued for
fifteen minutes and the hourly full run for twenty.

The rule this lint enforces, in the tree's own terms:

  A workflow that triggers on push must either read the files the push changed (the pattern in
  hygiene-checks.yml: `github.event.before`, a diff, a changed-file list) or carry a hand-written entry in
  tools/ci/push-gates-debt.json saying why it still runs whole-tree work on every push.

A declaration is written by hand and is allowed to be short, which is the point: the debt file is the list of
workflows still to convert, and it can only shrink. A new whole-tree push gate fails this lint until someone
writes an entry for it, and that entry is a decision someone made rather than something the lint inferred.

Exit codes: 0 every push workflow is diff-scoped or declared; 1 an undeclared whole-tree push gate, or a
stale entry naming a workflow that no longer triggers on push; 3 the tree could not be read.

Usage:
  lint-push-gates.py [--root .] [--debt tools/ci/push-gates-debt.json]
  lint-push-gates.py --self-test
"""
import json
import os
import re
import sys

# What "reads the files the push changed" looks like in a workflow. Both markers are how hygiene-checks.yml
# does it: the event's base commit, and the file it writes the diff into.
DIFF_MARKERS = ("github.event.before", "changed.txt", "github.event.commits")


def push_triggered(text):
    """True when the workflow's `on:` block has a push trigger. A file that only mentions push in prose is not
    a push workflow, so this reads the on: block rather than grepping the whole file."""
    lines = text.split("\n")
    in_on = False
    for line in lines:
        if re.match(r"^on:\s*$", line):
            in_on = True
            continue
        if in_on:
            if re.match(r"^[A-Za-z_]", line):  # the next top-level key
                break
            if re.match(r"^\s+push:\s*$", line):
                return True
    return False


def diff_scoped(text):
    return any(m in text for m in DIFF_MARKERS)


def scan(root):
    d = os.path.join(root, ".github", "workflows")
    if not os.path.isdir(d):
        return None
    out = []
    for name in sorted(os.listdir(d)):
        if not (name.endswith(".yml") or name.endswith(".yaml")):
            continue
        path = os.path.join(d, name)
        with open(path, encoding="utf-8", errors="replace") as fh:
            text = fh.read()
        if push_triggered(text):
            out.append({"file": name, "diff_scoped": diff_scoped(text)})
    return out


def judge(workflows, debt):
    """The whole decision, with no filesystem in it, so the self-test can prove every branch."""
    declared = {e.get("file"): e for e in debt if isinstance(e, dict)}
    problems = []
    for w in workflows:
        if w["diff_scoped"]:
            continue
        if w["file"] not in declared:
            problems.append(
                f"{w['file']}: triggers on push and reads the whole tree, with no entry in the debt file. "
                f"A push gets the diff-scoped check; the whole-tree gate belongs to the release path and the hourly run."
            )
    push_files = {w["file"] for w in workflows}
    diff_files = {w["file"] for w in workflows if w["diff_scoped"]}
    for f in declared:
        if f not in push_files:
            problems.append(
                f"{f}: the debt file declares a whole-tree push gate, but this workflow no longer triggers on push. "
                f"Remove the entry: a declaration that outlives what it described is how the list stops shrinking."
            )
        elif f in diff_files:
            problems.append(
                f"{f}: the debt file declares a whole-tree push gate, but this workflow already reads the files the push "
                f"changed. The debt is paid; remove the entry so the list keeps meaning something."
            )
    return problems


def self_test():
    ok = True

    def case(label, workflows, debt, want):
        nonlocal ok
        got = judge(workflows, debt)
        if len(got) != want:
            ok = False
            print(f"self-test FAILED: {label} produced {len(got)} problem(s), expected {want}")
            for g in got:
                print(f"    {g}")

    case("a diff-scoped push workflow passes",
         [{"file": "a.yml", "diff_scoped": True}], [], 0)
    case("a whole-tree push workflow with no entry fails",
         [{"file": "b.yml", "diff_scoped": False}], [], 1)
    case("a whole-tree push workflow with an entry passes",
         [{"file": "b.yml", "diff_scoped": False}], [{"file": "b.yml", "reason": "conversion queued"}], 0)
    case("an entry for a workflow that no longer triggers on push fails",
         [{"file": "a.yml", "diff_scoped": True}], [{"file": "gone.yml", "reason": "x"}], 1)
    case("an entry for a diff-scoped workflow is stale and fails",
         [{"file": "a.yml", "diff_scoped": True}], [{"file": "a.yml", "reason": "x"}], 1)
    case("two offenders, one declared, fails once",
         [{"file": "b.yml", "diff_scoped": False}, {"file": "c.yml", "diff_scoped": False}],
         [{"file": "b.yml", "reason": "conversion queued"}], 1)

    # The trigger reader itself: a push inside a comment or a step is not a push trigger.
    for text, want, label in [
        ("on:\n  push:\n    branches: [main]\njobs:\n", True, "a push trigger"),
        ("on:\n  workflow_dispatch:\n  schedule:\n    - cron: '1 1 * * *'\njobs:\n", False, "no push trigger"),
        ("on:\n  workflow_dispatch:\n# a note about push\njobs:\n", False, "push mentioned in a comment below on:"),
        ("jobs:\n  x:\n    steps:\n      - run: echo push\n", False, "push inside a step"),
    ]:
        got = push_triggered(text)
        if got != want:
            ok = False
            print(f"self-test FAILED: {label} read as {got}, expected {want}")

    if not ok:
        print("self-test FAILED")
        return 1
    print("self-test: a diff-scoped push workflow passes, an undeclared whole-tree push gate fails, a declared "
          "one passes, an entry for a workflow that no longer triggers on push fails, and the trigger reader "
          "tells a push trigger from a comment or a step")
    return 0


def main(argv):
    root = "."
    debt_path = "tools/ci/push-gates-debt.json"
    i = 0
    while i < len(argv):
        if argv[i] == "--root":
            root = argv[i + 1]; i += 2
        elif argv[i] == "--debt":
            debt_path = argv[i + 1]; i += 2
        elif argv[i] == "--self-test":
            return self_test()
        else:
            print(f"unknown argument {argv[i]}")
            print(__doc__.split("Usage:")[1].strip())
            return 2
    workflows = scan(root)
    if workflows is None:
        print("COULD-NOT-RUN: there is no .github/workflows directory under the root given, so nothing was measured")
        return 3
    debt = []
    if os.path.exists(os.path.join(root, debt_path)):
        try:
            with open(os.path.join(root, debt_path), encoding="utf-8") as fh:
                debt = json.load(fh)
        except Exception as e:
            print(f"COULD-NOT-RUN: the debt file {debt_path} could not be read ({e}), so what is declared is unknown")
            return 3
    problems = judge(workflows, debt)
    n_diff = sum(1 for w in workflows if w["diff_scoped"])
    print(f"push gates: {len(workflows)} workflow(s) trigger on push; {n_diff} read the files the push changed; "
          f"{len(debt)} declared in the debt file")
    if problems:
        print(f"FAIL: {len(problems)} problem(s)")
        for p in problems:
            print(f"  {p}")
        return 1
    print("PASS: every push workflow reads the files the push changed, or is declared in the debt file with a reason")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
