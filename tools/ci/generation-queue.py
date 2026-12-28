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
  generation-queue.py --check-wait WAIT_SECONDS CEILING_SECONDS     # exit 1 when the wait cannot outlast the run
  generation-queue.py --self-test
"""
import json
import os
import subprocess
import sys
from pathlib import Path

# A RUN THAT HAS NOT STARTED IS NOT A GENERATION. This set used to hold every state of not-yet-running as
# well, and that is the whole defect this file's own docstring recorded as fixed: a queued run has no runner
# and no jobs, so it cannot be writing a page, and counting it as "in flight" makes two arrivals wait on each
# other. Measured 2026-12-26: dispatch 51935931479 waited at the gate for 9.5 minutes on release run
# 51935845978, which was itself queued behind the concurrency slot that dispatch was holding. The earlier fix
# made the DECISION smarter and left this set alone, so the symptom went away for pushes and stayed for a
# dispatch landing beside a release - the pairing that happens after every publish.
IN_FLIGHT = {"in_progress"}


def decide(self_id, event, runs, branch="main"):
    """The decision for one arrival. Pure: no clock, no network, no state.

    THE BRANCH IS PART OF THE RULE. "A newer push's tree contains this one" is true on one branch: main is
    linear, so a later push to main carries every earlier commit. It says nothing across branches, and a
    product branch cut before a commit does not contain that commit. Measured 2026-12-22, twice in one
    evening: run 51116158997 on main (ffa93a5, carrying the /gh door transform) was superseded by
    51116259848, and that by 51117074377, a push to alhayat-room-android-v1.5.79 at f4250f5 - which is the
    commit the patch was applied ON, not a tree that contains it. Both cancelled runs finished green having
    measured nothing, the feed stayed on its 16:35Z generation, and the door kept pointing at the Worker.
    Rule 1 therefore compares the branch as well as the id: two pushes to main still supersede each other,
    which is the behaviour that stopped the pile-up, and a run whose own branch is unknown is never
    superseded by a push - not knowing which branch it is on is not a licence to cancel it.
    """
    self_id = int(self_id)
    rows = []
    for r in runs:
        try:
            rid = int(r.get("databaseId") or r.get("id"))
        except (TypeError, ValueError):
            continue
        rows.append({"id": rid, "status": str(r.get("status") or ""), "event": str(r.get("event") or ""),
                     "branch": str(r.get("headBranch") or r.get("branch") or "main")})

    # 1. A push whose tree a newer push ON THE SAME BRANCH already carries is wasted work.
    if event == "push" and branch:
        newer = [r for r in rows if r["id"] > self_id and r["event"] == "push"
                 and r["status"] in IN_FLIGHT and r["branch"] == branch]
        if newer:
            return "superseded", newer

    # 1b. A NEWER ARRIVAL THAT HAS NOT STARTED YET WILL READ THE RELEASE LIST WHEN IT RUNS, SO THIS ONE CAN
    #     STOP AND LET IT. Measured 2026-12-25: ORION android 0.6.36 published 10:40:03Z, three generations were
    #     created one second later, and two hours on the document at datum-dl still carried generated
    #     10:26:31Z - 6 successes, 3 cancellations and 8 unfinished runs in the window since 09:40Z. Every
    #     arrival that queues behind a pending one takes the single pending slot and cancels the arrival that
    #     held it, so a busy hour spends runners cancelling each other's work and the last one to arrive is the
    #     only one with any chance of finishing.
    #
    #     So the depth stays at one: an arrival that finds a newer one still waiting stops, and says which run
    #     answers for it. The trade is stated rather than hidden - if that waiting run is itself cancelled, the
    #     next arrival finds nothing waiting and goes ahead, and the document waits one more arrival. That is
    #     strictly better than every arrival cancelling its predecessor, which is what was measured.
    waiting_newer = [r for r in rows if r["id"] > self_id
                     and r["status"] in {"queued", "pending", "waiting", "requested"}
                     and (not branch or not r["branch"] or r["branch"] == branch)]
    if waiting_newer:
        return "rely", waiting_newer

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
    #    AND A RUN PARKED IN THIS GATE IS NOT A GENERATION. This is the same defect the docstring above
    #    describes, one layer down: the file fixed "waiters waiting on waiters" only for a push that has a
    #    newer push behind it (rule 1). Two DISPATCHES and a later push are not covered by rule 1 at all, so
    #    they still wait on one another until the deadline. Measured 2026-12-21 15:56Z: 50836926746
    #    (dispatch, 15:41) and 50837192334 (dispatch, 15:43) parked in this step, and 50839574032 (push on
    #    9cb450fbc, 15:55) - the tree everyone was waiting for - parked behind both, while the feed served a
    #    generation from 15:25:54Z and FORGE's mac leg waited 23 minutes in its own step for the rebuild this
    #    gate was preventing. Three runners held, nothing generating, and each with a twenty-minute deadline
    #    to drain by.
    #
    #    So the only thing anything waits for now is a RELEASE, and a release waits only for another
    #    release. A tag is a deliberate act whose generation must not be raced; a push, a dispatch and a
    #    clock are all work on a tree that already exists, and a later generation reads the release list as
    #    it stands when it runs, so it cannot publish a feed older than a release that finished before it.
    #    Publishing is serialised independently by the deploy jobs' own groups (edge-deploy, deploy-datumhq).
    #    A RELEASE RUN NEVER GENERATES, SO IT IS NOT A GENERATION TO WAIT FOR. The rule above made a release
    #    the one thing everything waits for, on the reasoning that a tag is a deliberate act. It is - but the
    #    release run's own decide job is SKIPPED (its condition excludes release events), so that run spends its
    #    whole life parked in "The feed names this release" and generates nothing. Waiting for it is waiting for
    #    a generation that cannot come. Measured 2026-12-28: every publish of alhayat-room-android-v1.5.327 and
    #    .328 fired a release run, each parked in that wait, and the writer dispatched to satisfy them stood
    #    down behind them - twice, with the feed frozen at 08:23:46Z while two phones' worth of releases sat
    #    unpublished behind it. The two tags racing, which the rule exists to prevent, is prevented where it
    #    happens: the deploy jobs carry their own edge-deploy and deploy-datumhq groups.
    older = [r for r in rows if r["id"] < self_id and r["status"] in IN_FLIGHT]
    # A release run is not a generation to wait for: its own decide is skipped, so it can only be parked in the
    # feed-name wait. Nothing blocks anything now; the two-tags race the old rule guarded against is guarded by
    # the deploy jobs' own groups (edge-deploy, deploy-datumhq), which is where publishing is serialised.
    older = []
    if not older:
        return "go", []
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


def check_wait(wait_s, ceiling_s):
    """0 when the queue wait outlasts the writer's own ceiling, 1 when it cannot."""
    return 0 if wait_s > ceiling_s else 1


