#!/usr/bin/env python3
"""A job that reads a signing keystore must declare the `signing` environment.

Why this exists. On 2026-12-11 the lanes moved their keystore secrets into an environment called
`signing`, whose only protection is a branch policy that allows `main`. A job reads an environment
secret only when it declares that environment. A job that forgets reads whatever the same name still
holds at repository scope - the values are there today - so it builds and signs with no branch
restriction and nothing anywhere says so. The failure is silent in the direction that matters: the
build is green, and the only thing missing is the protection the environment exists to add.

The protection cannot be bought by deleting the repository copies instead. A secret value cannot be
read back once it is gone, so a keystore lost that way is a product re-keyed and every installed copy
handed over again. Catching the forgetting job when it is written costs nothing and is reversible.

The rule, narrow on purpose: a job whose parsed body names a secret whose name contains KEYSTORE,
KEY_ALIAS, KEY_PASSWORD or KS_PASS must declare `environment: signing`. It works on the parsed
structure, so a comment that mentions a keystore does not make a job a reader, and the check reads
only what GitHub would resolve.

A finding says the file, the job, the names it reads and the environment it declared instead, so the
fix is one line in one place. This is not a claim about what a job is allowed to do: a job that
declares the environment is not asked to prove it signed anything.

An exception is a decision, recorded in tools/ci/keystore-environment-exceptions.json with the reason
it was made, and it is not a way to make the check quiet: an entry that stops matching a finding is
printed so the next person deletes it.

Usage:
  python3 tools/ci/lint-keystore-environment.py              # whole tree, exit 1 on findings
  python3 tools/ci/lint-keystore-environment.py --self-test  # prove the rule still catches a planted case
Exit: 0 clean, 1 findings, 3 could not run.
"""
import glob
import json
import os
import re
import sys
import tempfile
import shutil

ENVIRONMENT = "signing"
WF_DIR = os.path.join(".github", "workflows")
HERE = os.path.dirname(os.path.abspath(__file__))
EXCEPTIONS = os.path.join(HERE, "keystore-environment-exceptions.json")
# A secret name, as it appears inside a parsed job body. Case-sensitive on purpose: these names are
# upper-case in this tree, and a lower-case match would pick up prose in a script.
SECRET_NAME = re.compile(r"\b[A-Z][A-Z0-9_]*\b")
KEYSTORE = re.compile(r"KEYSTORE|KEY_ALIAS|KEY_PASSWORD|KS_PASS")


def keystore_names(blob):
    return sorted({n for n in SECRET_NAME.findall(blob) if KEYSTORE.search(n)})


def declared_environment(job):
    env = job.get("environment")
    if isinstance(env, dict):
        return env.get("name")
    return env


def check(root, yaml):
    """Return (findings, readers, files, unparsed). Pure: no printing, no exit, so the self-test can drive it."""
    paths = sorted(glob.glob(os.path.join(root, WF_DIR, "*.yml")))
    findings, unparsed, readers = [], [], 0
    for path in paths:
        rel = os.path.relpath(path, root)
        try:
            with open(path, encoding="utf8") as fh:
                doc = yaml.safe_load(fh)
        except Exception as exc:  # a file this check cannot read is not a file it has cleared
            unparsed.append((rel, str(exc).splitlines()[0] if str(exc) else exc.__class__.__name__))
            continue
        jobs = doc.get("jobs") if isinstance(doc, dict) else None
        if not isinstance(jobs, dict):
            continue
        for job_id, job in jobs.items():
            if not isinstance(job, dict):
                continue
            names = keystore_names(json.dumps(job, sort_keys=True))
            if not names:
                continue
            readers += 1
            declared = declared_environment(job)
            if declared != ENVIRONMENT:
                findings.append({
                    "file": rel,
                    "job": job_id,
                    "names": names,
                    "environment": declared,
                })
    return findings, readers, len(paths), unparsed


def split_exceptions(findings, exceptions):
    """(fresh, carried, stale). An exception covers one file+job; one that covers nothing is stale."""
    by_key = {(e.get("file"), e.get("job")): e for e in exceptions if isinstance(e, dict)}
    fresh, carried = [], []
    for f in findings:
        key = (f["file"], f["job"])
        if key in by_key:
            f = dict(f, reason=by_key[key].get("reason") or "(no reason recorded)")
            carried.append(f)
        else:
            fresh.append(f)
    caught = {(f["file"], f["job"]) for f in findings}
    stale = [e for k, e in by_key.items() if k not in caught]
    return fresh, carried, stale


def report(findings, readers, files, unparsed, carried, stale):
    for rel, why in unparsed:
        print(f"COULD-NOT-RUN: {rel} does not parse ({why}), so its jobs were not measured")
    for f in findings:
        declared = f"environment: {f['environment']}" if f["environment"] else "no environment"
        print(f"FAIL: {f['file']}:{f['job']} reads {', '.join(f['names'])} and declares {declared}. "
              f"A job reads the {ENVIRONMENT} environment's secrets only when it declares it, and without it "
              f"the same names resolve from repository scope with no branch restriction. Add `environment: {ENVIRONMENT}` to that job.")
    for f in carried:
        print(f"carried: {f['file']}:{f['job']} reads {', '.join(f['names'])} without `environment: {ENVIRONMENT}` - {f['reason']}")
    for e in stale:
        print(f"FAIL: the exception for {e.get('file')}:{e.get('job')} no longer matches a finding, so delete its line from {os.path.basename(EXCEPTIONS)}")
    if unparsed:
        print(f"COULD-NOT-RUN: {len(unparsed)} workflow file(s) could not be read, so this run cannot say the tree is clean")
        return 3
    if findings or stale:
        print(f"FAIL: {len(findings)} job(s) read a signing keystore outside the {ENVIRONMENT} environment"
              f"{'' if not stale else ' and ' + str(len(stale)) + ' exception line(s) can be deleted'}.")
        return 1
    print(f"keystore environment: {readers} job(s) read a signing keystore, {readers - len(carried)} of them declare `environment: {ENVIRONMENT}` "
          f"and {len(carried)} are carried with a reason ({files} workflow files read)")
    return 0


