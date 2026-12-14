#!/usr/bin/env python3
"""Every file in .github/workflows must be a workflow GitHub will actually run.

Why this exists. On 2026-12-09 an edit wrote `retention-days` at the top level of three
workflow files instead of inside the upload step. GitHub rejects a workflow whose top level
carries a key it does not know, and it rejects the whole file: every push then created a run
that failed with zero jobs, zero logs and no annotation. Nothing in the run said the file was
invalid. It read as unrelated noise, and the two FORGE APK gates sat dead behind it.

The allowlist is the whole check. Top-level keys outside it are a hard failure, because that
is the shape that silently kills a workflow. An upload step that forgot its retention is
printed as a warning: it wastes storage rather than breaking anything, and this lint is not
allowed to become the reason somebody switches it off.
"""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover - the runner has pyyaml; say so if it does not
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow file was read")
    sys.exit(3)

sys.path.insert(0, str(Path(__file__).resolve().parent))
import findings  # noqa: E402

TOP_LEVEL = {
    "name", "on", "permissions", "env", "defaults", "concurrency", "jobs", "run-name",
}
WF = Path(".github/workflows")


def parse(text):
    return yaml.safe_load(text)


def top_keys(doc):
    # An unquoted `on:` parses as the boolean True under YAML 1.1 rules.
    return {(("on" if k is True else k)) for k in doc}


def check_text(text, label="<text>"):
    """Return (fatal, warnings) for one workflow file's text."""
    fatal, warnings = [], []
    try:
        doc = parse(text)
    except yaml.YAMLError as e:
        mark = getattr(e, 'problem_mark', None)
        where = (mark.line + 1) if mark is not None else None
        fatal.append(findings.format_finding(
            label, where, 'does not parse as YAML: ' + str(e).splitlines()[0]))
        return fatal, warnings
    if not isinstance(doc, dict):
        fatal.append(findings.format_finding(label, None, 'is not a mapping at the top level'))
        return fatal, warnings
    extra = sorted(str(k) for k in top_keys(doc) - TOP_LEVEL)
    if extra:
        fatal.append(findings.format_finding(
            label, None,
            "top-level key(s) %s are not part of the workflow schema. GitHub rejects the file as a whole, so "
            "every push produces a run with no jobs and no logs. The key belongs inside the step that uses it."
            % ', '.join(extra)))
    lines = text.split("\n")
    for i, line in enumerate(lines):
        if re.match(r"^\s*-\s+uses:\s*actions/upload-artifact@", line):
            step, ind = i, len(line) - len(line.lstrip(" "))
            block = []
            for j in range(i + 1, len(lines)):
                if len(lines[j]) - len(lines[j].lstrip(" ")) == ind and lines[j].lstrip().startswith("- "):
                    break
                block.append(lines[j])
            if not any("retention-days" in b for b in block):
                warnings.append(f"{label}:{step + 1}: upload-artifact step has no retention-days")
    return fatal, warnings


ROUTER_DEPLOY = "dl-worker-deploy.yml"
ROUTER_DISPATCH = (
    re.compile(r"actions/workflows/" + re.escape(ROUTER_DEPLOY) + r"/dispatches"),
    re.compile(r"gh\s+workflow\s+run\s+" + re.escape(ROUTER_DEPLOY)),
)
ROUTER_HELPER = "ask-router-deploy.sh"


def raw_router_dispatch(path, text):
    """A workflow that asks for a router deploy without going through the helper.

    The shared group holds one in-progress and one pending run, so a duplicate ask does not make the
    deploy faster - it evicts the run already waiting, and the evicted run reports as cancelled with no
    jobs, which reads as somebody having stopped it. On 2026-12-12 that was four dispatches and two
    worker-file pushes inside one pending window: six cancelled runs, none of them started.
    tools/release/ask-router-deploy.sh refuses to ask when a run for the same commit is queued or
    running. A convention that lives in a lane's memory decays on the next busy night, so it lives in
    the lint instead: a file may dispatch directly only if it also calls the helper.
    """
    if path.endswith(ROUTER_DEPLOY):
        return None
    if not any(r.search(text) for r in ROUTER_DISPATCH):
        return None
    if ROUTER_HELPER in text:
        return None
    return ("asks for a %s run without going through tools/release/%s. A duplicate ask evicts the run "
            "already waiting in the shared group instead of making the deploy faster, and the evicted "
            "run reports as cancelled with no jobs - which reads as somebody having stopped it"
            % (ROUTER_DEPLOY, ROUTER_HELPER))


