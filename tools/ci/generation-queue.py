#!/usr/bin/env python3
"""Who may generate, and who should stop before spending a runner on work that is already answered.

WHY THIS IS A FILE AND NOT FOUR LINES OF BASH. The decide job's gate counted runs whose status is
`in_progress` as "a generation in flight". A run parked in that very gate is `in_progress` too, so a
waiting run counted as a generating one and the queue became waiters waiting on waiters. Measured
2026-12-20 at 19:00Z, five runs of downloads-page were in flight at once - 50663934473 (push,
3b0c08ff2), 50664634074 (push, 0dc1e4dcd), 50665883791 (push, 2bd46e2dd), 50665884583 (release,
2bd46e2dd) and 50666350124 (push, b94d31682) - three of them sitting in the wait step holding a runner,
none of them generating, and each with a twenty-minute deadline to drain by. A gate that cannot tell the
state it guards from the state of waiting for it is the same defect as a stale page accusing a router it
never asked.

THE RULE THIS ADDS, and the sentence to keep: main is linear, so an older push's tree is contained in a
newer one and its generation is wasted work, not work that must happen. A push with a newer push already
in flight is therefore SUPERSEDED - it stops immediately, loudly, and generates nothing. A release is
never superseded: a tag is a deliberate act and two tags are never the same work, so a release keeps
waiting for the generation in flight and then decides on its own tree, exactly as before.

Usage:
  generation-queue.py --self ID --event EVENT [--runs-json FILE]   # prints superseded | go | wait <n>
  generation-queue.py --self-test
"""
import json
import subprocess
import sys
from pathlib import Path

IN_FLIGHT = {"in_progress", "queued", "pending", "waiting", "requested"}


def decide(self_id, event, runs):
    """The decision for one arrival. Pure: no clock, no network, no state."""
    self_id = int(self_id)
    rows = []
    for r in runs:
        try:
            rid = int(r.get("databaseId") or r.get("id"))
        except (TypeError, ValueError):
            continue
        rows.append({"id": rid, "status": str(r.get("status") or ""), "event": str(r.get("event") or "")})

    # 1. A push whose tree a newer push already carries is wasted work.
    if event == "push":
        newer = [r for r in rows if r["id"] > self_id and r["event"] == "push" and r["status"] in IN_FLIGHT]
        if newer:
            return "superseded", newer

    # 2. Otherwise: wait for a run that started earlier and is still in flight - EXCEPT that a release does
    #    not queue behind a push, a schedule or a dispatch.
    #
    #    A RELEASE OUTRANKS EARLIER ARRIVALS, and the reason is who can see the staleness. A push that waits
    #    ten minutes costs nobody anything: its generation is work on a tree that is already in main. A
    #    published release that waits ten minutes is an installed app not being offered the build the release
    #    page says is out, and the person who sees that has no way to know it is a queue. Measured
    #    2026-12-21: LUCID 1.10.109 published at 15:35:26Z, its release run created three seconds later, and
    #    it sat in this gate for fourteen minutes behind two older push generations while /latest served
    #    1.10.109 and /version still said 1.10.108.
    #
    #    What it still waits for is another RELEASE: two tags are two deliberate acts, and the second must
    #    not generate over the first. The one-generation-at-a-time rule this gate exists for is kept where
    #    it matters - the publish jobs carry their own concurrency groups (edge-deploy, deploy-datumhq), so
    #    two generations may overlap in the CPU and only one publishes at a time. The 2026-12-17 pile-up this
    #    gate was written for was three generations AND three publishes at once, which those groups now
    #    prevent independently.
    older = [r for r in rows if r["id"] < self_id and r["status"] in IN_FLIGHT]
    if event == "release":
        older = [r for r in older if r["event"] == "release"]
    if older:
        return "wait", older
    return "go", []


def simulate(arrivals, rule):
    """A queue in miniature. arrivals: [(id, event)] in arrival order.

    rule 'old' is what the workflow did until 2026-12-20: a run goes ahead only when no lower-id run is
    in_progress, and every arrival is in_progress from the moment it starts, so every arrival waits for
    the others and the queue drains by the deadline rather than by a generation finishing.
    rule 'new' is decide() above: pushes older than a newer push stop, the rest queue as before.
    """
    generating, waited, superseded = [], [], []
    for i, (rid, ev) in enumerate(arrivals):
        rows = [{"id": a[0], "event": a[1], "status": "in_progress"} for a in arrivals if a[0] != rid]
        if rule == "old":
            older = [r for r in rows if r["id"] < rid and r["status"] == "in_progress"]
            if older:
                waited.append(rid)          # twenty minutes of runner, then generates anyway
            generating.append(rid)
        else:
            verdict, _ = decide(rid, ev, rows)
            if verdict == "superseded":
                superseded.append(rid)
            elif verdict == "wait":
                waited.append(rid)
                generating.append(rid)
            else:
                generating.append(rid)
    return {"generating": generating, "waited": waited, "superseded": superseded}


def workflow_text():
    root = Path(__file__).resolve().parents[2]
    return (root / ".github" / "workflows" / "downloads-page.yml").read_text(encoding="utf-8")


