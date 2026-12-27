#!/usr/bin/env python3
import os
import tempfile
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
  * a check job that declares its own permissions must declare exactly `contents: read`;
  * the inverse, so a neutral name is not a hiding place: a job that holds a write permission must
    carry a word that says it writes - repair, publish, deploy, release, upload, dispatch, edit,
    close, promote. A write under a neutral name fails. This is what the incident's own job looked
    like: `door`, holding `actions: write`, one permission away from pulling a release.

Known offenders that predate the rule are listed in tools/ci/job-permissions-baseline.txt, one
`<workflow>:<job>` per line, and reported on every run so the list stays visible instead of silent.
A violation not in that file fails the run. An entry that no longer violates is reported as stale so
the baseline can only shrink. The inverse rule's known offenders live beside it in
tools/ci/job-writers-baseline.txt, same shape and same rule about shrinking.

What it does not see, and does not claim to:

  * what a step actually does. A job named `publish` that only reads passes; a job named `check`
    that writes through a token it reads from a secret also passes. Name-based classification is the
    rule's own shape, and it is why the job that caused the incident above - `close-the-door`, which
    repairs by dispatching a page build - is not classified as a check by its name. That job is a
    repair wearing a gate's clothes, and under the inverse rule it passes because `close` says it
    writes, which is the honest label for it;
  * repository default workflow permissions, which are not in the file;
  * composite actions and reusable workflows, whose jobs are checked in their own files.

