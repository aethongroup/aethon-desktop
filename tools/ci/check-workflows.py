#!/usr/bin/env python3
"""Refuse a workflow file GitHub will refuse.

Twice tonight a workflow was pushed with invalid YAML and GitHub answered with a run that has no job at all -
which reads exactly like a run still sitting in the queue. One was an indented comment inside a `run: |`
block; the other class this catches is a duplicate key, which PyYAML accepts silently and GitHub rejects.

  check-workflows.py [file ...]      no arguments: every .github/workflows/*.yml in this repository
Exit 0 every file parses, 1 a file GitHub would refuse, 3 nothing to check.
"""
import glob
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
    print("ok   %s" % f)

print("%d file(s) checked, %d refused" % (len(files), bad))
sys.exit(1 if bad else 0)