def self_test():
    clean = (
        "name: ok\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n"
        "    steps:\n      - uses: actions/upload-artifact@v4\n"
        "        with:\n          name: x\n          path: y\n          retention-days: 3\n"
    )
    planted = clean + "\nretention-days: 7\n"
    planted_inline = (
        "name: ok\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n"
        "    steps:\n      - uses: actions/upload-artifact@v4\n"
        "        with: { name: x, path: y }\n"
    )
    # The shape that took 41 PRISM files out of service on 11 December: a mass edit joined the job name onto
    # the `jobs:` line. GitHub cannot parse it, so the file cannot be dispatched at all, and the only signal
    # was that those lanes stopped running. The second string is the same file with the newline intact, so a
    # failure here is the join being caught and not merely "something is wrong with this file".
    joined = (
        "name: ok\non: workflow_dispatch\njobs:  android:\n    runs-on: ubuntu-latest\n"
        "    steps:\n      - run: echo hi\n"
    )
    split_ok = (
        "name: ok\non: workflow_dispatch\njobs:\n  android:\n    runs-on: ubuntu-latest\n"
        "    steps:\n      - run: echo hi\n"
    )
    ok_fatal, ok_warn = check_text(clean, "clean")
    bad_fatal, _ = check_text(planted, "planted")
    warn_fatal, warn = check_text(planted_inline, "inline")
    joined_fatal, _ = check_text(joined, "joined")
    split_fatal, split_warn = check_text(split_ok, "split")
    problems = []
    if not joined_fatal:
        problems.append("a job name joined onto the jobs: line was not caught")
    # The router-deploy ask rule, both directions: a direct dispatch is a finding, and the same dispatch
    # beside the helper is not - otherwise the rule would flag the correct file too and be turned off.
    direct = ("name: x\non: workflow_dispatch\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n"
              "      - run: |\n          curl -X POST \"https://api.github.com/repos/o/r/actions/workflows/"
              "dl-worker-deploy.yml/dispatches\" -d '{\"ref\":\"main\"}'\n")
    helped = direct.replace("curl -X POST", "sh tools/release/ask-router-deploy.sh\n          curl -X POST")
    if raw_router_dispatch("w.yml", direct) is None:
        problems.append("a direct dl-worker-deploy dispatch was not caught")
    if raw_router_dispatch("w.yml", helped) is not None:
        problems.append("a dispatch through ask-router-deploy.sh was wrongly caught")
    if raw_router_dispatch("dl-worker-deploy.yml", direct) is not None:
        problems.append("the router deploy workflow was flagged for a dispatch of itself")
    # The timeout rule, both directions: a job whose waits fit inside its timeout passes, and the same job with a
    # wait that outlasts it fails. The second case is the shape that reports a good publish as cancelled.
    if wait_budget_minutes('for i in 1 2 3; do sleep $((i * 20)); done') != 2.0:
        problems.append("the counted-loop budget was not 2.0 minutes for 20+40+60 seconds")
    import tempfile as _tf3
    _cwd3 = os.getcwd()
    try:
        with _tf3.TemporaryDirectory() as td3:
            os.makedirs(os.path.join(td3, ".github/workflows"), exist_ok=True)
            os.chdir(td3)
            def _wf3(wait):
                open(os.path.join(td3, ".github/workflows/t.yml"), "w").write(
                    "name: t\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n"
                    "    timeout-minutes: 5\n    steps:\n      - run: |\n          set -e\n          " + wait + "\n")
            _wf3('sleep 60')
            if jobs_that_outwait_their_timeout():
                problems.append("a job waiting 1 minute against a 5-minute timeout was reported")
            _wf3('sleep 400')
            if not jobs_that_outwait_their_timeout():
                problems.append("a job waiting 400 seconds against a 5-minute timeout was not caught")
    finally:
        os.chdir(_cwd3)
    # The interpreter rule, both directions, in a tree written here.
    import tempfile as _tf2
    _cwd = os.getcwd()
    try:
        with _tf2.TemporaryDirectory() as td2:
            os.makedirs(os.path.join(td2, ".github/workflows"), exist_ok=True)
            os.chdir(td2)
            def _wf(body):
                open(os.path.join(td2, ".github/workflows/i.yml"), "w").write(body)
            _wf("name: i\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n"
                "    steps:\n      - run: python3 tools/ci/x.py\n")
            if interpreter_mismatches():
                problems.append("a step running a python file with python3 was reported")
            _wf("name: i\non: workflow_dispatch\njobs:\n  j:\n    runs-on: ubuntu-latest\n"
                "    steps:\n      - run: node tools/ci/x.py\n")
            if not interpreter_mismatches():
                problems.append("a step running a python file with node was not caught")
    finally:
        os.chdir(_cwd)
    # The cross-reference rule, both directions, in a tree written here: a token naming a job that exists passes,
    # the same token naming a job that does not fails. Without the second case the rule could be satisfied by
    # flagging every <workflow>:<job> token.
    import tempfile as _tf
    cwd = os.getcwd()
    try:
        with _tf.TemporaryDirectory() as td:
            os.makedirs(os.path.join(td, ".github/workflows"), exist_ok=True)
            os.makedirs(os.path.join(td, "tools"), exist_ok=True)
            open(os.path.join(td, ".github/workflows/w.yml"), "w").write(
                "name: w\non: workflow_dispatch\njobs:\n  build:\n    runs-on: ubuntu-latest\n"
                "    steps:\n      - run: echo hi\n")
            open(os.path.join(td, "tools/note.txt"), "w").write("w.yml:build is fine\n")
            os.chdir(td)
            if referenced_jobs():
                problems.append("a <workflow>:<job> token that resolves was reported")
            open(os.path.join(td, "tools/note.txt"), "w").write("w.yml:gone is not fine\n")
            if not referenced_jobs():
                problems.append("a <workflow>:<job> token naming a job the file does not define was not caught")
    finally:
        os.chdir(cwd)
    if split_fatal or split_warn:
        problems.append(f"the same file with the newline intact was flagged: {split_fatal + split_warn}")
    if ok_fatal or ok_warn:
        problems.append(f"clean file flagged: {ok_fatal + ok_warn}")
    if not bad_fatal:
        problems.append("planted top-level retention-days was not caught")
    if warn_fatal:
        problems.append(f"inline file failed for the wrong reason: {warn_fatal}")
    if not warn:
        problems.append("missing retention on an upload step was not reported")
    if problems:
        print("SELF-TEST FAILED")
        for p in problems:
            print("  " + p)
        return 1
    print("self-test: clean file passes, planted top-level key is caught, missing retention warns, a job name "
          "joined onto the jobs: line is caught while the same file split across two lines passes, and a "
          "<workflow>:<job> reference is caught only when the job is gone, and a step running a python file "
          "with node is caught while the same step with python3 is not, and a job that outwaits its own "
          "timeout is caught while one that does not is left alone")
    if not st_case_no_yaml():
        return 1

    return 0


