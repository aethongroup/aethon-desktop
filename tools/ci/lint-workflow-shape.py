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
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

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
    print("self-test: clean file passes, planted top-level key is caught, missing retention warns, and a job "
          "name joined onto the jobs: line is caught while the same file split across two lines passes")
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
    for f in fatal:
        print(f)
    if fatal:
        print('FAIL: %d workflow file(s) would be rejected by GitHub as written, or carry a key the schema '
              'does not have - each line above names the file, the line and the reason' % len(fatal))
    print(f"workflow-shape: {len(files)} files, {len(fatal)} fatal, {len(warnings)} warnings")
    return 1 if fatal else 0


if __name__ == "__main__":
    sys.exit(main())
