#!/usr/bin/env python3
"""Fail when a job that only looks at things carries permission to change them.

The rule, in one line: a job whose name says it checks, gates, verifies, asserts or probes gets
`contents: read` and nothing else; a job that repairs or publishes is named as one, and that is the
only kind that gets a write.

Why this is a lint and not a note. On 2026-12-11 the PRISM android run's door job spent eight minutes
failing because the comparator it runs could not read GitHub's release-asset redirect. Its failure
path ran `gh release edit --draft`, and the only reason prism-android-v1.0.122 was not pulled out of
the public eye is that the job declared `contents: read` and GitHub answered 403. A destructive step
sitting one permission line away from working, inside a job whose purpose is to look, is not a near
miss to be grateful for. The permission was the last wall, and walls are the wrong thing to rely on.

What this checks, over .github/workflows, statically:

  * a job whose id or name contains check, gate, verify, assert, probe, audit, lint, test, scan or
    smoke must not hold a write permission, whether it declares one itself or inherits the
    workflow's;
  * `write-all`, at job or workflow level, fails it;
  * a check job that declares its own permissions must declare exactly `contents: read`.

Known offenders that predate the rule are listed in tools/ci/job-permissions-baseline.txt, one
`<workflow>:<job>` per line, and reported on every run so the list stays visible instead of silent.
A violation not in that file fails the run. An entry that no longer violates is reported as stale so
the baseline can only shrink.

What it does not see, and does not claim to:

  * what a step actually does. A job named `publish` that only reads passes; a job named `check`
    that writes through a token it reads from a secret also passes. Name-based classification is the
    rule's own shape, and it is why the job that caused the incident above - `close-the-door`, which
    repairs by dispatching a page build - is not classified as a check by its name. That job is a
    repair wearing a gate's clothes, and it is named as a repair instead;
  * repository default workflow permissions, which are not in the file;
  * composite actions and reusable workflows, whose jobs are checked in their own files.

Exit: 0 clean (baselined violations allowed, and counted), 1 a new violation or a stale entry,
3 could not measure (no workflows found, or a file does not parse).
"""
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
WF = ROOT / ".github" / "workflows"
BASELINE = ROOT / "tools" / "ci" / "job-permissions-baseline.txt"
CHECK_WORDS = ("check", "gate", "verify", "assert", "probe", "audit", "lint", "test", "scan", "smoke")


def is_check(job_id, job):
    text = (str(job_id) + " " + str(job.get("name") or "")).lower()
    return any(w in text for w in CHECK_WORDS)


def scopes(perms):
    """A permissions block as {scope: level}. write-all/read-all become {'__all__': level}."""
    if perms is None:
        return None
    if isinstance(perms, str):
        return {"__all__": perms}
    if isinstance(perms, dict):
        return {str(k): str(v) for k, v in perms.items()}
    return {"__unreadable__": repr(perms)}


def writes(perms):
    """The write scopes in a permissions map, or ['write-all'] for the blanket form."""
    if not perms:
        return []
    if perms.get("__all__") == "write-all":
        return ["write-all"]
    return sorted(k for k, v in perms.items() if str(v).lower() == "write")


def judge(doc, label):
    """Return (violations, notes) for one workflow document. Violations are strings."""
    bad, notes = [], []
    jobs = (doc or {}).get("jobs") or {}
    wf_perms = scopes(doc.get("permissions"))
    for job_id, job in jobs.items():
        if not isinstance(job, dict) or not is_check(job_id, job):
            continue
        where = "%s:%s" % (label, job_id)
        own = scopes(job.get("permissions"))
        effective = own if own is not None else wf_perms
        held = writes(effective)
        if held:
            source = "declares" if own is not None else "inherits from the workflow"
            shown = "write-all" if held == ["write-all"] else ", ".join("%s: %s" % (k, effective[k]) for k in held)
            bad.append("%s %s %s - a job that only looks gets contents: read and nothing else"
                       % (where, source, shown))
            continue
        if own is None:
            notes.append("%s declares no permissions and inherits %s - declare contents: read so a "
                         "workflow-level write cannot reach it later"
                         % (where, str(effective) if effective else "the repository default"))
        elif own != {"contents": "read"}:
            notes.append("%s declares %s rather than exactly contents: read"
                         % (where, ", ".join("%s: %s" % (k, v) for k, v in sorted(own.items()))))
    return bad, notes