def self_test(yaml):
    """Drive check() on a planted tree. The forgetting job and the wrong-environment job must be findings,
    the declaring job and a comment must not be, and an exception must carry exactly what it names."""
    root = tempfile.mkdtemp(prefix="ks-env-selftest-")
    try:
        os.makedirs(os.path.join(root, WF_DIR))
        with open(os.path.join(root, WF_DIR, "declares.yml"), "w", encoding="utf8") as fh:
            fh.write(
                "name: a job that declares it\n"
                "on:\n"
                "  workflow_dispatch:\n"
                "jobs:\n"
                "  signs:\n"
                "    environment: signing\n"
                "    runs-on: ubuntu-latest\n"
                "    steps:\n"
                "      - run: echo \"${{ secrets.FOO_KEYSTORE_BASE64 }}\" | base64 -d > ks.jks\n"
            )
        with open(os.path.join(root, WF_DIR, "forgets.yml"), "w", encoding="utf8") as fh:
            fh.write(
                "name: the case this check exists for\n"
                "on:\n"
                "  workflow_dispatch:\n"
                "jobs:\n"
                "  forgets:\n"
                "    runs-on: ubuntu-latest\n"
                "    steps:\n"
                "      - run: echo \"${{ secrets.BAR_KEYSTORE_BASE64 }}\" | base64 -d > ks.jks\n"
                "  wrongenv:\n"
                "    environment: production\n"
                "    runs-on: ubuntu-latest\n"
                "    steps:\n"
                "      - run: echo \"${{ secrets.BAZ_KS_PASS }}\"\n"
                "  covered:\n"
                "    runs-on: ubuntu-latest\n"
                "    steps:\n"
                "      - run: echo \"${{ secrets.QUX_KEYSTORE_BASE64 }}\"\n"
                "  mentions:\n"
                "    runs-on: ubuntu-latest\n"
                "    steps:\n"
                "      # this job talks about a keystore and reads none\n"
                "      - run: echo \"${{ secrets.GITHUB_TOKEN }}\"\n"
            )
        findings, readers, _files, unparsed = check(root, yaml)
        exceptions = [
            {"file": os.path.join(WF_DIR, "forgets.yml"), "job": "covered", "reason": "planted exception, proves a carried finding is carried"},
            {"file": os.path.join(WF_DIR, "forgets.yml"), "job": "gone", "reason": "planted stale entry, proves a stale exception is a failure"},
        ]
        fresh, carried, stale = split_exceptions(findings, exceptions)
        problems = []
        if unparsed:
            problems.append(f"a planted file did not parse: {unparsed}")
        if readers != 4:
            problems.append(f"expected 4 jobs reading a keystore, counted {readers} - the measure itself is wrong")
        caught = {(os.path.basename(f["file"]), f["job"]) for f in fresh}
        for want in [("forgets.yml", "forgets"), ("forgets.yml", "wrongenv")]:
            if want not in caught:
                problems.append(f"the rule did NOT catch {want[0]}:{want[1]}, so it no longer covers the defect it was built for")
        for unwanted in [("declares.yml", "signs"), ("forgets.yml", "mentions"), ("forgets.yml", "covered")]:
            if unwanted in caught:
                problems.append(f"the rule flagged {unwanted[0]}:{unwanted[1]}, which declares the environment, reads no keystore, or is covered by an exception - a check that refuses everything tells you nothing")
        if [c["job"] for c in carried] != ["covered"]:
            problems.append(f"the exception did not carry the job it names: carried {[c['job'] for c in carried]}")
        if [e["job"] for e in stale] != ["gone"]:
            problems.append(f"a stale exception was not reported: stale {[e['job'] for e in stale]}")
        if problems:
            for p in problems:
                print(f"FAIL: {p}")
            return 1
        print("self-test: the forgetting job and the wrong-environment job are caught, the declaring job and a comment that only mentions a keystore are not, an exception carries the job it names and a stale one is a failure")
        return 0
    finally:
        shutil.rmtree(root, ignore_errors=True)


def main():
    try:
        import yaml
    except ImportError:
        print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
        return 3
    if not os.path.isdir(WF_DIR):
        print(f"COULD-NOT-RUN: there is no {WF_DIR} here, so no workflow file was read")
        return 3
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if "--self-test" in sys.argv or "--selftest" in sys.argv:
        return self_test(yaml)
    exceptions = []
    if os.path.exists(EXCEPTIONS):
        try:
            with open(EXCEPTIONS, encoding="utf8") as fh:
                exceptions = json.load(fh).get("entries", [])
        except Exception as exc:
            print(f"COULD-NOT-RUN: {os.path.basename(EXCEPTIONS)} could not be read ({exc}), so no exception is known")
            return 3
    findings, readers, files, unparsed = check(".", yaml)
    if files == 0:
        print(f"COULD-NOT-RUN: no workflow files under {WF_DIR}, so nothing was measured")
        return 3
    fresh, carried, stale = split_exceptions(findings, exceptions)
    return report(fresh, readers, files, unparsed, carried, stale)


if __name__ == "__main__":
    sys.exit(main())
