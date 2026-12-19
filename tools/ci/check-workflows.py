#!/usr/bin/env python3
"""Refuse a workflow file GitHub will refuse.

Twice tonight a workflow was pushed with invalid YAML and GitHub answered with a run that has no job at all -
which reads exactly like a run still sitting in the queue. One was an indented comment inside a `run: |`
block; the other class this catches is a duplicate key, which PyYAML accepts silently and GitHub rejects.

  check-workflows.py [file ...]      no arguments: every .github/workflows/*.yml in this repository
Exit 0 every file parses, 1 a file GitHub would refuse, 3 nothing to check.

It also refuses a step that empties the working tree unless it is the last step of its job. On 2026-12-19 the
CORTEX 5.87.7 Windows job ran its evidence-branch step (`git checkout --orphan`, `git rm -rf .`) and then the
secret-guard assertion after it, which found no tools/ci/require-secret.sh to run and died at exit 127 - on a
finished installer whose every product check had passed. Reordering fixes that run and nothing else: the trap is
that a step which can delete the tree is one line from whatever anyone appends. So the rule is structural, the
evidence branch belongs in its own job, and this refuses the shape instead of relying on a comment saying so.
"""
import glob
import re
import sys

try:
    import yaml
except ImportError:
    print("CANNOT MEASURE: PyYAML is not installed, so no workflow was checked")
    sys.exit(3)


class Strict(yaml.SafeLoader):
    """A loader that refuses a duplicate key instead of keeping the last one."""


def _no_duplicates(loader, node, deep=False):
    seen = set()
    for key_node, _ in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping", node.start_mark,
                "found a duplicate key %r - GitHub refuses the workflow, and a parser that keeps the last one "
                "would say it is fine" % (key,), key_node.start_mark)
        seen.add(key)
    return yaml.SafeLoader.construct_mapping(loader, node, deep)


Strict.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _no_duplicates)

# What empties a working tree. `git rm -rf .` and `git checkout --orphan` are the pair that produced the 127;
# `git clean -fd` and a bare `rm -rf .` are the same act written three other ways, so all of them count.
TREE_WIPE = re.compile(r"git\s+rm\s+-rf\s+[.\"']|git\s+checkout\s+--orphan|git\s+clean\s+-[a-z]*f|rm\s+-rf?\s+[.\"'](\s|$)")


def wipe_after_wipe(doc):
    """[(job, wiping step, the steps that follow it)] for every step list where a wipe is not last."""
    found = []
    for job_name, job in (doc.get("jobs") or {}).items():
        steps = (job or {}).get("steps") or []
        if not isinstance(steps, list):
            continue
        last = -1
        for i, step in enumerate(steps):
            if isinstance(step, dict) and TREE_WIPE.search(str(step.get("run", ""))):
                last = i
        if last >= 0 and last != len(steps) - 1:
            following = [str((s or {}).get("name") or (s or {}).get("uses") or "unnamed step")
                         for s in steps[last + 1:]]
            found.append((job_name, str(steps[last].get("name") or "unnamed step"), following))
    return found


files = sys.argv[1:] or sorted(glob.glob(".github/workflows/*.yml") + glob.glob(".github/workflows/*.yaml"))
if not files:
    print("NOT RUN: no workflow files to check")
    sys.exit(3)

bad = 0
for f in files:
    try:
        doc = yaml.load(open(f, encoding="utf-8"), Loader=Strict)
    except Exception as e:
        bad += 1
        msg = str(e).replace("\n", " ")
        print("FAIL %s: %s" % (f, msg[:400]))
        continue
    # A workflow with no jobs is refused by GitHub too, and it is the shape that produced the silent run.
    if not isinstance(doc, dict) or not doc.get("jobs"):
        bad += 1
        print("FAIL %s: no jobs block, so GitHub would accept the file and never run a job" % f)
        continue
    wipes = wipe_after_wipe(doc)
    if wipes:
        bad += 1
        for job_name, step_name, following in wipes:
            print("FAIL %s: job %s runs \"%s\", which empties the working tree, and %d step(s) follow it (%s). "
                  "Anything after that step runs in a tree that is not there any more - the CORTEX 5.87.7 "
                  "Windows job died at exit 127 that way with a finished installer. Move the wiping step to "
                  "the end of its job, or give it its own job."
                  % (f, job_name, step_name, len(following), ", ".join(following)))
        continue
    print("ok   %s" % f)

print("%d file(s) checked, %d refused" % (len(files), bad))
sys.exit(1 if bad else 0)
