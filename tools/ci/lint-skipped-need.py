#!/usr/bin/env python3
"""A job that runs when its need was SKIPPED must say what it requires of that need.

WHY THIS EXISTS. alhayat-room-web-deploy.yml's readback job carries
`if: always() && needs.deploy.outputs.held != '1' && needs.deploy.outputs.superseded != '1'`. When
deploy is skipped its outputs are empty strings, so both comparisons are true and the readback runs
against a deploy that never happened. Run 52607604993, 2026-12-29: "Did the payload move?" answered
payload=false, before and deploy were SKIPPED, and the readback still printed "the site serves an
OLDER build than this run deployed" about a run that deployed nothing. A refusal, a skip and a
success have to be three different things to that job.

THE RULE, and it is narrow on purpose. A job is in scope when its `if` contains always(), failure() or
cancelled() - those are the conditions that let a job run when a need did not succeed - AND it
compares one of that need's outputs against a NON-EMPTY literal with `!=`. A skipped need produces an
empty string, and `'' != '1'` is true, so such a guard passes on a need that never ran. The job must
then do one of two things: check `needs.<job>.result`, or prove the output exists by also comparing
it against '' - either one separates a refusal from a skip.

A job with no status function is not in scope, and that is measured rather than assumed: run
52607604993's apk-cut carries the same two comparisons and no always(), and GitHub skipped it when
deploy was skipped. The framework already keeps that one shut; this rule is for the jobs that open the
door themselves.

Usage:
  python3 tools/ci/lint-skipped-need.py [--root .] [--self-test]
Exit: 0 clean, 1 findings, 3 could not read the tree.
"""
import argparse
import os
import re
import sys

try:
    import yaml
except ImportError:
    print("COULD-NOT-RUN: PyYAML is not installed, so no workflow was read", file=sys.stderr)
    sys.exit(3)

STATUS = re.compile(r"\b(always|failure|cancelled)\s*\(\s*\)")
COMPARE = re.compile(r"needs\.([A-Za-z0-9_-]+)\.outputs\.([A-Za-z0-9_-]+)\s*!=\s*'([^']*)'")


def problems(doc, name="workflow"):
    out = []
    for job_name, job in ((doc or {}).get("jobs") or {}).items():
        if not isinstance(job, dict):
            continue
        if not job.get("needs"):
            continue
        cond = str(job.get("if") or "")
        if not STATUS.search(cond):
            continue
        reported = set()
        for dep, output, literal in COMPARE.findall(cond):
            if literal == "":
                continue  # `!= ''` is the proof the output exists, not a guard that skips it
            if ("needs.%s.result" % dep) in cond:
                continue
            if re.search(r"needs\.%s\.outputs\.%s\s*!=\s*''" % (re.escape(dep), re.escape(output)), cond):
                continue
            if dep in reported:
                continue  # one finding per job: a guard is one decision, not one per field it reads
            reported.add(dep)
            out.append("%s: job %r runs on %s() and reads needs.%s.outputs.%s, but nothing in its if "
                       "says that job %r succeeded - a skipped %r leaves that output empty, '' != %r is "
                       "true, and this job runs against a job that never ran. Require needs.%s.result == "
                       "'success' (or prove the output exists with != '')"
                       % (name, job_name, STATUS.search(cond).group(1), dep, output, dep, dep, literal, dep))
    return out


def load(root):
    path = os.path.join(root, ".github", "workflows")
    if not os.path.isdir(path):
        print("COULD-NOT-RUN: no .github/workflows under %s" % root, file=sys.stderr)
        sys.exit(3)
    docs = []
    for fn in sorted(os.listdir(path)):
        if not fn.endswith((".yml", ".yaml")):
            continue
        try:
            doc = yaml.safe_load(open(os.path.join(path, fn), encoding="utf-8"))
        except Exception as exc:
            print("COULD-NOT-RUN: %s does not parse (%s), so its jobs were not read" % (fn, exc), file=sys.stderr)
            sys.exit(3)
        docs.append((fn, doc))
    if not docs:
        print("COULD-NOT-RUN: %s holds no workflow files" % path, file=sys.stderr)
        sys.exit(3)
    return docs


def self_test():
    import copy
    docs = dict(load(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
    name = "alhayat-room-web-deploy.yml"
    if name not in docs:
        print("COULD-NOT-RUN: %s is not in the tree, so the fixture has nothing to drive" % name, file=sys.stderr)
        return 3
    doc = docs[name]
    failures = []

    # THE FIXTURE THAT MATTERS: put the defect back and this check must name it.
    old = copy.deepcopy(doc)
    old["jobs"]["readback"]["if"] = ("always() && needs.deploy.outputs.held != '1' && "
                                     "needs.deploy.outputs.superseded != '1'")
    if not problems(old, name):
        failures.append("the check passed a readback that runs on always() and never asks whether the "
                        "deploy succeeded - that is the defect it exists for")

    # A guard that proves the output exists is not this defect, and must not be reported.
    proves = copy.deepcopy(doc)
    proves["jobs"]["readback"]["if"] = ("always() && needs.deploy.outputs.held != '' && "
                                        "needs.deploy.outputs.held != '1'")
    if problems(proves, name):
        failures.append("the check reported a guard that proves its output exists with != ''")

    # A job with no status function is out of scope: GitHub skips it when the need is skipped.
    plain = copy.deepcopy(doc)
    plain["jobs"]["readback"]["if"] = ("needs.deploy.outputs.held != '1' && "
                                       "needs.deploy.outputs.superseded != '1'")
    if problems(plain, name):
        failures.append("the check reported a job with no always()/failure()/cancelled(), which GitHub "
                        "already skips when its need is skipped")

    for f in failures:
        print("FAIL: %s" % f, file=sys.stderr)
    if failures:
        return 1
    print("PASS: a job that opens the door on always()/failure()/cancelled() and reads a need's output "
          "must require that need to have succeeded or prove the output exists; the fixture drives the "
          "old readback guard and it is named, the two guards that are correct are not, and a job with "
          "no status function is left to the framework")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    findings = []
    for fn, doc in load(args.root):
        findings += problems(doc, fn)
    for f in findings:
        print("FAIL: %s" % f)
    if findings:
        print("%d finding(s)" % len(findings))
        return 1
    print("PASS: no job runs on a status function while reading an output of a need it never requires "
          "to have succeeded")
    return 0


if __name__ == "__main__":
    sys.exit(main())
