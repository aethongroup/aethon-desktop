#!/usr/bin/env python3
"""The fleet's failures and its could-not-measures, counted on separate lines.

Ruled 2026-12-18: a could-not-measure is its own verdict, never a failure and never a pass. A red means the
thing was measured and it is wrong; UNMEASURED means nobody knows yet, and collapsing the two is how a fleet
looks monitored while nothing is measured.

GitHub has no third run conclusion, so the distinction lives in the failing job's own annotations: a run whose
failed jobs say COULD-NOT-RUN or COULD-NOT-MEASURE is counted as UNMEASURED, not as a failure. Anything older
than a day is printed as a defect in the instrument rather than in the product.

Ruled 2026-12-29: a HOLD is its own state too. A run that stopped before it shipped - waiting for a release, between
cuts, already covered, superseded, nothing to deploy - is not a ship and is not a defect. Those runs now exit
non-zero and say HOLD in their first words, so the state has to be counted where a reader looks, or the fleet
learns that red means nothing. A hold beside a real failure is still a failure: a defect is never excused by a
neighbour that was only waiting.

Usage: fleet-verdicts.py [--hours 6] [--repos a,b,c]
Exit: 0 always - this is a report. It never decides that anything is fine.
"""
import datetime
import json
import os
import sys
import urllib.error
import urllib.request

DEFAULT_REPOS = ["aethon-desktop", "site-datum", "eon", "orion-web", "forge", "ident", "lucid", "prism", "cortex"]
UNMEASURED = ("COULD-NOT-RUN", "COULD-NOT-MEASURE", "UNMEASURED")
DEFECT = ("FAIL:", "RED:", "Error:")


