#!/usr/bin/env python3
"""A key under `with:` at a local action call must be an input that action declares.

WHY. On 2026-12-25 almahdy-android.yml passed `arch: x86_64` to `./.github/actions/android-emu`, and
that action declares no `arch` input: it hardcodes `arch: x86_64` when it calls its own nested action.
GitHub ignores an undeclared input and prints a warning nobody reads, so the line configured nothing
while reading as a choice a person had made about the ABI. That is the same class as a baseline key
that names a position instead of the thing: a value that looks like it decides something and does not.

WHAT IT CHECKS. Every step in .github/workflows/*.yml whose `uses:` starts with "./" resolves to a
directory with an action.yml (or action.yaml), and every key under that step's `with:` must be named in
that file's `inputs:`. A key that is not is a finding, named by workflow, job, step and key.

WHAT IT DOES NOT CHECK, so a green is not read as more than it is. It does not check the inputs of a
remote action (that would need the network), it does not check that a declared input is USED inside the
action, and it does not check `env:` or `secrets:`. A local action with no action.yml is COULD-NOT-RUN
for that call: an action whose inputs cannot be read is not an action with no inputs.

Endings: 0 every key is declared, 1 a key is not declared and is named, 3 a local action could not be
read (or the tree has no workflows to check).
"""
import glob
import json
import os
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BASELINE = os.path.join(HERE, "local-action-inputs-baseline.json")


def declared_inputs(action_dir):
    """(set of input names, path read) or (None, why not)."""
    for name in ("action.yml", "action.yaml"):
        path = os.path.join(action_dir, name)
        if os.path.isfile(path):
            try:
                with open(path, encoding="utf-8") as fh:
                    doc = yaml.safe_load(fh) or {}
            except Exception as exc:
                return None, "%s could not be parsed: %s" % (os.path.relpath(path, ROOT), exc)
            ins = doc.get("inputs") or {}
            return set(ins), os.path.relpath(path, ROOT)
    return None, "there is no action.yml in %s" % os.path.relpath(action_dir, ROOT)


def steps_of(doc):
    for job_id, job in (doc.get("jobs") or {}).items():
        for step in (job.get("steps") or []):
            if isinstance(step, dict):
                yield job_id, step


def scan(root):
    findings, unreadable, checked = [], [], 0
    files = sorted(glob.glob(os.path.join(root, ".github", "workflows", "*.yml")))
    if not files:
        return None, None, None
    for path in files:
        rel = os.path.relpath(path, root)
        try:
            with open(path, encoding="utf-8") as fh:
                doc = yaml.safe_load(fh) or {}
        except Exception as exc:
            unreadable.append("%s could not be parsed: %s" % (rel, exc))
            continue
        for job_id, step in steps_of(doc):
            uses = str(step.get("uses") or "").strip()
            if not uses.startswith("./"):
                continue
            action_dir = os.path.join(root, uses[2:])
            names, where = declared_inputs(action_dir)
            label = str(step.get("name") or step.get("id") or "a step with no name")
            if names is None:
                unreadable.append("%s job %s step %r: %s" % (rel, job_id, label, where))
                continue
            for key in (step.get("with") or {}):
                checked += 1
                if key not in names:
                    findings.append({"workflow": rel, "job": job_id, "step": label, "key": key,
                                     "action": uses, "declares": where})
    return findings, unreadable, checked


def key_of(f):
    return "%s|%s|%s|%s" % (f["workflow"], f["job"], f["step"], f["key"])


def load_baseline():
    if not os.path.isfile(BASELINE):
        return {}
    with open(BASELINE, encoding="utf-8") as fh:
        return (json.load(fh) or {}).get("carried") or {}


