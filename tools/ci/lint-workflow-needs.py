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
import tempfile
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


def offenders(root=ROOT):
    out = []
    unreadable = []
    for path in sorted(glob.glob(os.path.join(root, ".github/workflows/*.yml"))):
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


def st_case_no_yaml():
    """The guard at the top of this file, run rather than read: with a yaml module that raises on import,
    this check must stop as could-not-run and exit 3. Until 2026-12-14 nothing proved it fired, and a guard
    that prints its line and falls through would report a tree with no workflow files as clean."""
    import subprocess, sys
    stub = tempfile.mkdtemp()
    with open(os.path.join(stub, 'yaml.py'), 'w') as fh:
        fh.write('raise ImportError("yaml is not installed")\n')
    env = dict(os.environ, PYTHONPATH=stub)
    got = subprocess.run([sys.executable, os.path.abspath(__file__)], capture_output=True, text=True, env=env)
    ok = got.returncode == 3 and 'COULD-NOT-RUN: PyYAML is not installed' in (got.stdout + got.stderr)
    print(('ok   ' if ok else 'FAIL ') + 'with no importable yaml this check stops as could-not-run (exit %d)' % got.returncode)
    return ok


def self_test():
    """Two cases, both run rather than read.

    The first is the rule itself, planted: a job that needs a job the file does not define must be found,
    and the same file with the job defined must not be. The second is the guard at the top of this file,
    which until 2026-12-14 nothing proved fired - a guard that prints its line and falls through reports a
    tree with no workflow files as clean.
    """
    import tempfile
    ok = True
    tmp = tempfile.mkdtemp()
    wf = os.path.join(tmp, '.github', 'workflows')
    os.makedirs(wf)
    with open(os.path.join(wf, 'bad.yml'), 'w') as fh:
        fh.write('on: push\njobs:\n  a:\n    needs: missing\n  b:\n    runs-on: ubuntu-latest\n')
    with open(os.path.join(wf, 'good.yml'), 'w') as fh:
        fh.write('on: push\njobs:\n  a:\n    needs: b\n  b:\n    runs-on: ubuntu-latest\n')
    found, _ = offenders(root=tmp)
    if not any('bad.yml' in f for f in found):
        print('FAIL a needs: naming an undefined job was not caught')
        ok = False
    else:
        print('ok   a needs: naming an undefined job is caught')
    if any('good.yml' in f for f in found):
        print('FAIL a needs: naming a job the file defines was flagged')
        ok = False
    else:
        print('ok   a needs: naming a job the file defines is left alone')
    if not st_case_no_yaml():
        ok = False
    return 0 if ok else 1


def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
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
