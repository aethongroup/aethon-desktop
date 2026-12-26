#!/usr/bin/env python3
"""A calling job must grant what the reusable workflow it calls asks for.

Measured 2026-12-26, and it cost two dispatches and a morning: lucid-desktop-release.yml called three reusable
legs that each declare `permissions: actions: write, contents: write`, while every calling job granted
`contents: read`. GitHub refused the whole run before creating a job - accepted dispatch, HTTP 204, a run with
zero jobs and no log - and said so only on the run page:

  Invalid workflow file: .github/workflows/lucid-desktop-release.yml#L97
  Error calling workflow '.../lucid-build-win.yml@...'. The workflow is requesting 'actions: write, contents:
  write', but is only allowed 'actions: none, contents: read'.

A workflow-level permissions block does not pass through to a called workflow: the calling JOB's block is what the
callee is checked against. Nothing in this repository compared the two, so the file parsed, actionlint passed it,
and the platform was the first reader to disagree.

What it checks, statically and with no API:
  for every job with `uses: ./.github/workflows/<file>.yml`, the callee's declared permissions must be covered by
  what the calling job grants (its own `permissions`, else the workflow's, else the default `contents: read`).

Exit: 0 every caller covers its callee, 1 a caller does not (naming file, job, scope, both levels), 3 nothing
could be measured (no workflows directory, or a file that will not parse).
"""
import os
import sys

try:
    import yaml
except ImportError:
    print("COULD-NOT-RUN: PyYAML is not available, so no workflow could be read")
    sys.exit(3)

LEVEL = {"none": 0, "read": 1, "write": 2}
DEFAULT = {"contents": "read"}


def perms_of(doc):
    """The effective permission map for a workflow-level or job-level block."""
    p = doc.get("permissions")
    if p is None:
        return dict(DEFAULT)
    if p in ("read-all", "write-all"):
        lvl = "read" if p == "read-all" else "write"
        return {k: lvl for k in ("actions", "checks", "contents", "deployments", "issues", "packages",
                                 "pull-requests", "statuses")}
    if isinstance(p, dict):
        return {str(k): str(v) for k, v in p.items()}
    return dict(DEFAULT)


def covers(grant, need):
    """Does `grant` allow everything `need` asks for? Returns the first shortfall, or None."""
    for scope, level in need.items():
        if LEVEL.get(level, 0) == 0:
            continue
        have = grant.get(scope, "none")
        if LEVEL.get(have, 0) < LEVEL.get(level, 0):
            return (scope, level, have)
    return None


def scan(root):
    wf = os.path.join(root, ".github", "workflows")
    if not os.path.isdir(wf):
        print("COULD-NOT-RUN: %s has no .github/workflows directory, so nothing was measured" % root)
        return 3, []
    findings = []
    files = sorted(f for f in os.listdir(wf) if f.endswith((".yml", ".yaml")))
    docs = {}
    for f in files:
        path = os.path.join(wf, f)
        try:
            with open(path, encoding="utf-8") as fh:
                docs[f] = yaml.safe_load(fh) or {}
        except Exception as e:  # a file that will not parse is a finding of its own kind, named
            findings.append((f, "-", "-", "unparseable", str(e)))
            docs[f] = None
    for f, doc in docs.items():
        if not isinstance(doc, dict):
            continue
        wf_grant = perms_of(doc)
        for job_name, job in (doc.get("jobs") or {}).items():
            if not isinstance(job, dict):
                continue
            uses = job.get("uses")
            if not isinstance(uses, str) or not uses.startswith("./.github/workflows/"):
                continue
            callee = os.path.basename(uses)
            cdoc = docs.get(callee)
            if cdoc is None:
                findings.append((f, job_name, callee, "callee-unreadable", uses))
                continue
            if not isinstance(cdoc, dict):
                continue
            need = perms_of(cdoc)
            grant = perms_of(job) if job.get("permissions") is not None else wf_grant
            short = covers(grant, need)
            if short:
                scope, want, have = short
                findings.append((f, job_name, callee, "under-granted",
                                 "%s: %s asks for %s, the calling job allows %s" % (scope, callee, want, have)))
    return (1 if findings else 0), findings


def main():
    if "--self-test" in sys.argv:
        import tempfile
        bad = 0
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, ".github", "workflows"))
            w = lambda n, s: open(os.path.join(d, ".github", "workflows", n), "w").write(s)
            w("callee.yml", "on:\n  workflow_call:\npermissions:\n  actions: write\n  contents: write\njobs:\n  x:\n    runs-on: ubuntu-latest\n    steps: []\n")
            w("caller-bad.yml", "on:\n  workflow_dispatch:\njobs:\n  leg:\n    permissions:\n      contents: read\n    uses: ./.github/workflows/callee.yml\n")
            rc, f = scan(d)
            if rc == 1 and f and f[0][3] == "under-granted" and "actions" in f[0][4]:
                print("ok  a caller that under-grants its callee is refused, naming the scope")
            else:
                print("FAIL a caller that under-grants its callee was not refused: %r" % (f,)); bad += 1
            w("caller-bad.yml", "on:\n  workflow_dispatch:\njobs:\n  leg:\n    permissions:\n      actions: write\n      contents: write\n    uses: ./.github/workflows/callee.yml\n")
            rc, f = scan(d)
            if rc == 0 and not f:
                print("ok  a caller that grants what the callee asks for passes")
            else:
                print("FAIL a correct caller was still refused: %r" % (f,)); bad += 1
            w("caller-bad.yml", "on:\n  workflow_dispatch:\njobs:\n  leg:\n    uses: ./.github/workflows/callee.yml\n")
            rc, f = scan(d)
            if rc == 1 and f and f[0][3] == "under-granted" and ("allows none" in f[0][4] or "allows read" in f[0][4]):
                print("ok  a caller with no permissions block is held to the default, and the shortfall is named")
            else:
                print("FAIL a caller with no permissions block passed: %r" % (f,)); bad += 1
            os.remove(os.path.join(d, ".github", "workflows", "callee.yml"))
            rc, f = scan(d)
            if rc == 1 and f and f[0][3] == "callee-unreadable":
                print("ok  a callee that is not in the tree is named rather than skipped")
            else:
                print("FAIL a missing callee was skipped: %r" % (f,)); bad += 1
        if bad:
            print("FAIL self-test: %d case(s) wrong" % bad)
            return 1
        print("PASS self-test: 4 cases - under-granted refused, correct grant passes, default grant held, missing callee named")
        return 0

    root = sys.argv[1] if len(sys.argv) > 1 else "."
    rc, findings = scan(root)
    for f, job, callee, kind, detail in findings:
        print("FAIL %s job %s -> %s: %s (%s)" % (f, job, callee, kind, detail))
    if rc == 0:
        print("reusable-workflow permissions: every calling job grants what its callee asks for")
    return rc


if __name__ == "__main__":
    sys.exit(main())
