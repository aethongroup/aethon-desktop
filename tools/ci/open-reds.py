#!/usr/bin/env python3
"""The fleet's open-red count, and the newest red's own sentence, in one file.

WHY. A red that files an issue nobody opens is a red nobody read. On 2027-01-02 three gates were loud and correct and
unread in one day, and the fix is not more volume - it is putting the number where work gets chosen rather than where the
red gets filed. Every lane's wake opens by reading this file and saying the number before it does anything else, so a count
that stops moving while reds are known is visible in the same place the next job is picked.

WHAT IT IS. A cache of one measurement, written by this tool and read by a person or a wake. It is never the source of
truth: the Actions API is, and this tool is the only thing that writes it, so a stale file says "generated <when>" rather
than pretending to be current.

usage: open-reds.py [--repo OWNER/NAME] [--window N] [--out FILE] [--self-test]
exit:  0 written (or self-test passed); 3 the runs could not be read, so nothing was measured
"""
import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = HERE / "open-reds.json"


def summarise(runs, failed_jobs):
    """Pure: the count and the newest sentence, from data. A run is open when it concluded failure or cancelled."""
    open_runs = [r for r in runs if r.get("conclusion") in ("failure", "cancelled")]
    newest = None
    for r in sorted(open_runs, key=lambda r: r.get("created_at") or "", reverse=True):
        jobs = failed_jobs.get(r.get("id"), [])
        newest = {
            "run": r.get("id"),
            "workflow": r.get("name"),
            "created_at": r.get("created_at"),
            "jobs": jobs,
            "sentence": (r.get("sentence") or "").strip(),
        }
        break
    return {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "open": len(open_runs),
        "window": len(runs),
        "newest": newest,
    }


def self_test():
    runs = [
        {"id": 3, "name": "b", "conclusion": "failure", "created_at": "2027-01-02T09:00:00Z", "sentence": "FAIL: the newest one"},
        {"id": 2, "name": "a", "conclusion": "failure", "created_at": "2027-01-02T08:00:00Z"},
        {"id": 1, "name": "c", "conclusion": "success", "created_at": "2027-01-02T07:00:00Z"},
    ]
    s = summarise(runs, {3: ["job-one"], 2: ["job-two"]})
    cases = [
        ("only the reds are counted", s["open"], 2),
        ("the newest red is the newest by time, not by order", s["newest"]["run"], 3),
        ("its own sentence is carried", s["newest"]["sentence"], "FAIL: the newest one"),
        ("its failing jobs are named", s["newest"]["jobs"], ["job-one"]),
        ("an all-green window counts zero", summarise([runs[2]], {})["open"], 0),
        ("a window with no reds has no newest red", summarise([runs[2]], {})["newest"], None),
    ]
    bad = 0
    for name, got, want in cases:
        if got != want:
            print(f"FAIL self-test: {name} -> {got!r}, wanted {want!r}")
            bad += 1
    if bad:
        print(f"open-reds self-test: FAILED ({bad} of {len(cases)})")
        return 1
    print(f"open-reds self-test: {len(cases)} passed")
    return 0


def gh_json(args):
    out = subprocess.run(["gh", *args], capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError((out.stderr or out.stdout).strip().splitlines()[-1:] or ["gh failed"])
    return json.loads(out.stdout or "{}")


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="aethongroup/aethon-desktop")
    ap.add_argument("--window", type=int, default=60)
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    try:
        runs = gh_json(["api", f"repos/{a.repo}/actions/runs?per_page={a.window}"]).get("workflow_runs") or []
        if not runs:
            raise RuntimeError("the runs list came back empty")
        failed = {}
        for r in runs:
            if r.get("conclusion") not in ("failure", "cancelled"):
                continue
            jobs = gh_json(["api", f"repos/{a.repo}/actions/runs/{r['id']}/jobs"]).get("jobs") or []
            names = [j.get("name") for j in jobs if j.get("conclusion") == "failure"]
            failed[r["id"]] = names
            # THE RED'S OWN SENTENCE, from the first failing job's log that can be read. A receipt that says only "job X
            # failed" makes a reader open the log to learn anything, which is the step where reading stops.
            for j in jobs:
                if j.get("conclusion") != "failure":
                    continue
                try:
                    log = subprocess.run(["gh", "api", f"repos/{a.repo}/actions/jobs/{j['id']}/logs"],
                                         capture_output=True, text=True)
                    for line in (log.stdout or "").splitlines():
                        t = line.strip()
                        for marker in ("FAIL:", "COULD-NOT-RUN:", "REFUSED:"):
                            if marker in t:
                                r["sentence"] = t[t.index(marker):][:400]
                                break
                        if r.get("sentence"):
                            break
                except Exception:  # noqa: BLE001 - a log that cannot be read is not a sentence
                    pass
                break
    except Exception as e:  # noqa: BLE001 - the message is the finding
        print(f"COULD-NOT-RUN: the runs of {a.repo} could not be read ({e}), so the open-red count was not measured", file=sys.stderr)
        return 3
    data = summarise(runs, failed)
    Path(a.out).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"open reds: {data['open']} of the last {data['window']} runs")
    if data["newest"]:
        print(f"newest: run {data['newest']['run']} {data['newest']['workflow']} at {data['newest']['created_at']}")
        if data["newest"]["sentence"]:
            print(f"        {data['newest']['sentence']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