def api(url, tok):
    req = urllib.request.Request(url, headers={
        "Authorization": "Bearer " + tok,
        "Accept": "application/vnd.github+json",
        "User-Agent": "fleet-verdicts",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def classify(said):
    """hold, unmeasured or failure, from the failing jobs' own annotations.

    The rule is 2026-12-18's: a could-not-measure is its own verdict, never a failure and never a pass. A run
    whose failed jobs say COULD-NOT-RUN or COULD-NOT-MEASURE is UNMEASURED; anything else that failed is a
    failure. The runner's own deprecation notices are ignored - they sit on every job and name nothing.

    2026-12-29 adds HOLD: a run that says it stopped before it shipped is a state, not a defect, and it is never
    counted as a ship either. Order matters - a check that could not look is UNMEASURED even if it also says
    HOLD, and a hold beside a real failure is a failure, because a defect is not excused by a neighbour that was
    only waiting.
    """
    text = "\n".join(l for l in (said or [])
                      if "Node.js 20" not in l and "deprecated" not in l and "Retention days" not in l)
    for w in UNMEASURED:
        if w in text:
            return "unmeasured"
    for w in DEFECT:
        if w in text:
            return "failure"
    if "HOLD" in text:
        return "hold"
    return "failure"


def self_test():
    cases = [
        ("a job that said it could not run is unmeasured", ["COULD-NOT-RUN: the site did not answer"], "unmeasured"),
        ("a job that said it could not measure is unmeasured", ["COULD-NOT-MEASURE: both hosts silent"], "unmeasured"),
        ("a job that said UNMEASURED is unmeasured", ["UNMEASURED: the alias record and the route disagree"], "unmeasured"),
        ("a job whose annotation names a disagreement is a failure", ["FAIL: served id v1, this run named v2"], "failure"),
        ("an empty annotation set is a failure, not an unmeasured", [], "failure"),
        ("a deprecation notice alone is a failure, not an unmeasured", ["Node.js 20 is deprecated"], "failure"),
        ("a deprecation notice beside a real failure does not hide it", ["Node.js 20 is deprecated", "FAIL: two rows disagree"], "failure"),
        ("a deprecation notice beside a could-not-run still reads unmeasured", ["Node.js 20 is deprecated", "COULD-NOT-RUN: nothing was read"], "unmeasured"),
        ("a run that says it stopped before shipping is a hold, not a failure", ["HOLD: waiting for the desktop release that carries 1.10.182"], "hold"),
        ("a hold that names why it waits is still a hold", ["HOLD: between cuts - the next cut stamps the id into the carriers"], "hold"),
        ("a hold beside a real failure is a failure", ["HOLD: waiting for the release", "FAIL: served id v1, this run named v2"], "failure"),
        ("a could-not-run beside a hold is unmeasured, not a hold", ["HOLD: between cuts", "COULD-NOT-RUN: the site did not answer"], "unmeasured"),
    ]
    bad = 0
    for label, said, want in cases:
        got = classify(said)
        if got == want:
            print("PASS self-test: " + label)
        else:
            bad += 1
            print("FAIL self-test: %s (got %s, wanted %s)" % (label, got, want))
    if bad:
        print("FAIL: %d self-test case(s)" % bad)
        return 1
    print("PASS: the failure/unmeasured split behaves on all %d planted shapes" % len(cases))
    return 0


def annotations(job, tok):
    url = job.get("check_run_url")
    if not url:
        return []
    try:
        return [a.get("message") or "" for a in api(url + "/annotations", tok)]
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
        return []


def main(argv):
    tok = os.environ.get("GITHUB_TOKEN") or ""
    hours = 6.0
    repos = DEFAULT_REPOS
    i = 0
    while i < len(argv):
        if argv[i] == "--hours":
            hours = float(argv[i + 1]); i += 2
        elif argv[i] == "--self-test":
            i += 1
        elif argv[i] == "--repos":
            repos = [r for r in argv[i + 1].split(",") if r]; i += 2
        else:
            print("unknown argument %s" % argv[i], file=sys.stderr); return 2
    if "--self-test" in argv:
        return self_test()
    if not tok:
        print("COULD-NOT-RUN: GITHUB_TOKEN is not set, so nothing was read")
        return 0

    now = datetime.datetime.now(datetime.timezone.utc)
    since = (now - datetime.timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")
    fails, unmeasured, holds, stale, in_flight = [], [], [], [], 0
    never_ran, cancelled_after_start, cancel_unknown = [], [], 0
    for repo in repos:
        try:
            d = api("https://api.github.com/repos/aethongroup/%s/actions/runs?created=>%s&per_page=100" % (repo, since), tok)
        except (urllib.error.HTTPError, urllib.error.URLError, ValueError) as e:
            print("COULD-NOT-RUN: %s could not be listed (%s)" % (repo, e))
            continue
        runs = d.get("workflow_runs") or []
        in_flight += sum(1 for r in runs if r.get("status") in ("in_progress", "queued", "pending"))
        for r in runs:
            if r.get("conclusion") != "cancelled":
                continue
            # A RUN THAT NEVER STARTED IS NOT A CANCELLED RUN. Measured 2026-12-23: LUCID's 51236880297 arrived
            # in the summary as a failure with no failed job - its mac job sat fifteen and a half minutes, ran
            # zero steps, and was cancelled, and the one line the fleet prints said "cancelled" beside runs that
            # had work in flight. "No runner was ever acquired" is a fact about the queue; "cancelled with a job
            # running" is a fact about a decision. They are counted and printed separately.
            row = (repo, r["id"], r["name"], r["head_sha"][:7], r["created_at"])
            try:
                jobs = api("https://api.github.com/repos/aethongroup/%s/actions/runs/%s/jobs?per_page=100" % (repo, r["id"]), tok)
            except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
                cancel_unknown += 1
                continue
            js = jobs.get("jobs")
            if js is None:
                cancel_unknown += 1
            elif not js or all(len(j.get("steps") or []) == 0 for j in js):
                never_ran.append(row)
            else:
                cancelled_after_start.append(row)
        for r in runs:
            if r.get("conclusion") != "failure":
                continue
            row = (repo, r["id"], r["name"], r["head_sha"][:7], r["created_at"])
            try:
                jobs = api("https://api.github.com/repos/aethongroup/%s/actions/runs/%s/jobs?per_page=100" % (repo, r["id"]), tok)
            except (urllib.error.HTTPError, urllib.error.URLError, ValueError):
                jobs = {"jobs": []}
            failed = [j for j in (jobs.get("jobs") or []) if j.get("conclusion") == "failure"]
            said = []
            for j in failed:
                said.extend(annotations(j, tok))
            text = "\n".join(said)
            verdict = classify(said) if failed else "failure"
            if verdict == "unmeasured":
                unmeasured.append(row + (said,))
            elif verdict == "hold":
                holds.append(row + (said,))
            else:
                fails.append(row + (said,))

    def first_cause(said):
        for line in said:
            flat = line.replace("\n", " | ")
            # The runner's own deprecation notices sit on every job and name nothing about the failure.
            if "Node.js 20" in flat or "deprecated" in flat or "Retention days" in flat:
                continue
            for w in ("HOLD:", "FAIL:", "RED:", "COULD-NOT-RUN", "COULD-NOT-MEASURE", "Error:"):
                if w in flat:
                    return flat[flat.index(w):][:200]
        for line in said:
            flat = line.replace("\n", " | ")
            if "Node.js 20" not in flat and "deprecated" not in flat and "Retention days" not in flat:
                return flat[:200]
        return ""

    print("WINDOW: last %gh to %s" % (hours, now.strftime("%Y-%m-%dT%H:%M:%SZ")))
    print("FAILURES: %d (measured, and wrong)" % len(fails))
    for repo, rid, name, sha, created, said in fails:
        print("  %s %s %-40s %s  %s" % (repo, rid, name[:40], sha, first_cause(said)))
    print("UNMEASURED: %d (nobody knows yet - not a failure, and not a pass)" % len(unmeasured))
    for repo, rid, name, sha, created, said in unmeasured:
        age = (now - datetime.datetime.fromisoformat(created.replace("Z", "+00:00"))).total_seconds() / 3600.0
        flag = "  STALE-INSTRUMENT" if age > 24 else ""
        print("  %s %s %-40s %s  %.1fh  %s%s" % (repo, rid, name[:40], sha, age, first_cause(said), flag))
    print("HOLD: %d (stopped before it shipped - not a ship, and not a defect)" % len(holds))
    for repo, rid, name, sha, created, said in holds:
        age = (now - datetime.datetime.fromisoformat(created.replace("Z", "+00:00"))).total_seconds() / 3600.0
        print("  %s %s %-40s %s  %.1fh  %s" % (repo, rid, name[:40], sha, age, first_cause(said)))
    print("NEVER RAN: %d (cancelled before a single step ran - no runner acquired, or the queue dropped it)" % len(never_ran))
    for repo, rid, name, sha, created in never_ran:
        print("  %s %s %-40s %s  %s" % (repo, rid, name[:40], sha, created))
    print("CANCELLED AFTER START: %d (a job was running when it was cancelled)" % len(cancelled_after_start))
    if cancel_unknown:
        print("CANCEL UNMEASURED: %d (the run's jobs could not be read, so which of the two it was is unknown)" % cancel_unknown)
    print("IN FLIGHT: %d" % in_flight)
    if not fails and not unmeasured:
        print("PASS: nothing failed and nothing was left unmeasured in the window (%d held)" % len(holds))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
