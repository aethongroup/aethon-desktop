#!/usr/bin/env python3
"""Who acts on this red? One answer per job name, and silence is not an answer.

WHY THIS EXISTS. Three times on 2027-01-02 a gate was loud, correct, and unread: the publish-gate suite printed three
FAILs on every push for six days, the expression-cap lint named the file and the character count and its red sat in a
hygiene run nobody opened, and a deploy printed its own skip and looked finished. Volume was never the problem. Nothing
in the loop required a person to have seen the number.

So the receipt that files a red resolves an owner for every job it names, and FAILS when it cannot. The failure lands on
the reporter rather than on the ignored check, which is the only direction that has ever worked here.

usage: red-owners.py JOB_NAME [JOB_NAME ...] [--map FILE] [--self-test]
exit:  0 every name has an owner; 1 a name has no owner, or its owner is 'unowned'; 3 the map could not be read
"""
import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_MAP = HERE / "red-owners.json"


def load(path):
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    jobs = d.get("jobs")
    if not isinstance(jobs, dict):
        raise ValueError("no jobs object")
    return jobs


def resolve(jobs, name):
    """An owner, or None. Exact first, then the job name as the API reports it with its matrix suffix stripped."""
    if name in jobs:
        return jobs[name]
    base = name.split(" (")[0].strip()
    if base in jobs:
        return jobs[base]
    return None


def self_test():
    jobs = {"owned-job": "lane-a", "unowned-job": "unowned", "matrix (windows)": "lane-b"}
    cases = [
        ("an owned job resolves to its lane", resolve(jobs, "owned-job"), "lane-a"),
        ("a job that is not in the map has no owner", resolve(jobs, "never-heard-of-it"), None),
        ("a matrix suffix does not hide an owner", resolve(jobs, "matrix (windows)"), "lane-b"),
        ("'unowned' is a value, not an absence", resolve(jobs, "unowned-job"), "unowned"),
    ]
    bad = 0
    for name, got, want in cases:
        if got != want:
            print(f"FAIL self-test: {name} -> {got!r}, wanted {want!r}")
            bad += 1
    if bad:
        print(f"red-owners self-test: FAILED ({bad} of {len(cases)})")
        return 1
    print(f"red-owners self-test: {len(cases)} passed")
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("jobs", nargs="*")
    ap.add_argument("--map", default=str(DEFAULT_MAP))
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    try:
        jobs = load(a.map)
    except Exception as e:  # noqa: BLE001 - the message is the finding
        print(f"COULD-NOT-RUN: {a.map} could not be read ({e}), so who acts on this red was not measured", file=sys.stderr)
        return 3
    if not a.jobs:
        print("COULD-NOT-RUN: no job names were given, so no owner was resolved. A receipt that names nothing cannot say who acts.", file=sys.stderr)
        return 3
    unowned = []
    for name in a.jobs:
        owner = resolve(jobs, name)
        if owner is None:
            print(f"UNOWNED: {name} - no lane in {a.map} claims this check, so a red in it reaches nobody in particular")
            unowned.append(name)
        elif owner.strip().lower() == "unowned":
            print(f"UNOWNED: {name} - {a.map} says this check has no owner, which is a fact about ownership rather than about the check")
            unowned.append(name)
        else:
            print(f"owner: {name} -> {owner}")
    if unowned:
        print(f"FAIL: {len(unowned)} red(s) in this run have no owner. A red nobody owns is a red nobody reads, which is the "
              "failure this receipt exists to prevent - give it a lane in tools/ci/red-owners.json, or say 'unowned' and "
              "the failure is about ownership rather than about the check.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