BROKEN = [
    # 11 December, 53c1c6d3: a scripted edit rebuilt each file as text[:jobs_end] + job_chunk + rest, and the
    # job chunk started at the newline's far side, so the first job of every file lost that newline. 41 PRISM
    # workflows could not be dispatched for the two minutes until another lane's check found them.
    ("53c1c6d31", ".github/workflows/prism-build-android.yml"),
    ("72a586e82", ".github/workflows/forge-apk-104.yml"),
    ("72a586e82", ".github/workflows/forge-apk-105.yml"),
    ("72a586e82", ".github/workflows/prism-offline-test.yml"),
]


def prove():
    """The three real files this lint was written for, read from the commit that broke them."""
    bad = []
    for sha, path in BROKEN:
        r = subprocess.run(["git", "show", f"{sha}:{path}"], capture_output=True, text=True)
        if r.returncode != 0:
            bad.append(f"{sha}:{path}: cannot read the commit ({r.stderr.strip().splitlines()[0] if r.stderr.strip() else 'no output'})")
            continue
        fatal, _ = check_text(r.stdout, f"{sha}:{path}")
        if not fatal:
            bad.append(f"{sha}:{path}: the lint no longer catches this file")
    if bad:
        print("PROVE FAILED")
        for b in bad:
            print("  " + b)
        return 1
    print(f"prove: all {len(BROKEN)} files from the breaking commit are still caught")
    return 0


