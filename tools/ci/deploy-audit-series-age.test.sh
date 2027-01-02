#!/usr/bin/env bash
# The deployment audit's series watcher, proved both ways and in the shape it runs in.
#
# Each case runs the real entrypoint - tools/ci/deploy-audit-series-age.sh - with a series file and a fixed clock, which
# is exactly how the workflow calls it minus the API read. Nothing here imports a function or reimplements the rule.
#
# The three endings the parent asked for: a line older than the bound must red, a line inside it must pass, and a file
# that is absent or unreadable must be could-not-run. The last two are separate cases because an absent file and a
# file with no parseable line are different failures and the message has to say which one happened.
set -uo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
n=0; bad=0
ok() { n=$((n+1)); if [ "$2" = "$3" ]; then :; else bad=$((bad+1)); echo "FAIL $1: want [$3], got [$2]"; fi; }
has() { n=$((n+1)); if printf '%s' "$2" | grep -qF "$3"; then :; else bad=$((bad+1)); echo "FAIL $1: output does not carry [$3]"; fi; }

NOW=2026-12-29T01:00:00Z   # 03:00 local, the same instant the real fires happen

# 1. A LINE OLDER THAN THE BOUND. The 2026-12-28 stop, as it looked at 01:00Z: the newest line is 2h07m old.
printf '2026-12-28T04:00:00+0200 audit-deployments: 82/99 projects\n' > "$T/stale.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/stale.txt" --now "$NOW" --commit abc1234); rc=$?
ok 'a line older than the bound is stale' "$rc" "1"
has 'the stale arm says STALE' "$OUT" "STALE:"
has 'the stale arm prints the line it read' "$OUT" "2026-12-28T04:00:00+0200"
has 'the stale arm prints the commit it read' "$OUT" "at commit abc1234"

# 2. A LINE INSIDE THE BOUND. Half an hour old against a ninety-minute bound: lateness, not silence.
printf '2026-12-29T02:30:00+0200 trigger=push audit-deployments: 82/99 projects\n2026-12-29T02:50:00+0200 trigger=schedule audit-deployments: 82/99 projects\n' > "$T/fresh.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/fresh.txt" --now "$NOW" --commit abc1234); rc=$?
ok 'a line inside the bound passes' "$rc" "0"
has 'the fresh arm says FRESH' "$OUT" "FRESH:"
has 'the fresh arm prints the age against the bound' "$OUT" "against a 720-minute bound"

# 3. THE BOUND ITSELF: exactly 90 minutes is inside, 91 is not. A bound nobody has seen bite at its edge is a bound
#    whose comparison nobody has read.
printf '2026-12-29T01:30:00+0200 trigger=schedule audit-deployments: 82/99 projects\n' > "$T/edge.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/edge.txt" --now "$NOW" --bound-minutes 90 >/dev/null 2>&1; rc=$?
ok 'exactly the bound is inside it' "$rc" "0"
printf '2026-12-29T01:29:00+0200 audit-deployments: 82/99 projects\n' > "$T/edge2.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/edge2.txt" --now "$NOW" --bound-minutes 90 >/dev/null 2>&1; rc=$?
ok 'one minute past the bound is stale' "$rc" "1"

# 4. AN ABSENT FILE. Not green, not red: nobody looked.
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/does-not-exist.txt" --now "$NOW" 2>&1); rc=$?
ok 'an absent series is could-not-run' "$rc" "3"
has 'the absent arm says COULD-NOT-RUN' "$OUT" "COULD-NOT-RUN"

# 5. A FILE WITH NO PARSEABLE LINE. An empty file, and a file whose newest line carries no timestamp.
: > "$T/empty.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/empty.txt" --now "$NOW" 2>&1); rc=$?
ok 'an empty series is could-not-run' "$rc" "3"
printf 'audit-deployments: no timestamp here\n' > "$T/nostamp.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/nostamp.txt" --now "$NOW" 2>&1); rc=$?
ok 'a line with no timestamp is could-not-run' "$rc" "3"
has 'the no-timestamp arm names the field it could not parse' "$OUT" "not a timestamp this reader can parse"