def self_test():
    cases = [
        ("check job, read only", {"jobs": {"verify-x": {"permissions": {"contents": "read"}}}}, 0),
        ("check job, write", {"jobs": {"verify-x": {"permissions": {"contents": "write"}}}}, 1),
        ("check job, write on another scope",
         {"jobs": {"gate": {"permissions": {"contents": "read", "actions": "write"}}}}, 1),
        ("check job, inherits workflow write",
         {"permissions": {"contents": "write"}, "jobs": {"assert-x": {}}}, 1),
        ("check job, inherits workflow write-all",
         {"permissions": "write-all", "jobs": {"audit": {}}}, 1),
        ("check job, write-all of its own",
         {"jobs": {"audit": {"permissions": "write-all"}}}, 1),
        ("check job, inherits workflow read", {"permissions": {"contents": "read"}, "jobs": {"check": {}}}, 0),
        ("check job named only by its name field",
         {"jobs": {"step-1": {"name": "Verify the door", "permissions": {"contents": "read"}}}}, 0),
        ("publish job, write", {"jobs": {"publish": {"permissions": {"contents": "write"}}}}, 0),
        ("repair job, write", {"jobs": {"repair-the-door": {"permissions": {"contents": "write"}}}}, 0),
        ("job with no check word, inherits write", {"permissions": {"contents": "write"}, "jobs": {"ship": {}}}, 0),
    ]
    bad = 0
    for name, doc, want in cases:
        got = 1 if judge(doc, "<fixture>")[0] else 0
        ok = got == want
        print(("ok: " if ok else "FAIL: ") + name + " -> " + ("flagged" if got else "clean"))
        bad += 0 if ok else 1
    if bad:
        print("FAIL: the lint does not judge these the way it must")
        return 1
    print("PASS: a check that only reads passes, a check holding write fails, inherited write is seen, "
          "and a job named as a repair may write")
    return 0


def load_baseline():
    if not BASELINE.exists():
        return set()
    return {ln.strip() for ln in BASELINE.read_text().splitlines()
            if ln.strip() and not ln.strip().startswith("#")}


def main():
    if "--self-test" in sys.argv:
        return self_test()
    files = sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml"))
    if not files:
        print("FAIL: no workflow files under %s - nothing was measured" % WF)
        return 3
    baseline = load_baseline()
    violations, notes, check_jobs, unparsed = [], [], 0, 0
    for f in files:
        try:
            doc = yaml.safe_load(f.read_text())
        except yaml.YAMLError as e:
            print("FAIL: %s does not parse (%s)" % (f.name, str(e).splitlines()[0]))
            unparsed += 1
            continue
        check_jobs += sum(1 for j, v in ((doc or {}).get("jobs") or {}).items()
                          if isinstance(v, dict) and is_check(j, v))
        bad, ns = judge(doc, f.name)
        violations.extend(bad)
        notes.extend(ns)
    if unparsed:
        print("FAIL: %d workflow file(s) could not be read - the result is incomplete" % unparsed)
        return 3
    keys = {v.split(" ")[0] for v in violations}
    new = [v for v in violations if v.split(" ")[0] not in baseline]
    known = [v for v in violations if v.split(" ")[0] in baseline]
    stale = sorted(baseline - keys)
    for v in new:
        print("FAIL: " + v)
    for k in known:
        print("known: " + k)
    for s in stale:
        print("stale: %s no longer violates - remove it from %s" % (s, BASELINE.name))
    if notes:
        print("note: %d check job(s) inherit instead of declaring, or declare more than contents: read" % len(notes))
        for n in notes:
            print("  note: " + n)
    print("measured: %d workflow files, %d check-named jobs, %d holding a write permission (%d known, %d new)"
          % (len(files), check_jobs, len(violations), len(known), len(new)))
    if new or stale:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