# A job id is part of a caller's contract. Renaming one in a shared workflow breaks anything that names it -
# `needs:`, a baseline entry, a script that reads a run's job names - and the break reads as a pipeline defect
# rather than as a rename. On 11 December the LUCID lane had a cut building across three legs while `legs` became
# `dispatch-legs`; it survived only because the dispatch lived inside that job.
REFERENCE = re.compile(r'([A-Za-z0-9_.\-]+\.ya?ml):([A-Za-z][A-Za-z0-9_\-]*)')


def referenced_jobs():
    """[(file, workflow, job)] for every <workflow>:<job> token whose job that workflow does not define."""
    defined = {}
    for p in sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml")):
        try:
            doc = parse(p.read_text(encoding="utf-8"))
        except (yaml.YAMLError, OSError):
            continue
        if isinstance(doc, dict):
            defined[p.name] = set((doc.get("jobs") or {}))
    out = []
    roots = [Path("tools"), Path("gate-common"), WF]
    files = [Path("README.md")]
    for r in roots:
        if r.exists():
            files += [p for p in r.rglob("*") if p.is_file()
                      and p.suffix in (".sh", ".py", ".mjs", ".txt", ".md", ".json", ".yml", ".yaml")]
    for p in files:
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for m in REFERENCE.finditer(text):
            wf, job = m.group(1), m.group(2)
            if wf in defined and job not in defined[wf]:
                out.append((str(p), wf, job))
    return out


# The interpreter has to be the one the file is written in. On 11 December the kit-downloads step ran
# `node tools/ci/gate-vs-base.py` - node reading a Python docstring - and died on line 2 with "Invalid or
# unexpected token" on every run since it landed. The lint it was meant to run was fine, and the file ran by hand
# with the right interpreter, so the red looked like a machine problem. It was the invocation.
INTERP = re.compile(r'(?:^|[;&|]\s*)(node|python3?|bash|sh)\s+([^\s;&|]+\.(py|mjs|js|sh))\b')
MISMATCH = {('node', '.py'), ('python', '.mjs'), ('python', '.js'), ('python3', '.mjs'), ('python3', '.js'),
            ('bash', '.py'), ('bash', '.mjs'), ('bash', '.js'), ('sh', '.py'), ('sh', '.mjs'), ('sh', '.js'),
            ('node', '.sh')}


def interpreter_mismatches():
    """[(workflow, job, interpreter, path)] where a step runs a file with an interpreter that cannot read it."""
    out = []
    for p in sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml")):
        try:
            doc = parse(p.read_text(encoding="utf-8"))
        except (yaml.YAMLError, OSError):
            continue
        jobs = (doc or {}).get("jobs") if isinstance(doc, dict) else {}
        for jid, job in (jobs or {}).items():
            if not isinstance(job, dict):
                continue
            for step in job.get("steps") or []:
                for line in (step.get("run") or "").split("\n"):
                    for m in INTERP.finditer(line):
                        interp, path = m.group(1), m.group(2)
                        ext = "." + path.rsplit(".", 1)[-1]
                        if (interp, ext) in MISMATCH:
                            out.append((p.name, jid, interp, path))
    return out


# A job that can wait longer than its own timeout is a job that will report a good publish as cancelled. GitHub
# reports a job that exceeds `timeout-minutes` as CANCELLED, not failed, so a lane reads it as "somebody intervened"
# and goes looking for a person who was never there - LUCID's leg was 40m15s against a 40-minute timeout on
# 11 December, and the wait script had silently discarded its own budget.
SLEEP = re.compile(r'\bsleep\s+(\d+)\b')
SLEEP_ARITH = re.compile(r'\bsleep\s+\$\(\(\s*(\w+)\s*\*\s*(\d+)\s*\)\)')
LOOP = re.compile(r'for\s+(\w+)\s+in\s+(?:\(?\$\(seq\s+1\s+(\d+)\)\)?|\{1\.\.(\d+)\}|([\d\s]+));')
TIMEOUT = re.compile(r'^\s*timeout-minutes:\s*(\d+)\s*$', re.M)