Exit: 0 clean (baselined violations allowed, and counted), 1 a new violation or a stale entry,
3 could not measure (no workflows found, or a file does not parse).
"""
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

ROOT = Path(__file__).resolve().parents[2]
WF = ROOT / ".github" / "workflows"
BASELINE = ROOT / "tools" / "ci" / "job-permissions-baseline.txt"
CHECK_WORDS = ("check", "gate", "verify", "assert", "probe", "audit", "lint", "test", "scan", "smoke")
# The inverse rule: a job holding a write permission has to say it writes. Words chosen so that a
# neutral name cannot carry a write quietly - "door", "linux", "build" say nothing about permission.
# The rule governs which permissions a job may hold; this list governs only whether its name tells the
# truth about what it does. A vocabulary that cannot describe a commit forces the next person to write a
# name that is not true, which is worse than the gap it leaves - so commit and push are in it, added
# 2026-12-12 when console-preserve-live's job, which commits to main, had no word that fitted.
WRITE_WORDS = ("repair", "publish", "deploy", "release", "upload", "dispatch", "edit", "close", "promote",
               "commit", "push")
WRITERS_BASELINE = ROOT / "tools" / "ci" / "job-writers-baseline.txt"


def is_check(job_id, job):
    text = (str(job_id) + " " + str(job.get("name") or "")).lower()
    # A JOB THAT SAYS IT WRITES IS NOT A JOB THAT ONLY LOOKS. Measured 2026-12-16: almahdy-site-deploy.yml's job
    # is called "The gated Al-Mahdy publish, with a run behind it", and "gated" contains "gate", so the job was
    # classified as a check and then refused the contents: write it needs to commit its deployment record - a
    # false red on a job whose own name says publish. The inverse rule already carries the vocabulary for this
    # (WRITE_WORDS, added 2026-12-12 for a job that commits), so the two rules now read the same words instead of
    # one of them guessing. Nothing is loosened: a job named only for checking, with no write word anywhere in
    # its id or name, still may not hold a write, and the second pass still refuses a write under a name that
    # does not say it writes.
    if any(w in text for w in WRITE_WORDS):
        return False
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


def is_named_writer(job_id, job):
    text = (str(job_id) + " " + str(job.get("name") or "")).lower()
    return any(w in text for w in WRITE_WORDS)


def judge(doc, label):
    """Return (violations, notes, unnamed writers) for one workflow document. Violations are strings."""
    bad, notes, unnamed = [], [], []
    jobs = (doc or {}).get("jobs") or {}
    wf_perms = scopes(doc.get("permissions"))
    for job_id, job in jobs.items():
        if not isinstance(job, dict) or is_check(job_id, job):
            continue
        own = scopes(job.get("permissions"))
        effective = own if own is not None else wf_perms
        held = writes(effective)
        if held and not is_named_writer(job_id, job):
            shown = "write-all" if held == ["write-all"] else ", ".join("%s: %s" % (k, effective[k]) for k in held)
            unnamed.append("%s:%s holds %s and its name does not say it writes - name it as a repair, "
                           "publish, deploy, release, upload, dispatch, edit, close or promote job, or take "
                           "the write away" % (label, job_id, shown))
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
    return bad, notes, unnamed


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
        ("a neutral name under a write: the shape of the incident",
         {"permissions": {"contents": "write"}, "jobs": {"door": {}}}, 1),
        ("the same job when it says it writes", {"permissions": {"contents": "write"}, "jobs": {"close-the-door": {}}}, 0),
        ("a neutral name that only reads", {"permissions": {"contents": "read"}, "jobs": {"door": {}}}, 0),
        ("a neutral name with its own write", {"jobs": {"linux": {"permissions": {"contents": "write"}}}}, 1),
        ("a writer named for what it does", {"jobs": {"publish-desk": {"permissions": {"contents": "write"}}}}, 0),
        # The false red this rule made: "gated" is not "gate", and the job says publish anyway.
        ("a publishing job whose name also carries a check word",
         {"permissions": {"contents": "write"}, "jobs": {"deploy": {"name": "The gated publish, with a run behind it"}}}, 0),
        # The rule it must not lose: a job that only checks, however its name is spelled, may not write.
        ("a check named in its name field with a write",
         {"jobs": {"step-1": {"name": "Verify the door", "permissions": {"contents": "write"}}}}, 1),
    ]
    bad = 0
    for name, doc, want in cases:
        bad_rule1, _notes, unnamed = judge(doc, "<fixture>")
        got = 1 if (bad_rule1 or unnamed) else 0
        ok = got == want
        print(("ok: " if ok else "FAIL: ") + name + " -> " + ("flagged" if got else "clean"))
        bad += 0 if ok else 1
    if bad:
        print("FAIL: the lint does not judge these the way it must")
        return 1
    if not st_case_no_yaml():
        return 1
    print("PASS: a check that only reads passes, a check holding write fails, inherited write is seen, "
          "a job named as a repair may write, and a write under a neutral name fails")
    return 0


def load_baseline(path=BASELINE):
    """One `<workflow>:<job>` per line, with an optional `# reason` after it.

    The reason is where the honest name goes: a job whose display name is a required check's identity
    cannot be renamed to satisfy a lint without risking branch protection, so the file says what the job
    writes instead and the entry stays visible on every run."""
    if not path.exists():
        return set()
    out = set()
    for ln in path.read_text().splitlines():
        ln = ln.split("#", 1)[0].strip()
        if ln:
            out.add(ln)
    return out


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


def _shape(v):
    """A violation as the finding shape gate-vs-base reads: "path:line  objection".

    The violation is "<workflow>:<job> <objection>" and carries no line, because the defect is a job's permission block
    rather than a line inside it - so the path is the workflow, the line is 0 (the honest token for "this is about the
    job, not a line"), and the job moves into the objection. Printed as "FAIL: " + v it began with a word, and nothing
    could attribute it.
    """
    key, _, rest = v.partition(" ")
    wf, _, job = key.partition(":")
    return "%s:0  job %s %s" % (wf, job, rest)


def main():
    if "--self-test" in sys.argv:
        return self_test()
    files = sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml"))
    if not files:
        print("FAIL: no workflow files under %s - nothing was measured" % WF)
        return 3
    baseline = load_baseline()
    writers = load_baseline(WRITERS_BASELINE)
    violations, unnamed_all, notes, check_jobs, unparsed = [], [], [], 0, 0
    for f in files:
        try:
            doc = yaml.safe_load(f.read_text())
        except yaml.YAMLError as e:
            print("FAIL: %s does not parse (%s)" % (f.name, str(e).splitlines()[0]))
            unparsed += 1
            continue
        check_jobs += sum(1 for j, v in ((doc or {}).get("jobs") or {}).items()
                          if isinstance(v, dict) and is_check(j, v))
        bad, ns, unnamed = judge(doc, f.name)
        violations.extend(bad)
        notes.extend(ns)
        unnamed_all.extend(unnamed)
    if unparsed:
        print("FAIL: %d workflow file(s) could not be read - the result is incomplete" % unparsed)
        return 3
    keys = {v.split(" ")[0] for v in violations}
    new = [v for v in violations if v.split(" ")[0] not in baseline]
    known = [v for v in violations if v.split(" ")[0] in baseline]
    stale = sorted(baseline - keys)
    for v in new:
        print(_shape(v))
    for k in known:
        print("known: " + k)
    for s in stale:
        print("stale: %s no longer violates - remove it from %s" % (s, BASELINE.name))
    if notes:
        print("note: %d check job(s) inherit instead of declaring, or declare more than contents: read" % len(notes))
        for n in notes:
            print("  note: " + n)
    wkeys = {v.split(" ")[0] for v in unnamed_all}
    wnew = [v for v in unnamed_all if v.split(" ")[0] not in writers]
    wknown = [v for v in unnamed_all if v.split(" ")[0] in writers]
    wstale = sorted(writers - wkeys)
    for v in wnew:
        print(_shape(v))
    for v in wknown:
        print("known writer: " + v)
    for s in wstale:
        print("stale: %s no longer holds a write under a neutral name - remove it from %s"
              % (s, WRITERS_BASELINE.name))
    print("measured: %d workflow files, %d check-named jobs, %d holding a write permission (%d known, %d new), "
          "%d write(s) under a neutral name (%d known, %d new)"
          % (len(files), check_jobs, len(violations), len(known), len(new),
             len(unnamed_all), len(wknown), len(wnew)))
    if new or stale or wnew or wstale:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
