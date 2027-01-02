#!/usr/bin/env python3
"""The fleet's open-red count, and the newest red's own sentence, in one file.

WHY. A red that files an issue nobody opens is a red nobody read. On 2027-01-02 three gates were loud and correct and
unread in one day, and the fix is not more volume - it is putting the number where work gets chosen rather than where the
red gets filed. Every lane's wake opens by reading this file and saying the number before it does anything else, so a count
that stops moving while reds are known is visible in the same place the next job is picked.

WHY NO SCHEDULE REFRESHES IT. A workflow that rewrote this file on a timer would be the obvious design and it cannot
run here: this account refuses private-repo Actions minutes, so a scheduled job is a job that never starts - a new
instance of the defect the file exists to remove. The refresh lives in the lanes' own wakes, which already fire, and every
line ends with the time it was measured so a reader knows how old the number is without asking anyone.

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
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = HERE / "open-reds.json"


def classify_cancellations(runs, run_facts):
    """WHY A RUN WAS CANCELLED, AS A COUNT WITH REASONS RATHER THAN A NUMBER TO TUNE A SETTING BY.

    Three different things end up as "cancelled" and they are not one defect. A run superseded by a newer push is the
    system working. A run dropped before any runner took it is a concurrency group sharing a name across products, or a
    person clearing a queue. A run cancelled while it was running is a person, or a group doing it. The API does not
    say who cancelled a run, so the last two are one bucket with its own sentence instead of a guess.
    """
    out = {"superseded": 0, "replaced_while_running": 0, "killed_no_successor": 0, "never_started_no_successor": 0}
    for r in runs:
        if r.get("conclusion") != "cancelled":
            continue
        newer = any(
            o.get("workflow_id") == r.get("workflow_id")
            and o.get("head_branch") == r.get("head_branch")
            and (o.get("created_at") or "") > (r.get("created_at") or "")
            for o in runs
        )
        facts = run_facts.get(r.get("id"), {})
        started = facts.get("started", 0) > 0
        # FOUR BUCKETS, BECAUSE "13 CANCELLED" IS A NUMBER THAT MAKES SOMEONE TUNE A SETTING THAT WAS NEVER THE PROBLEM.
        # A run a newer push replaced is the system working, whether or not a runner had picked it up. A run killed with
        # nothing behind it is the only one worth a person's attention: the API does not say who cancelled it, so it is
        # named as the bucket it is rather than attributed to a concurrency group that may have had nothing to do with it.
        if started and newer:
            out["replaced_while_running"] += 1
        elif started:
            out["killed_no_successor"] += 1
        elif newer:
            out["superseded"] += 1
        else:
            out["never_started_no_successor"] += 1
    out["total"] = sum(v for k, v in out.items() if k != "note")
    out["note"] = (
        "superseded = never started, a newer run of the same workflow on the same branch replaced it: the system working. "
        "replaced_while_running = a job was already on a runner when the next push cancelled it: cancel-in-progress doing "
        "its job. killed_no_successor = a job was running and nothing replaced the run: this is the bucket a person "
        "should look at. never_started_no_successor = dropped before any runner took it, with nothing behind it: a "
        "concurrency group sharing a name across products, or a person clearing a queue. The API does not say who "
        "cancelled a run, so these are named as buckets rather than attributed."
    )
    return out


def summarise(runs, failed_jobs, run_facts=None, window_hours=None, since=None, truncated=False):
    """Pure: the count, the newest sentence and the reason each cancellation ended, from data."""
    run_facts = run_facts or {}
    open_runs = [r for r in runs if r.get("conclusion") in ("failure", "cancelled")]
    failures = [r for r in open_runs if r.get("conclusion") == "failure"]
    # THE NEWEST RED IS THE NEWEST RUN WITH A FAILED JOB IN IT, not simply the newest open run. A cancelled run is open
    # and carries no failing job - it is the run a newer push replaced - and putting one at the top of this file hands
    # the reader a red with nothing to read: the first version of this file named a cancelled "Shared helpers" run as
    # the newest red, with an empty sentence, while the two refused workflow files behind it were the actual finding.
    # A cancellation is still counted, separately, because a run that never finished is not a green either.
    with_failures = [r for r in failures if failed_jobs.get(r.get("id"))]
    newest = None
    for r in sorted(with_failures or failures, key=lambda r: r.get("created_at") or "", reverse=True):
        newest = {
            "run": r.get("id"),
            "workflow": r.get("name"),
            "created_at": r.get("created_at"),
            "jobs": failed_jobs.get(r.get("id"), []),
            "steps": r.get("steps") or [],
            "sentence": (r.get("sentence") or "").strip(),
        }
        break
    return {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "open": len(open_runs),
        "failed": len(failures),
        "cancelled": classify_cancellations(runs, run_facts),
        "window": len(runs),
        "window_hours": window_hours,
        "truncated": bool(truncated),
        "since": since,
        "newest": newest,
    }


def one_line(summary):
    """THE ONE LINE A WAKE READS. One line, no JSON parse: the parent's rule was that a count nobody can read cheaply is
    a count nobody reads, so the file that a wake opens carries the number and the newest red's own sentence in a
    sentence, and the structured row sits beside it for anything that needs fields."""
    c = summary.get("cancelled") or {}
    parts = [
        ("at least " if summary.get("truncated") else "")
        + f"{summary['failed']} failed and {c.get('total', 0)} cancelled in the last "
        f"{summary.get('window_hours', '?')}h ({summary['window']} runs)",
        # THE SPLIT IS BY THE FACT, NOT BY WHICH WORD A BUCKET WAS GIVEN. Measured 2027-01-02: the first version of this
        # line put "34 superseded" on the expected side and "33 replaced while running" on the reader's side, and those
        # are the same fact with two labels - a newer run of the same workflow replaced the run - so 33 expected
        # cancellations sat on the side marked worth a reader, and a reader who opened them found pushes superseding
        # pushes and learned to ignore the line. That is the defect the split was meant to remove, reproduced inside the
        # split. What decides a side is whether a newer run of the same workflow explains the cancellation. What is left
        # is what no newer run explains: killed with nothing behind them, and dropped before starting with nothing
        # behind them. The four buckets stay as detail under whichever side they belong to.
        f"cancelled: {c.get('superseded', 0) + c.get('replaced_while_running', 0)} replaced by a newer run of the same "
        f"workflow (expected: {c.get('superseded', 0)} before a runner took them, {c.get('replaced_while_running', 0)} "
        f"while running); worth a reader: {c.get('killed_no_successor', 0) + c.get('never_started_no_successor', 0)} "
        f"({c.get('killed_no_successor', 0)} killed with nothing behind them, "
        f"{c.get('never_started_no_successor', 0)} dropped before starting with nothing behind them)",
    ]
    n = summary.get("newest")
    if n:
        what = n.get("sentence") or (n.get("steps") or [None])[0] or ", ".join(n.get("jobs") or []) or "no failing job named"
        parts.append(f"newest: {n.get('workflow')} at {n.get('created_at')} - {what}")
    else:
        parts.append("newest: no red in this window")
    # THE TIMES GO IN A TRAILING COMMENT, NOT IN THE SENTENCE. This file sits in tools/ci, whose baseline lint reads a
    # line's text before a trailing comment as its identity and refuses a date there - and it is right to: a date in an
    # identity is stale by tomorrow. Here the date is the measurement, which is exactly what the comment is for, and the
    # reader still sees how old the number is without asking anybody.
    times = [f"measured {summary['generated']}"]
    n2 = summary.get("newest")
    if n2 and n2.get("created_at"):
        times.append(f"newest red created {n2['created_at']}")
    return "; ".join(parts) + "  # " + "; ".join(times)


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
        ("a cancellation is counted apart from a failure", summarise(runs + [{"id": 4, "name": "c", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}], {3: ["job-one"], 2: ["job-two"]})["cancelled"]["total"], 1),
        ("the newest red is a run with a failing job, not a newer cancellation", summarise(runs + [{"id": 4, "name": "c", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}], {3: ["job-one"], 2: ["job-two"]})["newest"]["run"], 3),
        ("the failed step travels with the red", summarise([{"id": 5, "name": "e", "conclusion": "failure", "created_at": "2027-01-02T12:00:00Z", "steps": ["deploy"]}], {5: ["job"]})["newest"]["steps"], ["deploy"]),
        ("a cancellation with a newer run of the same workflow is superseded", summarise([{"id": 10, "workflow_id": 7, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}, {"id": 11, "workflow_id": 7, "head_branch": "main", "conclusion": "failure", "created_at": "2027-01-02T10:05:00Z"}], {11: ["j"]}, {10: {"started": 0}})["cancelled"]["superseded"], 1),
        ("a cancellation with no newer run and no job that started never started", summarise([{"id": 12, "workflow_id": 8, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}], {}, {12: {"started": 0}})["cancelled"]["never_started_no_successor"], 1),
        ("a cancellation that had started, with a newer run behind it, was replaced while running", summarise([{"id": 14, "workflow_id": 7, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}, {"id": 15, "workflow_id": 7, "head_branch": "main", "conclusion": "failure", "created_at": "2027-01-02T10:05:00Z"}], {15: ["j"]}, {14: {"started": 1}})["cancelled"]["replaced_while_running"], 1),
        ("a cancellation with a job that started and no successor was killed", summarise([{"id": 13, "workflow_id": 9, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T10:00:00Z"}], {}, {13: {"started": 2}})["cancelled"]["killed_no_successor"], 1),
        ("the one line carries the number and the newest sentence", "2 failed" in one_line(summarise(runs, {3: ["job-one"], 2: ["job-two"]})), True),
        ("the one line says the window it measured", "in the last 3h" in one_line(summarise(runs, {}, window_hours=3)), True),
        ("a truncated count says at least", one_line(summarise(runs, {}, window_hours=3, truncated=True)).startswith("at least"), True),
        # THE CASE THAT CATCHES THE SPLIT BEING DRAWN BY LABEL RATHER THAN BY FACT. A run replaced while it was running
        # is explained by a newer run exactly as a superseded one is, so both land on the expected side and the reader's
        # side carries only what no newer run explains. Five cancellations: two before a runner took them with a newer
        # run behind them, one while running with a newer run behind it, one killed with nothing behind it, one dropped
        # before starting with nothing behind it.
        ("both newer-run buckets are expected, and only the two with nothing behind them are a reader's business",
         one_line(summarise([
             {"id": 21, "workflow_id": 9, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T08:00:00Z"},
             {"id": 22, "workflow_id": 9, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T08:10:00Z"},
             {"id": 23, "workflow_id": 9, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T08:20:00Z"},
             {"id": 24, "workflow_id": 7, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T08:30:00Z"},
             {"id": 25, "workflow_id": 8, "head_branch": "main", "conclusion": "cancelled", "created_at": "2027-01-02T08:40:00Z"},
             {"id": 26, "workflow_id": 9, "head_branch": "main", "conclusion": "success", "created_at": "2027-01-02T08:50:00Z"},
         ], {}, {21: {"started": 0}, 22: {"started": 0}, 23: {"started": 1}, 24: {"started": 1}, 25: {"started": 0}}, window_hours=3)).count("worth a reader: 2"), 1),
        ("a failure with no failing job named is still a failure", summarise([{"id": 9, "name": "d", "conclusion": "failure", "created_at": "2027-01-02T11:00:00Z"}], {})["failed"], 1),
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
    ap.add_argument("--window", type=int, default=400, help="hard cap on runs considered")
    ap.add_argument("--since-hours", type=int, default=3, help="how far back to count, in hours")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--line", action="store_true", help="print the one line already in the file, no network")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if a.line:
        txt = Path(a.out).with_suffix(".txt")
        if not txt.exists():
            print(f"COULD-NOT-RUN: {txt} does not exist, so there is no measured count to read", file=sys.stderr)
            return 3
        print(txt.read_text(encoding="utf-8").strip())
        return 0
    try:
        # A TIME WINDOW, NOT A RUN COUNT. A fixed count of runs loses a red by aging out rather than by being fixed:
        # measured 2027-01-02, CORTEX site deploy had failed four times running, 68 runs were created after it inside
        # twenty minutes, and a 60-run window reported "no red in this window" - an absence that reads as all clear,
        # which is the defect this whole file exists to remove. The window is hours, and it pages until it reaches
        # the cutoff.
        cutoff = datetime.now(timezone.utc) - timedelta(hours=a.since_hours)
        runs = []
        page = 1
        while page <= 10:
            batch = gh_json(["api", f"repos/{a.repo}/actions/runs?per_page=100&page={page}"]).get("workflow_runs") or []
            if not batch:
                break
            runs.extend(batch)
            oldest = min((r.get("created_at") or "" for r in batch), default="")
            if oldest and oldest < cutoff.strftime("%Y-%m-%dT%H:%M:%SZ"):
                break
            page += 1
        in_window = [r for r in runs if (r.get("created_at") or "") >= cutoff.strftime("%Y-%m-%dT%H:%M:%SZ")]
        # A CAP THAT SILENTLY TRUNCATES TURNS A COUNT INTO A FLOOR. The fleet produced more than 400 runs in three
        # hours on 2027-01-02, so the cap bites; when it does, the file says "at least" rather than a number that reads
        # like a total.
        truncated = len(in_window) > a.window
        runs = in_window[: a.window]
        if not runs:
            raise RuntimeError("the runs list came back empty")
        failed = {}
        facts = {}
        for r in runs:
            if r.get("conclusion") not in ("failure", "cancelled"):
                continue
            jobs = gh_json(["api", f"repos/{a.repo}/actions/runs/{r['id']}/jobs"]).get("jobs") or []
            names = [j.get("name") for j in jobs if j.get("conclusion") == "failure"]
            failed[r["id"]] = names
            facts[r["id"]] = {"jobs": len(jobs), "started": len([j for j in jobs if j.get("started_at")])}
            # THE FAILED STEP, WHEN THE LOG GIVES NO SENTENCE. A job name says which workflow spoke; the step that went
            # red says what it was doing. Run 53268729143's deploy job has no FAIL:/COULD-NOT-RUN: line in its log at
            # all, and "deploy failed" is a name, not a finding - the step is the closest thing to its own words.
            steps = [st.get("name") for j in jobs if j.get("conclusion") == "failure" for st in (j.get("steps") or []) if st.get("conclusion") == "failure"]
            if steps:
                r["steps"] = [x for x in steps if x]
            # THE RED'S OWN SENTENCE, from the first failing job's log that can be read. A receipt that says only "job X
            # failed" makes a reader open the log to learn anything, which is the step where reading stops.
            if len(failed) > 3:
                continue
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
    data = summarise(runs, failed, facts, window_hours=a.since_hours, truncated=truncated,
                     since=cutoff.strftime("%Y-%m-%dT%H:%M:%SZ"))
    out = Path(a.out)
    out.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    # THE LINE BESIDE THE ROW. A wake opens this file, not the JSON: one line, no parse, and it names the newest red
    # by its own sentence or its failed step.
    out.with_suffix(".txt").write_text(one_line(data) + "\n", encoding="utf-8")
    print(one_line(data))
    print(f"open reds: {data['open']} of the last {data['window']} runs")
    if data["newest"]:
        print(f"newest: run {data['newest']['run']} {data['newest']['workflow']} at {data['newest']['created_at']}")
        if data["newest"]["sentence"]:
            print(f"        {data['newest']['sentence']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
