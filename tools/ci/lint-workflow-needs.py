#!/usr/bin/env python3
"""A job that needs a job the file does not define cannot run, and nothing says so until it is dispatched.

The mass edit of 11 December (53c1c6d3) collapsed `jobs:` and the first job name onto one line in 41
PRISM files, and in some of them the whole jobs block was replaced, so jobs that used to be there were
gone while `needs:` still named them. Parsing does not catch that: the file is valid YAML with a job
graph that points at nothing. This does catch it.

Every offender today is listed in tools/ci/workflow-needs-baseline.json and printed on every run; the
list may only shrink, so a restore removes its rows and a new broken `needs:` fails the day it is
written.
"""
import glob
import json
import os
import sys

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BASELINE = os.path.join(HERE, "workflow-needs-baseline.json")


def needs_of(job):
    n = job.get("needs")
    if n is None:
        return []
    return [n] if isinstance(n, str) else list(n)


def offenders():
    out = []
    unreadable = []
    for path in sorted(glob.glob(os.path.join(ROOT, ".github/workflows/*.yml"))):
        name = os.path.basename(path)
        try:
            doc = yaml.safe_load(open(path, encoding="utf-8")) or {}
        except Exception as e:  # noqa: BLE001
            unreadable.append(f"{name}: {e.__class__.__name__}")
            continue
        jobs = doc.get("jobs") or {}
        for job, spec in jobs.items():
            spec = spec or {}
            for target in needs_of(spec):
                if target not in jobs:
                    out.append(f"{name}:{job} needs '{target}', which the file does not define")
    return sorted(out), unreadable


def main():
    found, unreadable = offenders()
    baseline = set(json.load(open(BASELINE, encoding="utf-8"))["offenders"]) if os.path.exists(BASELINE) else set()
    for f in found:
        print(("  known  " if f in baseline else "  NEW    ") + f)
    print(f"jobs needing an undefined job: {len(found)} (baseline {len(baseline)})")
    for u in unreadable:
        print(f"  UNREADABLE {u}")
    new = [f for f in found if f not in baseline]
    gone = sorted(baseline - set(found))
    for g in gone:
        print(f"  gone   {g} (restored - remove it from the baseline)")
    if unreadable:
        print("FAIL: a workflow that cannot be parsed is not a workflow that is fine")
        return 1
    if new:
        print(f"FAIL: {len(new)} job(s) need a job that does not exist, so they cannot run")
        return 1
    if gone:
        print("FAIL: the baseline names jobs that are defined again. Shrink it in this commit.")
        return 1
    print("PASS: every needs: names a job that exists, and the baseline still matches the tree")
    return 0


if __name__ == "__main__":
    sys.exit(main())