def wait_budget_minutes(body):
    """The longest a job's steps can spend waiting, in minutes.

    What it measures: literal `sleep N`, and a counted loop - `for i in 1 2 3`, `$(seq 1 N)` or `{1..N}` - whose
    body sleeps, including a sleep computed from the loop counter (`sleep $((i * 20))`).

    What it does not measure, and does not claim to: a wait whose bound is a variable, a sleep inside a helper
    script, or a retry loop whose budget lives in the tool it calls. LUCID's leg that reported a good publish as
    cancelled was a helper that had discarded its own budget, which no static read of this file would have seen -
    the rule is worth having for the shapes it can see, and it must not be read as covering the ones it cannot.
    """
    seconds = sum(int(n) for n in SLEEP.findall(body))
    for m in LOOP.finditer(body):
        var = m.group(1)
        count = int(m.group(2) or m.group(3) or len((m.group(4) or "").split()) or 0)
        if not count:
            continue
        tail = body[m.end():m.end() + 3000]
        arith = SLEEP_ARITH.search(tail)
        if arith and arith.group(1) == var:
            k = int(arith.group(2))
            seconds += k * count * (count + 1) // 2
            continue
        inner = SLEEP.search(tail)
        if inner:
            seconds += count * int(inner.group(1))
    return seconds / 60.0


def jobs_that_outwait_their_timeout():
    """[(workflow, job, timeout_minutes, budget_minutes)] where a job can wait past its own timeout."""
    out = []
    for p in sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml")):
        try:
            text = p.read_text(encoding="utf-8")
            doc = parse(text)
        except (yaml.YAMLError, OSError):
            continue
        jobs = (doc or {}).get("jobs") if isinstance(doc, dict) else {}
        # The per-job timeout is read from the file's own text: a job without one inherits the 360-minute default,
        # and 360 minutes of waiting is not the shape this rule is about.
        blocks = re.split(r'^  (?=[A-Za-z0-9_-]+:\s*$)', text, flags=re.M)
        for jid, job in (jobs or {}).items():
            if not isinstance(job, dict):
                continue
            # startswith, not a `$`-anchored match: `$` without re.M only matches the end of the whole block, so
            # every job was compared against a pattern that could never hold and the rule measured nothing.
            block = next((b for b in blocks if b.startswith(jid + ':')), "")
            m = TIMEOUT.search(block)
            if not m:
                continue
            t = int(m.group(1))
            body = "\n".join(str(s.get("run") or "") for s in (job.get("steps") or []) if isinstance(s, dict))
            budget = wait_budget_minutes(body)
            if budget > t:
                out.append((p.name, jid, t, round(budget, 1)))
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


def main():
    if "--self-test" in sys.argv:
        return self_test()
    if "--prove" in sys.argv:
        return prove()
    files = sorted(WF.glob("*.yml")) + sorted(WF.glob("*.yaml"))
    fatal, warnings = [], []
    for p in files:
        f, w = check_text(p.read_text(encoding="utf-8"), str(p))
        fatal += f
        warnings += w
    for w in warnings:
        print("warning: " + w)
    for wf, jid, t, budget in jobs_that_outwait_their_timeout():
        fatal.append(findings.format_finding(
            wf, None, "job %s can wait %.0f minute(s) and its timeout-minutes is %d - a job that outwaits its own "
            "timeout is reported by GitHub as CANCELLED, not failed, so a good publish reads as somebody having "
            "stopped it. Give the wait a budget under the timeout, or raise the timeout above the wait"
            % (jid, budget, t)))
    for wf, jid, interp, path in interpreter_mismatches():
        fatal.append(findings.format_finding(
            wf, None, "job %s runs `%s %s`, and %s cannot read a %s file - the step dies at the first line of the "
            "file that is not in its syntax, which reads as a broken machine and is a broken invocation"
            % (jid, interp, path, interp, path.rsplit(".", 1)[-1])))
    for p in files:
        why = raw_router_dispatch(str(p), p.read_text(encoding="utf-8"))
        if why:
            fatal.append(findings.format_finding(str(p), None, why))
    for path, wf, job in referenced_jobs():
        fatal.append(findings.format_finding(
            path, None, "names %s:%s, and %s does not define a job called %s. A job id is part of a caller's "
            "contract: rename it here in the same commit, or do not rename it" % (wf, job, wf, job)))
    for f in fatal:
        print(f)
    if fatal:
        print('FAIL: %d problem(s) - a workflow GitHub would reject as written, a key the schema does not have, a '
              '<workflow>:<job> reference to a job that file does not define, or a step running a file with an '
              'interpreter that cannot read it. Each line above names the file and the reason' % len(fatal))
    print(f"workflow-shape: {len(files)} files, {len(fatal)} fatal, {len(warnings)} warnings")
    return 1 if fatal else 0


if __name__ == "__main__":
    sys.exit(main())