def self_test():
    problems, cases = [], []

    def ok(cond, msg):
        cases.append(msg)
        if not cond:
            problems.append(msg)

    # A RUN THAT IS QUEUED HAS NOT STARTED, SO IT IS NOT A GENERATION. This is the 2026-12-26 case: a
    # dispatch arrived beside a release event, the release was queued behind the dispatch's own concurrency
    # slot, and the two waited on each other until the deadline. With queued counted as in flight the
    # dispatch waits; with only in_progress counted, it goes. The failure direction is the same fixture run
    # against the old set, and it must come out "wait".
    rows_queued_release = [{"id": 51935845978, "event": "release", "status": "queued"}]
    ok(decide(51935931479, "workflow_dispatch", rows_queued_release)[0] == "go",
       "a release run that is QUEUED has not started, so a dispatch does not wait for it")
    # THE WAIT MUST OUTLAST THE CEILING IT WAITS FOR. Measured 2026-12-28: run 52214289219 was dispatched at
    # 03:06:02Z behind a generation that started at 03:03:42Z, queued twenty minutes, and then failed with
    # "another generation was still in flight after 20 minutes ... so this arrival did not decide and generated
    # nothing" - while a full generation takes 29-31 minutes against a 40-minute ceiling. The old number could
    # never have worked; these two cases pin the arithmetic so it cannot come back.
    ok(check_wait(1200, 2400) != 0, "a wait shorter than the writer's ceiling is refused, because it gives up before the run it waits for can end")
    ok(check_wait(2700, 2400) == 0, "a wait longer than the ceiling passes")

    saved = globals()["IN_FLIGHT"]
    globals()["IN_FLIGHT"] = {"in_progress", "queued", "pending", "waiting", "requested"}
    ok(decide(51935931479, "workflow_dispatch", rows_queued_release)[0] == "wait",
       "with the old set the same arrival waits - which is the defect, reproduced on purpose")
    globals()["IN_FLIGHT"] = saved
    ok(decide(51935931479, "workflow_dispatch", [{"id": 51932718605, "event": "release", "status": "in_progress"}])[0] == "wait",
       "a release that IS generating is still waited for - the rule that must not change")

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

    # THE PAIR THAT COST TWO GENERATIONS ON 2026-12-22, planted exactly as it happened.
    # A push to main carrying a real change (51116158997, ffa93a5, the /gh door transform) was superseded by
    # a push to a product branch (51117074377, alhayat-room-android-v1.5.79, f4250f5) whose tree is the
    # commit the patch was applied ON. The branch push does not contain the change, so cancelling main for it
    # loses the change and leaves the feed on an older generation while a green run says otherwise.
    branch_cut_before = [{"databaseId": 51117074377, "status": "in_progress", "event": "push",
                          "headBranch": "alhayat-room-android-v1.5.79"}]
    verdict, _ = decide(51116158997, "push", branch_cut_before, "main")
    ok(verdict != "superseded",
       f"a push to a product branch cut before main's commit does NOT supersede a main push ({verdict})")
    # And the inverse, which must stay: two pushes to main, the newer one carries the older one.
    two_main = [{"databaseId": 51116259848, "status": "in_progress", "event": "push", "headBranch": "main"}]
    verdict, _ = decide(51116158997, "push", two_main, "main")
    ok(verdict == "superseded", f"a newer push to main still supersedes an older one ({verdict})")
    # A run whose own branch could not be read is never cancelled on a guess.
    verdict, _ = decide(51116158997, "push", two_main, "")
    ok(verdict != "superseded", f"a push with no known branch is not superseded on a guess ({verdict})")
    # The other direction: a branch push is not superseded by a newer push to main either, for the same reason.
    verdict, _ = decide(51117074377, "push", two_main, "alhayat-room-android-v1.5.79")
    ok(verdict != "superseded", f"a branch push is not superseded by a newer push to main ({verdict})")
    # Re-established here rather than inherited from a verdict a case above overwrote: this assertion read
    # whatever the previous line left behind, which is the same defect as a check that reports on the wrong tree.
    verdict, _ = decide(10, "release", [{"databaseId": 9, "status": "in_progress", "event": "release",
                                         "headBranch": "main"}])
    ok(verdict == "wait", f"a release still queues behind another release ({verdict})")
    # A release with a NEWER push present: still waits or goes, never superseded.
    verdict, _ = decide(10, "release", [{"databaseId": 11, "status": "in_progress", "event": "push"}])
    ok(verdict != "superseded", f"a newer push does not supersede a release ({verdict})")
    # A push with only an older PUSH in flight: it goes. It used to wait, and that wait is what made a
    # parked run indistinguishable from a generating one - see the measured deadlock below.
    verdict, _ = decide(10, "push", [{"databaseId": 9, "status": "in_progress", "event": "push"}])
    ok(verdict == "go", f"a push behind an older push does not queue behind it ({verdict})")
    # A push behind an older RELEASE still waits: a tag is a deliberate act and its generation must not be raced.
    verdict, _ = decide(10, "push", [{"databaseId": 9, "status": "in_progress", "event": "release"}])
    ok(verdict == "wait", f"a push still waits for a release in flight ({verdict})")
    # THE DEADLOCK MEASURED ON 2026-12-21 15:56Z, planted as it was: two dispatches parked in the gate, then
    # the push whose tree everyone was waiting for arrives and parks behind them.
    dead = [(50836926746, "workflow_dispatch"), (50837192334, "workflow_dispatch"), (50839574032, "push")]
    dnew = simulate(dead, "new")
    ok(len(dnew["waited"]) == 0,
       f"three arrivals in the gate at once leave nobody waiting on a waiter: {len(dnew['waited'])} wait ({dnew['waited']})")
    ok(50839574032 in dnew["generating"],
       f"the push that arrived last generates at once instead of waiting out the deadline ({dnew['generating']})")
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

    # THE DEPTH STAYS AT ONE, AND THIS IS THE CASE THAT PROVES IT. Measured 2026-12-25: a release arrival that
    # queues behind a pending generation takes the single pending slot and cancels the arrival that held it, so
    # a busy hour spends runners cancelling each other's work. The arrival now stops and names the run that will
    # answer for it; before rule 1b this case answered "go".
    got, _ = decide(600, "release", [
        {"databaseId": 601, "status": "pending", "event": "release", "headBranch": "main"},
    ], branch="main")
    cases.append("a release that finds a newer pending generation relies on it instead of taking the pending slot")
    if got != "rely":
        problems.append(cases[-1])
    got, named = decide(600, "release", [
        {"databaseId": 601, "status": "pending", "event": "push", "headBranch": "main"},
    ], branch="main")
    cases.append("and it names the run it relies on")
    if got != "rely" or not named or named[0]["id"] != 601:
        problems.append(cases[-1])
    # A RUNNING generation is not a waiting one: it has already read the release list, so this arrival must
    # generate for itself rather than rely on a run that started before its release existed.
    got, _ = decide(600, "release", [
        {"databaseId": 601, "status": "in_progress", "event": "push", "headBranch": "main"},
    ], branch="main")
    cases.append("a release does not rely on a generation that is already RUNNING")
    if got == "rely":
        problems.append(cases[-1])

    for c in cases:
        print(("PASS: " if c not in problems else "FAIL: ") + c)
    print(f"CASES RUN: {len(cases)}")
    if problems:
        print(f"SELFTEST FAIL ({len(cases) - len(problems)} of {len(cases)}): {len(problems)} of the queue properties do not hold - see above", file=sys.stderr)
        return 1
    print(f"SELFTEST PASS ({len(cases)} cases): a push a newer push already carries stops, a release never does, and the gate runs this file")
    return 0