# 6. NO TOKEN. The API arm cannot look, so it must say so rather than read an empty series as a fresh one.
OUT=$(env -u GH_TOKEN bash tools/ci/deploy-audit-series-age.sh --now "$NOW" 2>&1); rc=$?
ok 'no token is could-not-run' "$rc" "3"

# 7. THE WATCHER WAKES THE WRITER. A stale series must dispatch the audit and say in its own output that it did, so
#    the record shows who woke the writer. A stub gh stands where the real one runs and records the command.
mkdir -p "$T/bin"
cat > "$T/bin/gh" <<STUB
#!/usr/bin/env bash
echo "\$*" >> "$T/gh-calls"
[ -n "\${GH_STUB_FAIL:-}" ] && { echo "HTTP 403: Resource not accessible by integration" >&2; exit 1; }
exit 0
STUB
chmod +x "$T/bin/gh"
: > "$T/gh-calls"
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/stale.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a stale series still reds after dispatching' "$rc" "1"
has 'the stale arm says it dispatched the audit' "$OUT" "DISPATCHED the audit: asked aethongroup/orion-web to run deploy-audit.yml"
has 'the stale arm says the red is about the scheduler' "$OUT" "this red is about the scheduler that stopped writing it, not about the series itself"
has 'the dispatch names the workflow and the branch' "$(cat "$T/gh-calls")" "workflow run deploy-audit.yml --repo aethongroup/orion-web --ref main"
# AND A FRESH SERIES DISPATCHES NOTHING: a watcher that wakes the writer on a late fire is a watcher that doubles the
# audit's own load every hour.
: > "$T/gh-calls"
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/fresh.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a fresh series passes' "$rc" "0"
ok 'a fresh series dispatches nothing' "$(wc -c < "$T/gh-calls" | tr -d ' ')" "0"
# 8. A DISPATCH THAT FAILS IS SAID OUT LOUD, AND THE RED STANDS. Nobody was woken, and a reader must not think the
#    series will move because the watcher said so.
: > "$T/gh-calls"
OUT=$(PATH="$T/bin:$PATH" GH_STUB_FAIL=1 GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/stale.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a refused dispatch still reds' "$rc" "1"
has 'a refused dispatch says nobody was woken' "$OUT" "NOT DISPATCHED: asking aethongroup/orion-web to run deploy-audit.yml failed"

# 9. THE GAP IS WRITTEN WHERE IT IS A GAP. A stale series gains one line saying it went quiet, and that line keeps
#    the stale stamp: a fresh timestamp would reset the age and hide the hole it is recording.
printf '2026-12-28T04:00:00+0200 audit-deployments: 82/99 projects\n' > "$T/gap.txt"
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/gap.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a stale fire still reds when it records the gap' "$rc" "1"
has 'the stale fire says it recorded the gap' "$OUT" "RECORDED the gap in"
ok 'exactly one line was added' "$(wc -l < "$T/gap.txt" | tr -d ' ')" "2"
has 'the recorded line says SILENT' "$(tail -1 "$T/gap.txt")" "audit-deployments: SILENT - no audit line since this stamp"
has 'the recorded line carries the stale stamp, not the clock' "$(tail -1 "$T/gap.txt")" "2026-12-28T04:00:00+0200"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/gap.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'the recorded gap still reads as stale, so the age was not reset' "$rc" "1"

# 10. ONE GAP, ONE LINE. A watcher that runs on every push must not fill the series with copies of the same hole.
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/gap.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a second fire on the same gap still reds' "$rc" "1"
has 'a second fire says the gap is already recorded' "$OUT" "ALREADY RECORDED:"
ok 'a second fire adds no line' "$(wc -l < "$T/gap.txt" | tr -d ' ')" "2"

# 11. THE SCHEDULER'S OWN HEARTBEAT. The series is fresh because a push wrote to it, and the scheduled trigger has not
#     fired for six hours: the state that was invisible on 2026-12-30 and the reason this arm exists. Since 2027-01-02
#     that state is a NAMED WARNING, not a red: the platform's cron is the thing missing, no repository can restore it,
#     and a red nobody can clear is the thing that teaches a reader to ignore the alarm. It escalates to a FAIL at the
#     long bound instead, and it never dispatches - a dispatch cannot write a scheduled line, so asking is noise.
printf '2026-12-28T20:30:00+0200 trigger=schedule audit-deployments: 82/99 projects\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: 82/99 projects\n' > "$T/scheddead.txt"
: > "$T/gh-calls"
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/scheddead.txt" --now "$NOW" --commit abc1234 2>&1); rc=$?
ok 'a fresh series behind a late scheduler warns and does not red' "$rc" "0"
has 'the scheduler arm says SCHEDULED-STALE' "$OUT" "SCHEDULED-STALE:"
has 'the scheduler arm prints the scheduled line it read' "$OUT" "2026-12-28T20:30:00+0200"
has 'the scheduler arm counts the missing fires' "$OUT" "5 hourly fire(s) went missing"
has 'the scheduler arm says no dispatch can clear it' "$OUT" "no dispatch can write a scheduled line"
has 'the scheduler arm names the long bound it escalates to' "$OUT" "Escalates to a FAIL at 1440 minutes"
if printf '%s' "$(cat "$T/gh-calls")" | grep -q 'workflow run deploy-audit.yml'; then
  bad=$((bad+1)); echo "FAIL the scheduler arm must not dispatch: a dispatch cannot write a scheduled line"
else
  n=$((n+1))
fi
# THE WARNING HAS TO BE WHERE A READER LOOKS, not only in a log nobody opens: it goes into the job summary too.
: > "$T/summary.md"
GITHUB_STEP_SUMMARY="$T/summary.md" bash tools/ci/deploy-audit-series-age.sh --series-file "$T/scheddead.txt" --now "$NOW" --no-dispatch >/dev/null 2>&1
has 'the warning is written into the job summary' "$(cat "$T/summary.md")" "the deployment audit schedule is late"
has 'the summary carries the measured age' "$(cat "$T/summary.md")" "SCHEDULED-STALE:"
if printf '%s' "$OUT" | grep -q "inside its 150-minute bound"; then
  bad=$((bad+1)); echo "FAIL the closing line must not claim the scheduler is inside its bound after warning that it is not"
else
  n=$((n+1))
fi
has 'the closing line says the scheduler did not fire inside its bound' "$OUT" "did NOT fire inside the 150-minute bound it is measured against"

# 12. NO SCHEDULED LINE AT ALL IS COULD-NOT-RUN, not a fresh scheduler and not a dead one.
printf '2026-12-29T02:50:00+0200 trigger=push audit-deployments: 82/99 projects\n' > "$T/nosched.txt"
OUT=$(PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/nosched.txt" --now "$NOW" 2>&1); rc=$?
ok 'a series with no scheduled line is could-not-run' "$rc" "3"
has 'the no-scheduled-line arm says COULD-NOT-RUN' "$OUT" "COULD-NOT-RUN"

# 13. THE SCHEDULER BOUND AT ITS EDGE: 150 minutes is inside, 151 is late - and late is a warning that exits 0, because
#     the bound that reds is the long one. Both halves are asserted so neither the bound nor the escalation can drift.
printf '2026-12-29T00:30:00+0200 trigger=schedule audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/cronedge.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/cronedge.txt" --now "$NOW" --no-dispatch >/dev/null 2>&1; rc=$?
ok 'exactly the scheduler bound is inside it' "$rc" "0"
printf '2026-12-29T00:29:00+0200 trigger=schedule audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/cronedge2.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/cronedge2.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'one minute past the scheduler bound warns rather than reding' "$rc" "0"
has 'the edge past the bound says WARN' "$OUT" "WARN: the scheduled trigger is late"

# 13b. THE LONG BOUND AT ITS EDGE, which is what makes the escalation real rather than asserted: 1440 minutes is still a
#      warning, 1441 is a FAIL. A day is the point where a scheduler has stopped rather than lagged.
printf '2026-12-28T03:00:00+0200 trigger=schedule audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/failedge.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/failedge.txt" --now "$NOW" --no-dispatch >/dev/null 2>&1; rc=$?
ok 'exactly the long bound is still a warning' "$rc" "0"
printf '2026-12-28T02:59:00+0200 trigger=schedule audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/failedge2.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/failedge2.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'one minute past the long bound is a FAIL' "$rc" "1"
has 'the long-bound arm says the scheduler has stopped rather than lagged' "$OUT" "stopped rather than one that is late"
has 'the long-bound arm counts the missing fires' "$OUT" "hourly fire(s) are missing"

# 14. THE WORKER'S DISPATCH COUNTS AS A SCHEDULED TRIGGER. A Worker cron that asks for the run is the replacement for the
#     platform trigger, so its lines have to satisfy the same bound, or the fix would read as the failure.
printf '2026-12-29T02:40:00+0200 trigger=worker-cron audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/worker.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/worker.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'a worker-cron line satisfies the scheduler bound' "$rc" "0"
has 'the worker-cron arm prints it as the scheduled line' "$OUT" "trigger=worker-cron"

# 15. TWELVE HOURS IS THE SERIES BOUND NOW. A series 148 minutes old with a fresh scheduled line is healthy: that is
#     the state on 2026-12-30 at 19:32, where nothing had pushed since 17:04 and the old ninety-minute bound redded on
#     traffic rather than on the pipeline.
printf '2026-12-29T00:30:00+0200 trigger=schedule audit-deployments: x\n2026-12-28T22:32:00+0200 trigger=push audit-deployments: x\n' > "$T/quiet.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/quiet.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'a quiet but scheduled series passes' "$rc" "0"
has 'the quiet case says the series moved inside its bound' "$OUT" "FRESH:"

# 16. AND TWELVE HOURS AT ITS EDGE: 720 minutes is inside, 721 is not.
printf '2026-12-29T00:30:00+0200 trigger=schedule audit-deployments: x\n2026-12-28T15:00:00+0200 trigger=push audit-deployments: x\n' > "$T/b720.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/b720.txt" --now "$NOW" --no-dispatch >/dev/null 2>&1; rc=$?
ok 'exactly twelve hours is inside the series bound' "$rc" "0"
printf '2026-12-29T00:30:00+0200 trigger=schedule audit-deployments: x\n2026-12-28T14:59:00+0200 trigger=push audit-deployments: x\n' > "$T/b721.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/b721.txt" --now "$NOW" --no-dispatch >/dev/null 2>&1; rc=$?
ok 'one minute past twelve hours is stale' "$rc" "1"

# 17. THE WATCHER'S DISPATCH CARRIES THE SOURCE, so the run it asks for counts as a scheduled trigger.
printf '2026-12-28T04:00:00+0200 audit-deployments: 82/99 projects\n' > "$T/src.txt"
: > "$T/gh-calls"
PATH="$T/bin:$PATH" GH_TOKEN=stub bash tools/ci/deploy-audit-series-age.sh --series-file "$T/src.txt" --now "$NOW" --commit abc1234 >/dev/null 2>&1
has 'the dispatch carries the watcher label, not the Worker one' "$(cat "$T/gh-calls")" "source=watcher-clock"

# 18. THE WATCHER'S OWN LABEL IS NOT THE WORKER'S, and that is what keeps the Worker's gate honest. A series carrying
#     only a fresh watcher-clock line satisfies this watcher's bound and must NOT be mistaken for evidence that the
#     Worker ran: the Worker's proof looks for trigger=worker-cron specifically.
printf '2026-12-29T02:40:00+0200 trigger=watcher-clock audit-deployments: x\n2026-12-29T02:50:00+0200 trigger=push audit-deployments: x\n' > "$T/watcher.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/watcher.txt" --now "$NOW" --no-dispatch 2>&1); rc=$?
ok 'a watcher-clock line satisfies the scheduled bound' "$rc" "0"
has 'the watcher label is printed as the line it read' "$OUT" "trigger=watcher-clock"
if printf '%s' "$OUT" | grep -q 'trigger=worker-cron'; then
  bad=$((bad+1)); echo "FAIL the watcher arm must not print a worker-cron label"
else
  n=$((n+1))
fi

if [ "$bad" = 0 ]; then echo "deploy-audit-series-age self-test: $n passed"; exit 0; fi
echo "deploy-audit-series-age self-test: FAILED ($bad of $n)"; exit 1
