#!/usr/bin/env python3
"""Which workflows build a product with that product branch's own copy of the tooling?

Why this exists. On 2026-12-14 every fix to the shared desktop tooling - the after-install script, its marker,
the assembler - sat on main and reached exactly one product, because one workflow checked a product branch out
at the workspace root and assembled with the tooling that came with it. The .github sync fixed that product's
tag and not its build, and the run proved which: a deb built from the branch still carried electron-builder's
conditional postinst.

The question is mechanical, so it is a script and not a paragraph. A checkout that takes `ref:` from a workflow
input and does NOT set `path:` puts that branch's tree at the workspace root, which is where every later step
reads `tools/` from. A checkout with a `path:` puts the product in a subdirectory and the tooling still comes
from the job's own checkout of the repository at the run's commit.

Usage:
  python3 tools/ci/branch-tooling.py            # every job that assembles with a branch's own tooling
  python3 tools/ci/branch-tooling.py --self-test
Exit 0 always: this is a question, not a gate. A branch named here is a branch whose tooling is as old as the
branch, and that is a fact the next person should get in one command.
"""
import glob
import os
import sys
import tempfile

import yaml


def scan(paths):
    hits = []
    for p in paths:
        try:
            doc = yaml.safe_load(open(p))
        except Exception:  # noqa: BLE001
            continue
        if not isinstance(doc, dict):
            continue
        for job, body in (doc.get("jobs") or {}).items():
            if not isinstance(body, dict):
                continue
            for step in (body.get("steps") or []):
                if not isinstance(step, dict) or "uses" not in step:
                    continue
                if "actions/checkout" not in str(step["uses"]):
                    continue
                with_ = step.get("with") or {}
                ref = str(with_.get("ref", ""))
                if "inputs.ref" not in ref and "inputs.source_ref" not in ref:
                    continue
                if with_.get("path"):
                    continue
                hits.append((os.path.basename(p), job, ref))
    return hits


def self_test():
    d = tempfile.mkdtemp()
    bad = os.path.join(d, "root-checkout.yml")
    good = os.path.join(d, "path-checkout.yml")
    open(bad, "w").write("""on: [workflow_dispatch]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ inputs.ref }}
""")
    open(good, "w").write("""on: [workflow_dispatch]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ inputs.ref }}
          path: product
""")
    hits = scan([bad, good])
    ok = len(hits) == 1 and hits[0][0] == "root-checkout.yml"
    print("%s a root checkout of inputs.ref is named, a path: checkout is not (%d hit(s))" % ("PASS" if ok else "FAIL", len(hits)))
    return 0 if ok else 1


def main(argv):
    if argv and argv[0] == "--self-test":
        return self_test()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    paths = sorted(glob.glob(os.path.join(root, ".github/workflows/*.yml")))
    hits = scan(paths)
    if not hits:
        print("no workflow assembles with a product branch's own tooling: every checkout that takes a branch ref "
              "sets path:, so tools/ comes from the run's own commit")
        return 0
    print("%d job(s) put a branch's tree at the workspace root, so their tools/ is as old as the branch:" % len(hits))
    for w, j, ref in hits:
        print("  %-46s %-16s ref=%s" % (w, j, ref))
    print("a fix to the shared tooling reaches these only when the branch is synced from main")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