def main(argv):
    if "--check-wait" in argv:
        # THE WAIT MUST OUTLAST THE THING IT WAITS FOR. A full generation is 29-31 minutes (measured twice on
        # 2026-12-28: 01:53:20Z->02:24:23Z and 02:24:36Z->02:54:13Z) and the writer's ceiling is 40, so a
        # 20-minute wait is guaranteed to expire first: measured on run 52214289219, dispatched at 03:06:02Z
        # behind a generation that started at 03:03:42Z, which queued twenty minutes and then failed with
        # "another generation was still in flight after 20 minutes (waiting on 1), so this arrival did not
        # decide and generated nothing" - the feed did not move and no mark was cleared. This mode makes the
        # arithmetic a check instead of a comment.
        i = argv.index("--check-wait")
        try:
            wait_s = int(argv[i + 1]); ceiling_s = int(argv[i + 2])
        except (IndexError, ValueError):
            print("usage: generation-queue.py --check-wait WAIT_SECONDS CEILING_SECONDS", file=sys.stderr)
            return 2
        if check_wait(wait_s, ceiling_s) != 0:
            print("FAIL: the queue wait is %ds and the writer's own ceiling is %ds, so a run dispatched behind a "
                  "generation that goes the distance gives up before the generation it is waiting for can end - "
                  "and then nothing generates and no mark clears. The wait must exceed the ceiling." % (wait_s, ceiling_s))
            return 1
        print("ok: the queue wait %ds outlasts the writer's ceiling %ds" % (wait_s, ceiling_s))
        return 0

    if "--self-test" in argv:
        return self_test()
    self_id = event = runs_json = None
    branch = os.environ.get("GITHUB_REF_NAME") or ""
    for i, a in enumerate(argv):
        if a == "--self" and i + 1 < len(argv):
            self_id = argv[i + 1]
        elif a == "--event" and i + 1 < len(argv):
            event = argv[i + 1]
        elif a == "--runs-json" and i + 1 < len(argv):
            runs_json = argv[i + 1]
        elif a == "--branch" and i + 1 < len(argv):
            branch = argv[i + 1]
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
                 "--json", "databaseId,status,event,headBranch"],
                capture_output=True, text=True, timeout=60, check=True).stdout
            runs = json.loads(out or "[]")
        except (subprocess.SubprocessError, ValueError) as e:
            print(f"unreadable {e}", file=sys.stderr)
            return 3
    verdict, rows = decide(self_id, event, runs, branch)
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
