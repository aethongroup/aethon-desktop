#!/usr/bin/env python3
"""A release event that fires another product's workflow is a publish waiting to happen.

Measured 2026-12-27: publishing the LUCID payload release lucide-payload-v1.10.171-vff79cd8 created a run titled
"PRISM desktop lucide-payload-v1.10.171-vff79cd8". It skipped, and it skipped for the right reason - prism-build-desktop.yml's
first job gates on startsWith(github.event.release.tag_name, 'prism-') and every later job depends on it - but nothing in the
repository says that, so the day someone adds a job without `needs:`, or drops the `if` to debug something, a foreign tag
publishes a product nobody asked for. This lint says it.

Two rules, one per kind of release-triggered workflow:

  1. A PRODUCT-SPECIFIC workflow (its first job's `if` mentions github.event.release.tag_name) must have EVERY other job
     reachable from that gate through `needs:`. A job that does not depend on the gate runs on a foreign tag.
  2. A workflow with no release-tag gate at all must SAY it is product-agnostic, with a marker comment
     `# release-trigger: any-product` in the file. Otherwise the missing gate is indistinguishable from a forgotten one.

Exit 0 clean, 1 a finding, 3 could not look (a workflow that will not parse).
"""
import glob
import os
import sys

try:
    import yaml
except ImportError:  # pragma: no cover
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow could be parsed")
    sys.exit(3)

MARKER = "# release-trigger: any-product"


def triggers(doc):
    on = doc.get("on") if isinstance(doc, dict) else None
    if on is None and isinstance(doc, dict):
        on = doc.get(True)  # PyYAML reads a bare `on:` as the boolean True
    if isinstance(on, str):
        return {on}
    if isinstance(on, list):
        return set(on)
    if isinstance(on, dict):
        return set(on.keys())
    return set()


def analyse(path):
    """-> (kind, findings, note). kind is 'specific', 'any-product' or 'not-release'."""
    try:
        doc = yaml.safe_load(open(path, encoding="utf-8"))
    except Exception as e:
        return "error", ["%s does not parse: %s" % (path, e)], ""
    if not isinstance(doc, dict):
        return "error", ["%s is not a workflow document" % path], ""
    if "release" not in triggers(doc):
        return "not-release", [], ""
    jobs = doc.get("jobs") or {}
    if not jobs:
        return "error", ["%s fires on release and has no jobs" % path], ""
    text = open(path, encoding="utf-8").read()
    gate = None
    for name, job in jobs.items():
        cond = str((job or {}).get("if") or "")
        if "release.tag_name" in cond:
            gate = name
            break
    if gate is None:
        if MARKER in text:
            return "any-product", [], ""
        return "ungated", [
            "%s fires on every published release and has no job that reads github.event.release.tag_name; "
            "if that is intended, say so with '%s'" % (os.path.basename(path), MARKER)
        ], ""
    # every job must reach the gate through needs
    reached = {gate}
    changed = True
    while changed:
        changed = False
        for name, job in jobs.items():
            if name in reached:
                continue
            needs = (job or {}).get("needs") or []
            needs = [needs] if isinstance(needs, str) else list(needs)
            if any(n in reached for n in needs):
                reached.add(name)
                changed = True
    findings = []
    for name, job in jobs.items():
        if name not in reached:
            needs = (job or {}).get("needs")
            findings.append(
                "%s: job '%s' does not depend on '%s' (needs=%r), so it runs on a tag that is not this product's"
                % (os.path.basename(path), name, gate, needs)
            )
    return "specific", findings, "gate job '%s'" % gate


def main(argv):
    if "--self-test" in argv:
        return self_test()
    root = argv[0] if argv else "."
    files = sorted(glob.glob(os.path.join(root, ".github", "workflows", "*.yml")))
    if not files:
        print("COULD-NOT-RUN: no workflows under %s/.github/workflows, so nothing was checked" % root)
        return 3
    bad = 0
    err = 0
    for f in files:
        kind, findings, note = analyse(f)
        if kind == "error":
            err += 1
            print("COULD-NOT-RUN: " + findings[0])
            continue
        if kind == "not-release":
            continue
        label = "any-product" if kind == "any-product" else kind
        print("%-46s %-12s %s" % (os.path.basename(f), label, note))
        for msg in findings:
            bad += 1
            print("FAIL: " + msg)
    if err:
        print("COULD-NOT-RUN: %d workflow(s) could not be read, so this lint did not finish" % err)
        return 3
    if bad:
        print("FAIL: %d release trigger(s) can fire work on a tag that is not theirs" % bad)
        return 1
    print("PASS: every release-triggered workflow is gated to its own tags, or says it is any-product")
    return 0


FIXTURES = {
    "gated.yml": """
name: gated
on:
  release:
    types: [published]
jobs:
  resolve:
    if: startsWith(github.event.release.tag_name, 'prism-')
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
  build:
    needs: resolve
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
""",
    "orphan.yml": """
name: orphan
on:
  release:
    types: [published]
jobs:
  resolve:
    if: startsWith(github.event.release.tag_name, 'prism-')
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
  publish:
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
""",
    "silent.yml": """
name: silent
on:
  release:
    types: [published]
jobs:
  check:
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
""",
    "declared.yml": """
# release-trigger: any-product
name: declared
on:
  release:
    types: [published]
jobs:
  check:
    runs-on: ubuntu-latest
    steps: [{run: 'true'}]
""",
}


def self_test():
    import tempfile

    cases = []
    with tempfile.TemporaryDirectory() as td:
        wf = os.path.join(td, ".github", "workflows")
        os.makedirs(wf)
        for name, body in FIXTURES.items():
            open(os.path.join(wf, name), "w", encoding="utf-8").write(body)
        # one at a time, so each case is its own question
        for name, want in [
            ("gated.yml", ("specific", 0)),
            ("orphan.yml", ("specific", 1)),
            ("silent.yml", ("ungated", 1)),
            ("declared.yml", ("any-product", 0)),
        ]:
            kind, findings, _ = analyse(os.path.join(wf, name))
            ok = kind == want[0] and len(findings) == want[1]
            cases.append((name, ok, "%s/%d" % (kind, len(findings)), "%s/%d" % want))
    bad = 0
    for name, ok, got, want in cases:
        if ok:
            print("ok   %s -> %s" % (name, got))
        else:
            bad += 1
            print("FAIL %s -> wanted %s, got %s" % (name, want, got))
    print("CASES RUN: %d" % len(cases))
    if bad:
        print("FAIL: release-trigger lint self-test: %d of %d cases did not behave" % (bad, len(cases)))
        return 1
    print("PASS: release-trigger lint self-test")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