def report(findings, unreadable, checked):
    carried = load_baseline()
    new = [f for f in findings if key_of(f) not in carried]
    stale = [k for k in carried if k not in {key_of(f) for f in findings}]
    if unreadable:
        print("COULD-NOT-RUN: %d local action call(s) could not be read, so their inputs are unknown:" % len(unreadable))
        for u in unreadable:
            print("       %s" % u)
        return 3
    if new:
        print("FAIL: %d of %d key(s) under with: at a local action call are not inputs of that action:" % (len(new), checked))
        for f in new:
            print("       %s job %s step %r: %r is not an input of %s (its inputs are in %s)"
                  % (f["workflow"], f["job"], f["step"], f["key"], f["action"], f["declares"]))
        print("       Either declare the input in the action and use it, or delete the line: a value that")
        print("       decides nothing reads as a choice somebody made.")
        return 1
    if stale:
        print("stale: %d carried key(s) no longer appear, so their lines can be deleted:" % len(stale))
        for k in stale:
            print("       %s" % k)
    print("all %d key(s) under with: at a local action call are inputs the action declares" % checked)
    return 0


def self_test():
    import tempfile
    cases = []

    def build(tmp, workflow, action_inputs=None, action_body=None):
        wf = os.path.join(tmp, ".github", "workflows")
        os.makedirs(wf, exist_ok=True)
        if workflow is not None:
            with open(os.path.join(wf, "t.yml"), "w", encoding="utf-8") as fh:
                fh.write(workflow)
        act = os.path.join(tmp, ".github", "actions", "thing")
        os.makedirs(act, exist_ok=True)
        if action_inputs is not None or action_body is not None:
            with open(os.path.join(act, "action.yml"), "w", encoding="utf-8") as fh:
                fh.write(action_body if action_body is not None else
                         "name: thing\ninputs:\n" + "".join("  %s:\n    required: false\n" % i for i in action_inputs)
                         + "runs:\n  using: composite\n  steps: []\n")

    def case(name, workflow, want, needle="", action_inputs=("alpha",), action_body=None, no_action=False):
        with tempfile.TemporaryDirectory() as tmp:
            build(tmp, workflow, None if no_action else action_inputs, action_body)
            f, u, c = scan(tmp)
            got = 3 if (f is None or u) else (1 if f else 0)
            text = " ".join([("%s|%s|%s|%s" % (x["workflow"], x["job"], x["step"], x["key"])) for x in (f or [])]) + " ".join(u or [])
            if got != want:
                cases.append((False, "%s -> exit %d, wanted %d (%s)" % (name, got, want, text[:160])))
            elif needle and needle not in text:
                cases.append((False, "%s -> exit %d, but not naming %r: %s" % (name, got, needle, text[:160])))
            else:
                cases.append((True, "%s -> exit %d" % (name, got)))

    ok_wf = ("on: workflow_dispatch\njobs:\n  b:\n    runs-on: ubuntu-latest\n    steps:\n"
             "      - name: do it\n        uses: ./.github/actions/thing\n        with:\n          alpha: 1\n")
    case("a key the action declares passes", ok_wf, 0)
    case("a key the action does not declare is refused by name",
         ok_wf.replace("alpha: 1", "alpha: 1\n          arch: x86_64"), 1, "arch")
    case("a remote action is not checked",
         "on: workflow_dispatch\njobs:\n  b:\n    runs-on: ubuntu-latest\n    steps:\n"
         "      - uses: actions/checkout@v4\n        with:\n          whatever: 1\n", 0)
    case("a local action with no action.yml is could-not-run, not a pass",
         ok_wf, 3, no_action=True)
    case("an action that declares no inputs refuses every key",
         ok_wf, 1, "alpha", action_body="name: thing\nruns:\n  using: composite\n  steps: []\n")
    case("no workflows at all is could-not-run", None, 3)
    bad = [c for c in cases if not c[0]]
    for good, line in cases:
        print(("PASS self-test: " if good else "FAIL self-test: ") + line)
    if bad:
        print("SELF-TEST FAILED: %d of %d cases did not behave" % (len(bad), len(cases)))
        return 1
    print("SELF-TEST PASS: %d cases - a declared key passes, an undeclared key is refused by name, a "
          "remote action is not checked, an action with no action.yml is COULD-NOT-RUN, and a tree with "
          "no workflows is COULD-NOT-RUN" % len(cases))
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    root = ROOT
    if "--root" in argv:
        root = argv[argv.index("--root") + 1]
    findings, unreadable, checked = scan(root)
    if findings is None:
        print("COULD-NOT-RUN: there are no workflows under %s/.github/workflows, so nothing was measured" % root)
        return 3
    return report(findings, unreadable, checked)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