def self_test():
    problems, cases = [], []

    def ok(cond, msg):
        cases.append(msg)
        if not cond:
            problems.append(msg)

    # THE PILE-UP MEASURED ON 2026-12-20 19:00Z, planted as it was.
    pile = [(50663934473, "push"), (50664634074, "push"), (50665883791, "push"),
            (50665884583, "release"), (50666350124, "push")]
    old = simulate(pile, "old")
    new = simulate(pile, "new")
    ok(len(old["waited"]) == 4,
       f"the old gate serialises the measured five-run pile-up: {len(old['waited'])} of the 5 runs wait for one another and all five still generate ({old['generating']})")
    ok(len(new["superseded"]) == 3,
       f"the new rule stops the three pushes that a newer push already carries ({new['superseded']})")
    ok(len(new["generating"]) == 2,
       f"and two runs still generate: the newest push and the release ({new['generating']})")
    ok(50666350124 in new["generating"],
       "the newest push generates - the tree everyone is waiting for is never the one that stops")
    ok(50665884583 in new["generating"],
       "a release is never superseded by a push: a tag is a deliberate act and two tags are never the same work")

    # A release alone, nothing newer: it goes.
    verdict, _ = decide(10, "release", [])
    ok(verdict == "go", f"a lone release goes ({verdict})")
    # A release behind an older PUSH generation: it goes, because a push that waits costs nobody anything
    # and a published release that waits is an installed app not being offered the release.
    verdict, _ = decide(10, "release", [{"databaseId": 9, "status": "in_progress", "event": "push"}])
    ok(verdict == "go", f"a release does not queue behind a push generation ({verdict})")
    # A release behind an older RELEASE: it waits, because two tags are two deliberate acts.
    verdict, _ = decide(10, "release", [{"databaseId": 9, "status": "in_progress", "event": "release"}])
    ok(verdict == "wait", f"a release still queues behind another release ({verdict})")
    # A release with a NEWER push present: still waits or goes, never superseded.
    verdict, _ = decide(10, "release", [{"databaseId": 11, "status": "in_progress", "event": "push"}])
    ok(verdict != "superseded", f"a newer push does not supersede a release ({verdict})")
    # A push with only an older run in flight: waits, does not supersede.
    verdict, _ = decide(10, "push", [{"databaseId": 9, "status": "in_progress", "event": "push"}])
    ok(verdict == "wait", f"a push behind an older generation waits for it ({verdict})")
    # A push with a newer push that has already finished: not superseded, it goes.
    verdict, _ = decide(10, "push", [{"databaseId": 11, "status": "completed", "event": "push"}])
    ok(verdict == "go", f"a finished newer push supersedes nothing ({verdict})")
    # A push with a newer release in flight: not superseded, it waits on nothing and goes.
    verdict, _ = decide(10, "push", [{"databaseId": 11, "status": "in_progress", "event": "release"}])
    ok(verdict == "go", f"a newer release does not supersede a push ({verdict})")

    # THE WIRING. A decision nobody calls is a decision that never happens: the workflow must run this
    # file, and the inline count it replaces must be gone.
    try:
        wf = workflow_text()
    except OSError as e:
        ok(False, f"the workflow could not be read ({e})")
        wf = ""
    ok("generation-queue.py" in wf, "downloads-page.yml runs generation-queue.py, so this decision is the one the gate makes")
    ok("select(.databaseId < $self)] | length" not in wf,
       "and the inline count that treated a waiting run as a generating one is gone")

    for c in cases:
        print(("PASS: " if c not in problems else "FAIL: ") + c)
    print(f"CASES RUN: {len(cases)}")
    if problems:
        print(f"SELFTEST FAIL ({len(cases) - len(problems)} of {len(cases)}): {len(problems)} of the queue properties do not hold - see above", file=sys.stderr)
        return 1
    print(f"SELFTEST PASS ({len(cases)} cases): a push a newer push already carries stops, a release never does, and the gate runs this file")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    self_id = event = runs_json = None
    for i, a in enumerate(argv):
        if a == "--self" and i + 1 < len(argv):
            self_id = argv[i + 1]
        elif a == "--event" and i + 1 < len(argv):
            event = argv[i + 1]
        elif a == "--runs-json" and i + 1 < len(argv):
            runs_json = argv[i + 1]
    if not self_id or not event:
        print("usage: generation-queue.py --self ID --event EVENT [--runs-json FILE]", file=sys.stderr)
        return 2
    if runs_json:
        try:
            runs = json.loads(Path(runs_json).read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            print(f"unreadable {e}", file=sys.stderr)
            return 3
    else:
        try:
            out = subprocess.run(
                ["gh", "run", "list", "--workflow", "downloads-page.yml", "--limit", "20",
                 "--json", "databaseId,status,event"],
                capture_output=True, text=True, timeout=60, check=True).stdout
            runs = json.loads(out or "[]")
        except (subprocess.SubprocessError, ValueError) as e:
            print(f"unreadable {e}", file=sys.stderr)
            return 3
    verdict, rows = decide(self_id, event, runs)
    if verdict == "superseded":
        print("superseded " + " ".join(str(r["id"]) for r in rows))
        return 0
    if verdict == "wait":
        print(f"wait {len(rows)}")
        return 0
    print("go")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
